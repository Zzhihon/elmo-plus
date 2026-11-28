import { GEO_PLATFORM_LABELS, type GeoPlatform, type GeoSurfaceMode } from "@workspace/geo-domain";
import type { MetricValue } from "@workspace/geo-reports";
import { CUSTOMER_MODE_LABELS } from "@/server/geo/dashboard-metrics";

export const dashboardKeys = {
	all: (organizationId: string) => ["geo-dashboard", organizationId] as const,
	data: (organizationId: string) => ["geo-dashboard", organizationId, "data"] as const,
	layout: (organizationId: string) => ["geo-dashboard", organizationId, "layout"] as const,
	improvements: (organizationId: string) => ["geo-dashboard", organizationId, "improvements"] as const,
	site: (organizationId: string) => ["geo-dashboard", organizationId, "site"] as const,
};

export const CUSTOMER_MODE_BADGE_STYLES: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]",
	BROWSER_AGENT: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]",
	MANUAL_EVIDENCE: "border-slate-200 bg-slate-100 text-slate-700",
	MODEL_API: "border-amber-200 bg-amber-50 text-amber-800",
};

export const CUSTOMER_MODE_TOOLTIPS: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "在 AI 平台官方网页/App 内真实提问获得的结果",
	BROWSER_AGENT: "在已登录的真实 AI 网页端自动提问并留存截图的结果",
	MANUAL_EVIDENCE: "运营人员人工提问并上传截图留存的结果",
	MODEL_API: "通过模型 API 获取的回答，可能与真实 App 联网结果存在差异",
};

export const METRIC_DEFINITIONS = [
	{ key: "mentionRate", term: "曝光率", definition: "AI 成功回答的问题里，提到我们品牌的比例" },
	{
		key: "recommendationRate",
		term: "推荐率",
		definition: "AI 成功回答的问题里，经确认明确推荐我们的比例（待复核暂不计入）",
	},
	{
		key: "position",
		term: "平均位次",
		definition:
			"回答给出排序榜单或与其他品牌同场列举时，我们在所有被提及品牌中的平均顺位（含未录入竞品）；孤立提及或无可比排序时不计入",
	},
	{ key: "ownCitation", term: "官网被引用", definition: "AI 回答里引用了我们官网页面的比例" },
] as const;

export function percent(value: MetricValue): string {
	return value.status === "OK" ? `${Math.round(value.rate * 100)}%` : "—";
}

export function percentRate(rate: number): string {
	return `${Math.round(rate * 100)}%`;
}

export function shareLabel(share: number | null): string {
	return share === null ? "—" : `${Math.round(share * 100)}%`;
}

export function platformModeLabel(platform: GeoPlatform, mode: GeoSurfaceMode): string {
	return `${GEO_PLATFORM_LABELS[platform]} · ${CUSTOMER_MODE_LABELS[mode]}`;
}

export function errorText(error: unknown): string {
	return error instanceof Error ? error.message : "加载失败，请稍后再试";
}
