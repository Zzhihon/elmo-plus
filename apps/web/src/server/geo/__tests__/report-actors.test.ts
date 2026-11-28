import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/lib/db/db", () => ({ db: {} }));
vi.mock("@/lib/geo/enqueue", () => ({ enqueueGeoJob: vi.fn() }));
vi.mock("@workspace/lib/geo/audit", () => ({ writeGeoAudit: vi.fn() }));
vi.mock("@workspace/geo-evidence", () => ({ getObjectStore: vi.fn() }));

const { actorDisplayName, resolveActorNames } = await import("../reports-core");

describe("report actor name resolution", () => {
	it("batches unique non-empty actor IDs into a single lookup and maps names", async () => {
		const lookup = vi.fn(async (_ids: string[]) => [
			{ id: "user-1", name: "张总" },
			{ id: "user-2", name: "  李运营  " },
		]);

		const names = await resolveActorNames(["user-1", null, undefined, "", "  ", "user-2", "user-1"], lookup);

		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup).toHaveBeenCalledWith(["user-1", "user-2"]);
		expect(actorDisplayName("user-1", names)).toBe("张总");
		expect(actorDisplayName("user-2", names)).toBe("李运营");
	});

	it("returns null for missing, system, or non-user actors so callers can fall back to actorId", async () => {
		const lookup = vi.fn(async () => [
			{ id: "user-1", name: "张总" },
			{ id: "user-blank", name: "   " },
		]);

		const names = await resolveActorNames(["user-1", "user-blank", "system", "apikey:abc"], lookup);

		expect(actorDisplayName("user-1", names)).toBe("张总");
		expect(actorDisplayName("user-blank", names)).toBeNull();
		expect(actorDisplayName("system", names)).toBeNull();
		expect(actorDisplayName("apikey:abc", names)).toBeNull();
		expect(actorDisplayName(null, names)).toBeNull();
	});

	it("skips lookup when there are no actor IDs to resolve", async () => {
		const lookup = vi.fn(async () => []);

		const names = await resolveActorNames([null, undefined, "", "   "], lookup);

		expect(lookup).not.toHaveBeenCalled();
		expect(names.size).toBe(0);
	});
});
