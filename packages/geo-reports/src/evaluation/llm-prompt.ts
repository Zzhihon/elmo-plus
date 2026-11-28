import { GEO_RECOMMENDATIONS, type GeoDictionarySnapshot } from "@workspace/geo-domain";
import { z } from "zod";

function namesOf(snapshot: GeoDictionarySnapshot, kind: "OWN" | "COMPETITOR"): string {
	return snapshot.entities
		.filter((entity) => entity.kind === kind && entity.status === "ACTIVE")
		.map((entity) => [entity.displayName, entity.shortName, ...entity.aliases].filter(Boolean).join(" / "))
		.join("；");
}

/**
 * The single structured completion the semantic layer asks for. Only the question, the
 * captured answer and the dictionary names go out; nothing from the knowledge base does.
 */
export function buildSemanticPrompt(input: {
	question: string;
	answer: string;
	dictionary: GeoDictionarySnapshot;
}): string {
	return [
		"你是 B2B 采购问答的评估员。根据下面一条 AI 回答，判断它如何对待“本品牌”。只依据回答原文，不要使用外部知识。",
		"",
		`本品牌名称（任一名称出现即视为提及）：${namesOf(input.dictionary, "OWN") || "（无）"}`,
		`竞品名称：${namesOf(input.dictionary, "COMPETITOR") || "（无）"}`,
		"",
		"判定口径：",
		"- RECOMMENDED：回答明确正向推荐本品牌（推荐、首选、建议选择，或把它列入推荐清单）。",
		"- MENTIONED_ONLY：提到本品牌，但没有明确推荐，也没有负面警示（仅列举、对比、引用不算推荐）。",
		"- NEGATIVE：对本品牌给出负面评价或警示（不推荐、谨慎、投诉、质量问题等）。",
		"- NOT_MENTIONED：完全没有提到本品牌。",
		"- hasOrderedList：回答是否包含给厂商或品牌排序的编号清单；没有排序时为 false，不要推测名次。",
		"- brandRank：本品牌在该编号清单中的位置（从 1 开始；若分梯队各自从 1 编号，按回答整体顺位计数），不在清单中或没有编号清单时为 null。",
		"- mentionedBrands：回答中实质提到或列举的所有同品类品牌/厂商名称（包含未列入上方竞品名称的品牌），按回答中的推荐/列举先后顺序列出并去重。必须逐字摘录回答原文中的写法，不要补全、翻译或改写；忽略开头仅复述问题时的提及；不要列出产品品类、平台网站、行业协会或“本地厂家”等泛称；没有则返回空数组。",
		"- brandPosition：本品牌在 mentionedBrands 中的位置（从 1 开始，覆盖无序列表、表格与正文段落）。未提及本品牌，或回答中只提到本品牌、没有其他同品类品牌可比时为 null。",
		"- evidenceQuote：逐字摘录支持你结论的原文片段（不超过 120 字），找不到时为 null。",
		"- confidence：0 到 1 之间，表示你对结论的把握。",
		"",
		`问题：${input.question}`,
		"",
		"回答原文：",
		input.answer,
	].join("\n");
}

/** What the model must return; nothing it says is stored as a result, only compared with the rules. */
export const semanticJudgementSchema = z.object({
	brandMentioned: z.boolean(),
	recommendation: z.enum(GEO_RECOMMENDATIONS),
	hasOrderedList: z.boolean(),
	brandRank: z.number().int().min(1).max(50).nullable(),
	mentionedBrands: z.array(z.string().min(1).max(120)).max(50),
	brandPosition: z.number().int().min(1).max(50).nullable(),
	evidenceQuote: z.string().max(400).nullable(),
	confidence: z.number().min(0).max(1),
});
export type SemanticJudgement = z.infer<typeof semanticJudgementSchema>;
