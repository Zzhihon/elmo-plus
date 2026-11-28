import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/lib/db/db", () => ({ db: {} }));

const { classifyConsoleEvidence, summarizeQuestionCoverage } = await import("../console-core");
const { outcomeParts, pickReplaySample } = await import("@/components/geo/console/labels");

const HASH = "a".repeat(64);

describe("summarizeQuestionCoverage", () => {
	it("returns NO_SAMPLE when no evaluated observations exist", () => {
		expect(summarizeQuestionCoverage([])).toEqual({
			evaluatedPlatforms: 0,
			mentionedPlatforms: 0,
			mentionedPlatformList: [],
			competitorPlatforms: 0,
			status: "NO_SAMPLE",
		});
	});

	it("returns MENTIONED with canonical platform names when at least one platform mentions our brand", () => {
		const coverage = summarizeQuestionCoverage([
			{
				platform: "yuanbao",
				sampledAt: "2026-11-25T10:00:00.000Z",
				brandMentioned: true,
				competitorHits: [{ mentioned: true }],
			},
			{
				platform: "deepseek",
				sampledAt: "2026-11-25T09:00:00.000Z",
				brandMentioned: true,
				competitorHits: [{ mentioned: true }],
			},
			{
				platform: "qwen",
				sampledAt: "2026-11-25T08:00:00.000Z",
				brandMentioned: false,
				competitorHits: [{ mentioned: false }],
			},
		]);
		expect(coverage).toEqual({
			evaluatedPlatforms: 3,
			mentionedPlatforms: 2,
			mentionedPlatformList: ["deepseek", "yuanbao"],
			competitorPlatforms: 2,
			status: "MENTIONED",
		});
	});

	it("returns COMPETITOR_ONLY when only competitors are mentioned", () => {
		const coverage = summarizeQuestionCoverage([
			{
				platform: "doubao",
				sampledAt: "2026-11-25T10:00:00.000Z",
				brandMentioned: false,
				competitorHits: [{ mentioned: true }],
			},
			{
				platform: "yuanbao",
				sampledAt: "2026-11-25T10:00:00.000Z",
				brandMentioned: false,
				competitorHits: [],
			},
		]);
		expect(coverage).toEqual({
			evaluatedPlatforms: 2,
			mentionedPlatforms: 0,
			mentionedPlatformList: [],
			competitorPlatforms: 1,
			status: "COMPETITOR_ONLY",
		});
	});

	it("returns NOT_MENTIONED when evaluated platforms mention neither brand nor competitors", () => {
		const coverage = summarizeQuestionCoverage([
			{
				platform: "doubao",
				sampledAt: "2026-11-25T10:00:00.000Z",
				brandMentioned: false,
				competitorHits: [{ mentioned: false }],
			},
		]);
		expect(coverage).toEqual({
			evaluatedPlatforms: 1,
			mentionedPlatforms: 0,
			mentionedPlatformList: [],
			competitorPlatforms: 0,
			status: "NOT_MENTIONED",
		});
	});

	it("keeps only the newest sample per platform regardless of input order", () => {
		const coverage = summarizeQuestionCoverage([
			{
				platform: "doubao",
				sampledAt: "2026-11-20T10:00:00.000Z",
				brandMentioned: true,
				competitorHits: [],
			},
			{
				platform: "doubao",
				sampledAt: "2026-11-25T10:00:00.000Z",
				brandMentioned: false,
				competitorHits: [{ mentioned: true }],
			},
			{
				platform: "doubao",
				sampledAt: "2026-11-22T10:00:00.000Z",
				brandMentioned: true,
				competitorHits: [],
			},
		]);
		expect(coverage).toEqual({
			evaluatedPlatforms: 1,
			mentionedPlatforms: 0,
			mentionedPlatformList: [],
			competitorPlatforms: 1,
			status: "COMPETITOR_ONLY",
		});
	});
});

describe("classifyConsoleEvidence", () => {
	it("classifies uploaded image files by upload content type", () => {
		expect(
			classifyConsoleEvidence(
				{
					organizationId: "org-1",
					runId: null,
					importBatchId: "batch-1",
					evidenceUri: `geo/org-1/evidence/${HASH}.png`,
				},
				"image/png",
			),
		).toEqual({
			kind: "image",
			contentType: "image/png",
			externalUrl: null,
		});
	});

	it("classifies uploaded non-image files as file", () => {
		expect(
			classifyConsoleEvidence(
				{
					organizationId: "org-1",
					runId: null,
					importBatchId: "batch-1",
					evidenceUri: `geo/org-1/evidence/${HASH}.pdf`,
				},
				"application/pdf",
			),
		).toEqual({
			kind: "file",
			contentType: "application/pdf",
			externalUrl: null,
		});
	});

	it("returns none when an uploaded pointer has no matching upload record", () => {
		expect(
			classifyConsoleEvidence(
				{
					organizationId: "org-1",
					runId: null,
					importBatchId: "batch-1",
					evidenceUri: `geo/org-1/evidence/${HASH}.png`,
				},
				null,
			),
		).toEqual({
			kind: "none",
			contentType: null,
			externalUrl: null,
		});
	});

	it("classifies run-owned screenshots by image extension and other run artifacts as file", () => {
		expect(
			classifyConsoleEvidence({
				organizationId: "org-1",
				runId: "run-1",
				importBatchId: null,
				evidenceUri: "geo/org-1/observations/run-1/capture.WEBP",
			}),
		).toEqual({
			kind: "image",
			contentType: null,
			externalUrl: null,
		});

		expect(
			classifyConsoleEvidence({
				organizationId: "org-1",
				runId: "run-1",
				importBatchId: null,
				evidenceUri: "geo/org-1/observations/run-1/raw.json",
			}),
		).toEqual({
			kind: "file",
			contentType: null,
			externalUrl: null,
		});
	});

	it("classifies external http/https links as url and everything else as none", () => {
		expect(
			classifyConsoleEvidence({
				organizationId: "org-1",
				runId: null,
				importBatchId: null,
				evidenceUri: "https://example.com/proof.png",
			}),
		).toEqual({
			kind: "url",
			contentType: null,
			externalUrl: "https://example.com/proof.png",
		});

		expect(
			classifyConsoleEvidence({
				organizationId: "org-1",
				runId: null,
				importBatchId: null,
				evidenceUri: "人工截图备注",
			}),
		).toEqual({
			kind: "none",
			contentType: null,
			externalUrl: null,
		});

		expect(
			classifyConsoleEvidence({
				organizationId: "org-1",
				runId: null,
				importBatchId: null,
				evidenceUri: null,
			}),
		).toEqual({
			kind: "none",
			contentType: null,
			externalUrl: null,
		});
	});
});

describe("outcomeParts", () => {
	it("shows ordered-list rank when available", () => {
		expect(
			outcomeParts(
				{
					brandMentioned: true,
					recommendation: "RECOMMENDED",
					brandRank: 2,
					brandPosition: 2,
					brandPositionSource: "ORDERED_LIST",
					mentionedBrands: [],
					competitorsMentioned: ["竞品甲"],
				},
				"示例电气",
			),
		).toEqual(["提到了示例电气", "排第 2 位", "被推荐"]);
	});

	it("shows total comparable brands when position comes from full-brand mention order", () => {
		expect(
			outcomeParts(
				{
					brandMentioned: true,
					recommendation: "MENTIONED_ONLY",
					brandRank: null,
					brandPosition: 4,
					brandPositionSource: "MENTION_ORDER",
					mentionedBrands: ["施耐德", "ABB", "正泰", "示例电气", "德力西"],
					competitorsMentioned: [],
				},
				"示例电气",
			),
		).toEqual(["提到了示例电气", "排第 4 位（共 5 个品牌）", "只是提到，没有推荐"]);
	});

	it("omits rank when the answer has no comparable brand ordering", () => {
		expect(
			outcomeParts(
				{
					brandMentioned: true,
					recommendation: "MENTIONED_ONLY",
					brandRank: null,
					brandPosition: null,
					brandPositionSource: null,
					mentionedBrands: ["示例电气"],
					competitorsMentioned: [],
				},
				"示例电气",
			),
		).toEqual(["提到了示例电气", "只是提到，没有推荐"]);
	});
});

describe("pickReplaySample", () => {
	const sample = (id: string, platform: "doubao" | "deepseek" | "yuanbao", brandMentioned: boolean) => ({
		id,
		platform,
		surfaceMode: "LIVE_SURFACE" as const,
		sampledAt: "2026-11-28T00:00:00.000Z",
		brandMentioned,
		recommendation: brandMentioned ? ("MENTIONED_ONLY" as const) : ("NOT_MENTIONED" as const),
		brandRank: null,
		brandPosition: null,
	});

	it("prefers a platform whose latest sample mentions our brand when no platform is pinned", () => {
		const doubaoNew = sample("d-new", "doubao", false);
		const doubaoOld = sample("d-old", "doubao", true);
		const yuanbaoNew = sample("y-new", "yuanbao", true);
		const samples = [doubaoNew, yuanbaoNew, doubaoOld];
		const grouped = new Map([
			["doubao" as const, [doubaoNew, doubaoOld]],
			["yuanbao" as const, [yuanbaoNew]],
		]);
		expect(pickReplaySample(samples, grouped, {})?.id).toBe("y-new");
	});

	it("respects explicit platform and observation selections over default mention preference", () => {
		const doubaoNew = sample("d-new", "doubao", false);
		const yuanbaoNew = sample("y-new", "yuanbao", true);
		const samples = [doubaoNew, yuanbaoNew];
		const grouped = new Map([
			["doubao" as const, [doubaoNew]],
			["yuanbao" as const, [yuanbaoNew]],
		]);
		expect(pickReplaySample(samples, grouped, { platform: "doubao" })?.id).toBe("d-new");
		expect(pickReplaySample(samples, grouped, { observationId: "d-new" })?.id).toBe("d-new");
	});
});
