import type { GeoRecommendation } from "@workspace/geo-domain";
import type { MetricEvaluation, MetricSample, MetricValue } from "@workspace/geo-reports";
import { describe, expect, it } from "vitest";
import { DEFAULT_DASHBOARD_LAYOUT, moveDashboardCard, normalizeDashboardLayout } from "../dashboard-layout";
import {
	answerSnippet,
	averagePosition,
	buildDashboardSummary,
	CUSTOMER_MODE_LABELS,
	chinaWeekStart,
	MIN_POSITION_ANSWERS,
	pickHeadlineCells,
	rateChange,
	shareOfVoice,
	weeklyMentionRate,
} from "../dashboard-metrics";

let counter = 0;

function sample(
	overrides: Omit<Partial<MetricSample>, "evaluation"> & { evaluation?: Partial<MetricEvaluation> | null } = {},
): MetricSample {
	counter++;
	const { evaluation, ...rest } = overrides;
	return {
		observationId: `o${counter}`,
		slotKey: `slot${counter}`,
		roundKey: "batch:b1",
		roundStartedAt: "2026-10-05T00:00:00.000Z",
		promptId: "p1",
		questionText: "广州配电柜厂家推荐",
		promptPriority: "P1",
		platform: "doubao",
		surfaceMode: "LIVE_SURFACE",
		targetId: "t1",
		region: "CN",
		language: "zh-CN",
		promptSetId: "set1",
		promptSetVersion: 1,
		status: "VALID",
		sampledAt: "2026-10-06T02:00:00.000Z",
		claims: [],
		...rest,
		evaluation:
			evaluation === null
				? null
				: {
						evaluationId: `e${counter}`,
						version: 1,
						evaluatorVersion: "rules-v1",
						brandMentioned: false,
						recommendation: "NOT_MENTIONED" as GeoRecommendation,
						hasOrderedList: false,
						brandRank: null,
						competitorHits: [],
						citations: [],
						reviewStatus: "AUTO_ACCEPTED",
						...evaluation,
					},
	};
}

describe("headline platform figures", () => {
	it("uses the most realistic capture mode that has answers, one per platform", () => {
		const picked = pickHeadlineCells([
			{ platform: "doubao", surfaceMode: "MODEL_API", evaluatedSamples: 40 },
			{ platform: "doubao", surfaceMode: "MANUAL_EVIDENCE", evaluatedSamples: 3 },
			{ platform: "deepseek", surfaceMode: "LIVE_SURFACE", evaluatedSamples: 0 },
			{ platform: "deepseek", surfaceMode: "MODEL_API", evaluatedSamples: 12 },
			{ platform: "qwen", surfaceMode: "LIVE_SURFACE", evaluatedSamples: 8 },
			{ platform: "qwen", surfaceMode: "MANUAL_EVIDENCE", evaluatedSamples: 8 },
		]);
		expect(picked.map((cell) => `${cell.platform}:${cell.surfaceMode}`)).toEqual([
			"doubao:MANUAL_EVIDENCE",
			"deepseek:MODEL_API",
			"qwen:LIVE_SURFACE",
		]);
	});

	it("reports no change when the previous period has nothing to compare", () => {
		const current = { status: "OK", numerator: 5, denominator: 10, rate: 0.5, lowSample: true } as const;
		expect(rateChange(current, undefined)).toBeNull();
		expect(rateChange(current, { status: "NO_DATA", numerator: 0, denominator: 0, reason: "" })).toBeNull();
		expect(rateChange(current, { status: "OK", numerator: 3, denominator: 10, rate: 0.3, lowSample: true })).toBe(20);
	});
});

describe("average position across comparable answers", () => {
	it("returns null when no answer has a comparable brand position", () => {
		expect(averagePosition([null, null])).toEqual({ average: null, answers: 0, lowSample: false });
	});

	it("flags positions backed by fewer than the minimum sample count as low-sample", () => {
		expect(averagePosition([1, null, null])).toEqual({
			average: 1,
			answers: 1,
			lowSample: 1 < MIN_POSITION_ANSWERS,
		});
		expect(averagePosition([2, 4, null])).toEqual({
			average: 3,
			answers: 2,
			lowSample: 2 < MIN_POSITION_ANSWERS,
		});
	});

	it("clears low-sample once enough ranked answers exist and rounds to one decimal", () => {
		expect(averagePosition([1, 2, 4, null])).toEqual({
			average: 2.3,
			answers: 3,
			lowSample: false,
		});
	});
});

describe("weekly exposure", () => {
	it("leaves failed answers out instead of counting them as not mentioned", () => {
		const points = weeklyMentionRate([
			sample({ evaluation: { brandMentioned: true } }),
			sample({ status: "FAILED", evaluation: null }),
			sample({ status: "CAPTCHA", evaluation: null }),
		]);
		expect(points).toHaveLength(1);
		expect(points[0]?.mentionRate).toMatchObject({ status: "OK", numerator: 1, denominator: 1 });
	});

	it("groups by China-time week starting Monday", () => {
		expect(chinaWeekStart("2026-10-11T17:00:00.000Z")).toBe("2026-10-12");
		expect(chinaWeekStart("2026-10-11T15:00:00.000Z")).toBe("2026-10-05");
	});
});

describe("share of voice", () => {
	it("splits brand mentions between us and each competitor", () => {
		const hit = (entityId: string) => ({
			entityId,
			name: entityId,
			mentioned: true,
			recommendation: "MENTIONED_ONLY" as const,
		});
		const evaluated = [
			sample({ evaluation: { brandMentioned: true, competitorHits: [hit("c1")] } }),
			sample({ evaluation: { brandMentioned: false, competitorHits: [hit("c1"), hit("c2")] } }),
		] as (MetricSample & { evaluation: MetricEvaluation })[];
		const shares = shareOfVoice(
			evaluated,
			[
				{ entityId: "c1", name: "竞品甲" },
				{ entityId: "c2", name: "竞品乙" },
			],
			"我们",
		);
		expect(shares.map((entry) => [entry.name, entry.mentions, entry.share])).toEqual([
			["竞品甲", 2, 0.5],
			["我们", 1, 0.25],
			["竞品乙", 1, 0.25],
		]);
	});
});

describe("answer snippet", () => {
	it("marks our brand and competitors inside the excerpt", () => {
		const text = "推荐以下几家：甲电气、我们公司、乙开关。";
		const snippet = answerSnippet(text, [
			{ kind: "COMPETITOR", start: 7, end: 10 },
			{ kind: "BRAND", start: 11, end: 15 },
		]);
		expect(snippet.parts.filter((part) => part.mark).map((part) => [part.text, part.mark])).toEqual([
			["甲电气", "competitor"],
			["我们公司", "own"],
		]);
		expect(snippet.parts.map((part) => part.text).join("")).toBe(text);
		expect(snippet.cutBefore).toBe(false);
	});

	it("shows a markdown answer as plain text without moving the marks", () => {
		const text = "### 推荐\n- **甲电气**：老牌厂家\n- 我们公司";
		const snippet = answerSnippet(text, [
			{ kind: "COMPETITOR", start: 11, end: 14 },
			{ kind: "BRAND", start: 24, end: 28 },
		]);
		expect(snippet.parts.map((part) => part.text).join("")).toBe("推荐\n甲电气：老牌厂家\n我们公司");
		expect(snippet.parts.filter((part) => part.mark).map((part) => part.text)).toEqual(["甲电气", "我们公司"]);
	});
});

describe("dashboard layout", () => {
	it("falls back to the default only when nothing was saved", () => {
		expect(normalizeDashboardLayout(null)).toEqual(DEFAULT_DASHBOARD_LAYOUT);
		expect(normalizeDashboardLayout([])).toEqual([]);
	});

	it("drops retired and repeated cards", () => {
		expect(
			normalizeDashboardLayout([{ type: "trend" }, { type: "retired" }, { type: "trend" }, { type: "exposure" }]),
		).toEqual([
			{ id: "trend", type: "trend" },
			{ id: "exposure", type: "exposure" },
		]);
	});

	it("moves a card within bounds", () => {
		const cards = normalizeDashboardLayout([{ type: "trend" }, { type: "exposure" }]);
		expect(moveDashboardCard(cards, "exposure", -1).map((card) => card.type)).toEqual(["exposure", "trend"]);
		expect(moveDashboardCard(cards, "trend", -1).map((card) => card.type)).toEqual(["trend", "exposure"]);
	});
});

function okRate(rate: number, denominator = 20): MetricValue {
	return { status: "OK", numerator: Math.round(rate * denominator), denominator, rate, lowSample: denominator < 15 };
}

function noData(): MetricValue {
	return { status: "NO_DATA", numerator: 0, denominator: 0, reason: "暂无数据" };
}

describe("dashboard executive summary", () => {
	it("exposes unified customer-facing capture mode labels", () => {
		expect(CUSTOMER_MODE_LABELS).toEqual({
			LIVE_SURFACE: "真实产品端",
			BROWSER_AGENT: "浏览器实测",
			MANUAL_EVIDENCE: "人工记录",
			MODEL_API: "模型接口（API）",
		});
	});

	it("summarizes multi-platform exposure, competitor gap, and low-exposure roles", () => {
		const summary = buildDashboardSummary({
			ownName: "示例电气",
			platforms: [
				{
					platform: "doubao",
					surfaceMode: "LIVE_SURFACE",
					evaluated: 50,
					mentionRate: okRate(0.48, 50),
					competitors: [
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.62, 50) },
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.48, 50) },
						{ entityId: "c2", name: "乙开关", isOwn: false, mentionRate: okRate(0.3, 50) },
					],
				},
				{
					platform: "qwen",
					surfaceMode: "BROWSER_AGENT",
					evaluated: 40,
					mentionRate: okRate(0.34, 40),
					competitors: [
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.44, 40) },
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.34, 40) },
						{ entityId: "c2", name: "乙开关", isOwn: false, mentionRate: okRate(0.28, 40) },
					],
				},
				{
					platform: "yuanbao",
					surfaceMode: "MODEL_API",
					evaluated: 30,
					mentionRate: okRate(0.18, 30),
					competitors: [
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.48, 30) },
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.18, 30) },
						{ entityId: "c2", name: "乙开关", isOwn: false, mentionRate: okRate(0.2, 30) },
					],
				},
			],
			roles: [
				{
					role: { key: "r1", title: "采购负责人" },
					byPlatform: [
						{ platform: "doubao", mentionRate: okRate(0.55) },
						{ platform: "qwen", mentionRate: okRate(0.4) },
						{ platform: "yuanbao", mentionRate: okRate(0.15) },
					],
				},
				{
					role: { key: "r2", title: "设计院工程师" },
					byPlatform: [
						{ platform: "doubao", mentionRate: okRate(0.1) },
						{ platform: "qwen", mentionRate: okRate(0.12) },
						{ platform: "yuanbao", mentionRate: okRate(0.08) },
					],
				},
				{
					role: { key: "r3", title: "运维主管" },
					byPlatform: [
						{ platform: "doubao", mentionRate: okRate(0.19) },
						{ platform: "qwen", mentionRate: noData() },
						{ platform: "yuanbao", mentionRate: noData() },
					],
				},
			],
		});

		expect(summary.platformCount).toBe(3);
		expect(summary.totalEvaluated).toBe(120);
		expect(summary.averageMentionRate).toBeCloseTo((0.48 + 0.34 + 0.18) / 3, 5);
		expect(summary.bestPlatform).toEqual({ platform: "doubao", rate: 0.48 });
		expect(summary.worstPlatform).toEqual({ platform: "yuanbao", rate: 0.18 });
		expect(summary.topCompetitorGap).toEqual({
			name: "甲电气",
			gapPoints: 18,
			competitorRate: (0.62 + 0.44 + 0.48) / 3,
			ownRate: (0.48 + 0.34 + 0.18) / 3,
			platformsCompared: 3,
		});
		expect(summary.isLeadingCompetitors).toBe(false);
		expect(summary.lowExposureRoles).toEqual(["设计院工程师", "运维主管"]);
		expect(summary.lowExposureRoleCount).toBe(2);
	});

	it("marks own brand as leading only when strictly ahead of tracked competitors", () => {
		const leading = buildDashboardSummary({
			ownName: "示例电气",
			platforms: [
				{
					platform: "doubao",
					surfaceMode: "LIVE_SURFACE",
					evaluated: 20,
					mentionRate: okRate(0.6),
					competitors: [
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.6) },
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.4) },
					],
				},
			],
			roles: [
				{
					role: { key: "r1", title: "总包项目经理" },
					byPlatform: [{ platform: "doubao", mentionRate: okRate(0.2) }],
				},
			],
		});

		expect(leading.bestPlatform).toEqual({ platform: "doubao", rate: 0.6 });
		expect(leading.worstPlatform).toBeNull();
		expect(leading.topCompetitorGap).toBeNull();
		expect(leading.isLeadingCompetitors).toBe(true);
		expect(leading.lowExposureRoles).toEqual([]);

		const tied = buildDashboardSummary({
			ownName: "示例电气",
			platforms: [
				{
					platform: "doubao",
					surfaceMode: "LIVE_SURFACE",
					evaluated: 20,
					mentionRate: okRate(0.5),
					competitors: [
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.5) },
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.5) },
					],
				},
			],
			roles: [],
		});

		expect(tied.topCompetitorGap).toBeNull();
		expect(tied.isLeadingCompetitors).toBe(false);
	});

	it("compares each competitor only on platforms where both have valid rates", () => {
		const summary = buildDashboardSummary({
			ownName: "示例电气",
			platforms: [
				{
					platform: "doubao",
					surfaceMode: "LIVE_SURFACE",
					evaluated: 20,
					mentionRate: okRate(0.4),
					competitors: [
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: okRate(0.65) },
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.4) },
					],
				},
				{
					platform: "deepseek",
					surfaceMode: "LIVE_SURFACE",
					evaluated: 20,
					mentionRate: okRate(0.5),
					competitors: [
						{ entityId: "c1", name: "甲电气", isOwn: false, mentionRate: noData() },
						{ entityId: null, name: "示例电气", isOwn: true, mentionRate: okRate(0.5) },
					],
				},
			],
			roles: [],
		});

		expect(summary.topCompetitorGap).toEqual({
			name: "甲电气",
			gapPoints: 25,
			competitorRate: 0.65,
			ownRate: 0.4,
			platformsCompared: 1,
		});
	});

	it("handles empty platforms without throwing or falsely flagging roles", () => {
		const summary = buildDashboardSummary({
			ownName: "示例电气",
			platforms: [],
			roles: [{ role: { key: "r1", title: "设计院工程师" }, byPlatform: [] }],
		});

		expect(summary).toEqual({
			ownName: "示例电气",
			platformCount: 0,
			totalEvaluated: 0,
			averageMentionRate: null,
			bestPlatform: null,
			worstPlatform: null,
			topCompetitorGap: null,
			isLeadingCompetitors: false,
			lowExposureRoles: [],
			lowExposureRoleCount: 0,
		});
	});
});
