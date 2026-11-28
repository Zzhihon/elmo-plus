import { GEO_PLATFORM_LABELS, type GeoPlatform, type GeoSurfaceMode } from "@workspace/geo-domain";
import type { ConsoleOutcome, ConsoleSampleSummary } from "@/server/geo/console-core";

export const SURFACE_MODE_LABELS: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "真实产品端",
	BROWSER_AGENT: "浏览器实测",
	MANUAL_EVIDENCE: "人工记录",
	MODEL_API: "模型接口（API）",
};

export const SURFACE_MODE_BADGE_CLASS: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]",
	BROWSER_AGENT: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]",
	MANUAL_EVIDENCE: "border-slate-200 bg-slate-100 text-slate-700",
	MODEL_API: "border-amber-200 bg-amber-50 text-amber-800",
};

export function channelLabel(platform: GeoPlatform, surfaceMode: GeoSurfaceMode): string {
	return `${GEO_PLATFORM_LABELS[platform]} · ${SURFACE_MODE_LABELS[surfaceMode]}`;
}

const RECOMMENDATION_WORDS = {
	RECOMMENDED: "被推荐",
	MENTIONED_ONLY: "只是提到，没有推荐",
	NEGATIVE: "带有负面评价",
	NOT_MENTIONED: null,
} as const;

/** One line a client can read at a glance: were we there, where, and how were we described. */
export function outcomeParts(outcome: ConsoleOutcome, brandName: string): string[] {
	if (!outcome.brandMentioned) {
		const competitors = outcome.competitorsMentioned;
		return [
			`没有提到${brandName}`,
			...(competitors.length > 0 ? [`提到了 ${competitors.length} 个竞品：${competitors.join("、")}`] : []),
		];
	}
	const parts = [`提到了${brandName}`];
	const position = outcome.brandPosition ?? outcome.brandRank;
	if (position !== null) {
		parts.push(
			outcome.brandPositionSource === "MENTION_ORDER" && outcome.mentionedBrands.length >= 2
				? `排第 ${position} 位（共 ${outcome.mentionedBrands.length} 个品牌）`
				: `排第 ${position} 位`,
		);
	}
	const words = RECOMMENDATION_WORDS[outcome.recommendation];
	if (words) parts.push(words);
	return parts;
}

/**
 * Picks which sample to display for a question: an explicit choice always wins; otherwise
 * land on a platform whose latest answer actually mentioned us before falling back to newest.
 */
export function pickReplaySample(
	samples: readonly ConsoleSampleSummary[],
	grouped: ReadonlyMap<GeoPlatform, readonly ConsoleSampleSummary[]>,
	selection: { observationId?: string; platform?: GeoPlatform },
): ConsoleSampleSummary | undefined {
	if (selection.observationId) {
		const exact = samples.find((sample) => sample.id === selection.observationId);
		if (exact) return exact;
	}
	if (selection.platform) {
		const forPlatform = grouped.get(selection.platform)?.[0];
		if (forPlatform) return forPlatform;
	}
	for (const list of grouped.values()) {
		const latest = list[0];
		if (latest?.brandMentioned) return latest;
	}
	return samples[0];
}

export const consoleKeys = {
	all: (organizationId: string) => ["geo", organizationId, "console"] as const,
	questions: (organizationId: string) => ["geo", organizationId, "console", "questions"] as const,
	samples: (organizationId: string, promptId: string) =>
		["geo", organizationId, "console", "samples", promptId] as const,
	answer: (organizationId: string, observationId: string) =>
		["geo", organizationId, "console", "answer", observationId] as const,
	live: (organizationId: string) => ["geo", organizationId, "console", "live"] as const,
};
