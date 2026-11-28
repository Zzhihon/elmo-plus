import { describe, expect, it } from "vitest";
import { findBootstrapSourceMatch, httpUpgradeCandidateOf } from "./sources";

describe("bootstrap site HTTP-to-HTTPS upgrade matching", () => {
	it("produces the http twin only for default-port https URLs", () => {
		expect(httpUpgradeCandidateOf("https://www.example-electric.test/")).toBe("http://www.example-electric.test/");
		expect(httpUpgradeCandidateOf("https://www.example-electric.test/sub")).toBe(
			"http://www.example-electric.test/sub",
		);
		expect(httpUpgradeCandidateOf("http://www.example-electric.test/")).toBeNull();
		expect(httpUpgradeCandidateOf("https://www.example-electric.test:8443/")).toBeNull();
	});

	it("matches an existing http source when bootstrap upgrades to https", () => {
		const rows = [{ id: "s1", baseUrl: "http://www.example-electric.test/" }];
		expect(findBootstrapSourceMatch(rows, "https://www.example-electric.test/")).toEqual(rows[0]);
	});

	it("prefers an exact https match when both schemes already exist", () => {
		const rows = [
			{ id: "s-http", baseUrl: "http://www.example-electric.test/" },
			{ id: "s-https", baseUrl: "https://www.example-electric.test/" },
		];
		expect(findBootstrapSourceMatch(rows, "https://www.example-electric.test/")).toEqual(rows[1]);
	});

	it("never downgrades an existing https source back to http or matches another host", () => {
		const rows = [{ id: "s-https", baseUrl: "https://www.example-electric.test/" }];
		expect(findBootstrapSourceMatch(rows, "http://www.example-electric.test/")).toBeNull();
		expect(findBootstrapSourceMatch(rows, "https://other.example-electric.test/")).toBeNull();
	});
});
