import type { GeoDictionarySnapshot, GeoEvaluationSignals } from "@workspace/geo-domain";
import { describe, expect, it } from "vitest";
import { effectiveBrandPosition, groundMentionedBrands } from "./position";

const baseEntity = {
	legalName: null,
	historicalNames: [],
	domains: [],
	officialUrl: null,
	regions: [],
	status: "ACTIVE" as const,
	factStatus: "UNVERIFIED" as const,
};

const dictionary: GeoDictionarySnapshot = {
	entities: [
		{
			...baseEntity,
			id: "own",
			kind: "OWN",
			displayName: "示例电气",
			shortName: "示例",
			aliases: ["SL Electric"],
		},
		{ ...baseEntity, id: "rival", kind: "COMPETITOR", displayName: "示例科技", shortName: null, aliases: [] },
		{ ...baseEntity, id: "grid", kind: "COMPETITOR", displayName: "样华设备", shortName: "样华", aliases: [] },
	],
	products: [],
};

describe("groundMentionedBrands", () => {
	it("ranks our brand honestly among unconfigured competitors in unordered prose", () => {
		const answer = "常见高低压开关柜厂商包括施耐德、ABB、正泰以及示例电气。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["施耐德", "ABB", "正泰", "示例电气"],
				rawBrandPosition: 4,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["施耐德", "ABB", "正泰", "示例电气"],
			brandPosition: 4,
		});
	});

	it("drops hallucinated brands not in the answer and recalculates our position", () => {
		const answer = "主流选择有施耐德和示例电气。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["西门子", "施耐德", "示例电气"],
				rawBrandPosition: 3,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["施耐德", "示例电气"],
			brandPosition: 2,
		});
	});

	it("does not fabricate position #1 when our brand is the only brand mentioned", () => {
		const answer = "示例电气在华南有开关柜工厂。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["示例电气"],
				rawBrandPosition: 1,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["示例电气"],
			brandPosition: null,
		});
	});

	it("does not confuse a competitor whose name contains our short name with our own brand", () => {
		const answer = "可以考虑示例科技、施耐德，以及示例电气。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["示例科技", "施耐德", "示例电气"],
				rawBrandPosition: 3,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["示例科技", "施耐德", "示例电气"],
			brandPosition: 3,
		});
	});

	it("collapses duplicate aliases for the same competitor or own brand", () => {
		const answer = "样华设备（简称样华）交付稳定，示例（示例电气）也可参考。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["样华设备", "样华", "示例", "示例电气"],
				rawBrandPosition: 3,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["样华设备", "示例"],
			brandPosition: 2,
		});
	});

	it("keeps our brand grounded when the answer uses a short alias and the model writes the display name", () => {
		const answer = "除了施耐德之外，SL Electric 也有相关成套方案。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["施耐德", "示例电气"],
				rawBrandPosition: 2,
				brandMentioned: true,
			}),
		).toEqual({
			mentionedBrands: ["施耐德", "示例电气"],
			brandPosition: 2,
		});
	});

	it("returns null position when the answer did not mention our brand", () => {
		const answer = "推荐施耐德和 ABB。";
		expect(
			groundMentionedBrands({
				answer,
				dictionary,
				rawBrands: ["施耐德", "ABB"],
				rawBrandPosition: 1,
				brandMentioned: false,
			}),
		).toEqual({
			mentionedBrands: ["施耐德", "ABB"],
			brandPosition: null,
		});
	});
});

function llmSignals(
	overrides: Partial<Exclude<GeoEvaluationSignals["llm"], { error: string } | null>>,
): GeoEvaluationSignals {
	return {
		rules: { recommendation: "MENTIONED_ONLY", confidence: 0.7, cues: [] },
		productHits: [],
		llm: {
			model: "test-model",
			brandMentioned: true,
			recommendation: "MENTIONED_ONLY",
			hasOrderedList: false,
			brandRank: null,
			mentionedBrands: [],
			brandPosition: null,
			confidence: 0.9,
			evidenceQuote: null,
			quoteFound: false,
			...overrides,
		},
	};
}

describe("effectiveBrandPosition", () => {
	it("prefers explicit ordered-list rank over semantic mention order", () => {
		expect(
			effectiveBrandPosition({
				brandMentioned: true,
				brandRank: 2,
				signals: llmSignals({ mentionedBrands: ["施耐德", "示例电气", "正泰"], brandPosition: 3 }),
			}),
		).toEqual({
			position: 2,
			source: "ORDERED_LIST",
			totalBrands: 3,
			mentionedBrands: ["施耐德", "示例电气", "正泰"],
		});
	});

	it("uses grounded semantic mention order when there is no numbered list", () => {
		expect(
			effectiveBrandPosition({
				brandMentioned: true,
				brandRank: null,
				signals: llmSignals({
					mentionedBrands: ["施耐德", "ABB", "西门子", "正泰", "示例电气"],
					brandPosition: 5,
				}),
			}),
		).toEqual({
			position: 5,
			source: "MENTION_ORDER",
			totalBrands: 5,
			mentionedBrands: ["施耐德", "ABB", "西门子", "正泰", "示例电气"],
		});
	});

	it("returns null when neither ordered list nor multi-brand extraction exists", () => {
		expect(effectiveBrandPosition({ brandMentioned: true, brandRank: null, signals: null })).toBeNull();
		expect(
			effectiveBrandPosition({
				brandMentioned: true,
				brandRank: null,
				signals: {
					rules: { recommendation: "MENTIONED_ONLY", confidence: 0.7, cues: [] },
					llm: { error: "Timeout" },
					productHits: [],
				},
			}),
		).toBeNull();
		expect(
			effectiveBrandPosition({
				brandMentioned: true,
				brandRank: null,
				signals: llmSignals({ mentionedBrands: ["示例电气"], brandPosition: 1 }),
			}),
		).toBeNull();
	});

	it("returns null whenever the brand is not mentioned", () => {
		expect(
			effectiveBrandPosition({
				brandMentioned: false,
				brandRank: 1,
				signals: llmSignals({ mentionedBrands: ["示例电气", "施耐德"], brandPosition: 1 }),
			}),
		).toBeNull();
	});
});
