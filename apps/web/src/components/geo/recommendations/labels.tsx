import type { GeoPriority, GeoRecommendationKind } from "@workspace/geo-domain";
import { type GeoBadgeTone, GeoStatusBadge } from "@/components/geo/shell/status-badge";

export const recommendationKeys = {
	all: (organizationId: string) => ["geo-recommendations", organizationId] as const,
	list: (organizationId: string) => ["geo-recommendations", organizationId, "list"] as const,
	comparison: (organizationId: string) => ["geo-recommendations", organizationId, "comparison"] as const,
};

const PRIORITY: Record<GeoPriority, { label: string; tone: GeoBadgeTone; className: string }> = {
	P0: { label: "P0 最优先", tone: "danger", className: "border-rose-200 bg-rose-50 text-rose-700" },
	P1: { label: "P1 优先", tone: "warning", className: "border-amber-200 bg-amber-50 text-amber-800" },
	P2: { label: "P2 建议", tone: "info", className: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]" },
	P3: { label: "P3 可选", tone: "neutral", className: "border-slate-200 bg-slate-50 text-slate-600" },
};

export const PRIORITY_ACCENT_BORDER: Record<GeoPriority, string> = {
	P0: "border-l-rose-500",
	P1: "border-l-amber-500",
	P2: "border-l-[#0183E4]",
	P3: "border-l-slate-300",
};

export const RECOMMENDATION_TAB_LABELS: Record<GeoRecommendationKind, string> = {
	CONTENT_GAP: "官网内容缺口",
	THIRD_PARTY_CHANNEL: "站外渠道补充",
	SITE_FIX: "官网技术修复",
	FACT_CORRECTION: "事实纠错",
};

export function RecommendationPriorityBadge({ priority }: { priority: GeoPriority }) {
	const entry = PRIORITY[priority];
	return <GeoStatusBadge label={entry.label} tone={entry.tone} className={entry.className} />;
}

export function formatRate(rate: number | null): string {
	return rate === null ? "数据不足" : `${Math.round(rate * 100)}%`;
}
