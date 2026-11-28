import type { GeoDictionarySnapshot, GeoEvaluationSignals, GeoLlmSignals } from "@workspace/geo-domain";
import { dictionaryTerms, findAliasHits } from "./alias-match";
import { toMatchText } from "./text";

export type BrandPositionSource = "ORDERED_LIST" | "MENTION_ORDER";

export interface EffectiveBrandPosition {
	position: number;
	source: BrandPositionSource;
	totalBrands: number | null;
	mentionedBrands: string[];
}

export interface GroundedBrandPosition {
	mentionedBrands: string[];
	brandPosition: number | null;
}

export function isLlmEvaluationSignals(value: unknown): value is GeoLlmSignals {
	return typeof value === "object" && value !== null && "recommendation" in value;
}

interface GroundedBrandEntry {
	name: string;
	rawIndex: number;
	isOwn: boolean;
	isCompetitor: boolean;
	dedupeKey: string;
}

function classifyRawBrand(
	raw: string,
	rawIndex: number,
	terms: ReturnType<typeof dictionaryTerms>,
	normalizedAnswer: string,
	ownInAnswer: boolean,
): GroundedBrandEntry | null {
	const name = raw.trim();
	const norm = toMatchText(name).text;
	if (!name || !norm) return null;

	const hits = findAliasHits(name, terms);
	const ownHit = hits.some((hit) => hit.kind === "OWN");
	const competitorHit = hits.find((hit) => hit.kind === "COMPETITOR");
	const isOwn = ownHit && !competitorHit;
	const isCompetitor = Boolean(competitorHit) && !ownHit;

	if (!normalizedAnswer.includes(norm) && !(isOwn && ownInAnswer)) return null;

	const dedupeKey = isOwn
		? "own"
		: isCompetitor && competitorHit
			? `competitor:${competitorHit.entityId}`
			: `text:${norm}`;
	return { name, rawIndex: rawIndex + 1, isOwn, isCompetitor, dedupeKey };
}

function locateOwnPosition(
	grounded: readonly GroundedBrandEntry[],
	rawBrandPosition: number | null,
	brandMentioned: boolean,
): number | null {
	if (!brandMentioned || grounded.length < 2) return null;
	const ownIdx = grounded.findIndex((entry) => entry.isOwn);
	if (ownIdx >= 0) return ownIdx + 1;
	if (rawBrandPosition === null || !Number.isInteger(rawBrandPosition) || rawBrandPosition < 1) return null;
	const matchedIdx = grounded.findIndex((entry) => entry.rawIndex === rawBrandPosition && !entry.isCompetitor);
	return matchedIdx >= 0 ? matchedIdx + 1 : null;
}

/**
 * Verifies LLM-extracted brand names against the answer text so hallucinated brands
 * cannot shift the position, collapses alias duplicates, and requires at least two
 * comparable brands before assigning a position (a lone mention is never ranked #1).
 */
export function groundMentionedBrands(input: {
	answer: string;
	dictionary: GeoDictionarySnapshot;
	rawBrands: readonly string[];
	rawBrandPosition: number | null;
	brandMentioned: boolean;
}): GroundedBrandPosition {
	const normalizedAnswer = toMatchText(input.answer).text;
	const terms = dictionaryTerms(input.dictionary);
	const ownInAnswer =
		findAliasHits(
			input.answer,
			terms.filter((term) => term.kind === "OWN"),
		).length > 0;

	const grounded: GroundedBrandEntry[] = [];
	const seenKeys = new Set<string>();
	for (let rawIndex = 0; rawIndex < input.rawBrands.length; rawIndex++) {
		const entry = classifyRawBrand(input.rawBrands[rawIndex] ?? "", rawIndex, terms, normalizedAnswer, ownInAnswer);
		if (!entry || seenKeys.has(entry.dedupeKey)) continue;
		seenKeys.add(entry.dedupeKey);
		grounded.push(entry);
	}

	return {
		mentionedBrands: grounded.map((entry) => entry.name),
		brandPosition: locateOwnPosition(grounded, input.rawBrandPosition, input.brandMentioned),
	};
}

/**
 * Single source of truth for where our brand placed in an answer: explicit ordered-list
 * rank (or human-reviewed rank) comes first, falling back to the grounded full-brand
 * mention order from semantic evaluation. Never fabricates a rank from configured-only
 * competitor spans.
 */
export function effectiveBrandPosition(evaluation: {
	brandMentioned: boolean;
	brandRank: number | null;
	signals?: GeoEvaluationSignals | null;
}): EffectiveBrandPosition | null {
	if (!evaluation.brandMentioned) return null;
	const llm = isLlmEvaluationSignals(evaluation.signals?.llm) ? evaluation.signals.llm : null;
	const mentionedBrands = Array.isArray(llm?.mentionedBrands)
		? llm.mentionedBrands.filter((name): name is string => typeof name === "string" && name.trim().length > 0)
		: [];
	const totalBrands = mentionedBrands.length >= 2 ? mentionedBrands.length : null;

	if (evaluation.brandRank !== null && Number.isInteger(evaluation.brandRank) && evaluation.brandRank >= 1) {
		return {
			position: evaluation.brandRank,
			source: "ORDERED_LIST",
			totalBrands,
			mentionedBrands,
		};
	}

	const llmPosition = llm?.brandPosition;
	if (
		typeof llmPosition === "number" &&
		Number.isInteger(llmPosition) &&
		llmPosition >= 1 &&
		mentionedBrands.length >= 2 &&
		llmPosition <= mentionedBrands.length
	) {
		return {
			position: llmPosition,
			source: "MENTION_ORDER",
			totalBrands: mentionedBrands.length,
			mentionedBrands,
		};
	}

	return null;
}
