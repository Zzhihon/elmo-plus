import {
	GEO_PLATFORM_LABELS,
	GEO_SURFACE_MODE_LABELS,
	type GeoPlatform,
	type GeoSurfaceMode,
} from "@workspace/geo-domain";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { type GeoBadgeTone, GeoStatusBadge } from "./status-badge";

const SURFACE_TONES: Record<GeoSurfaceMode, GeoBadgeTone> = {
	LIVE_SURFACE: "info",
	BROWSER_AGENT: "info",
	MODEL_API: "warning",
	MANUAL_EVIDENCE: "neutral",
};

export const GEO_CUSTOMER_MODE_LABELS: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "真实产品端",
	BROWSER_AGENT: "浏览器实测",
	MANUAL_EVIDENCE: "人工记录",
	MODEL_API: "模型接口（API）",
};

export const GEO_CUSTOMER_MODE_DESCRIPTIONS: Record<GeoSurfaceMode, string> = {
	LIVE_SURFACE: "在 AI 平台官方网页/App 内真实提问获得的结果",
	BROWSER_AGENT: "在已登录的真实 AI 网页端自动提问并留存截图的结果",
	MANUAL_EVIDENCE: "运营人员人工提问并上传截图留存的结果",
	MODEL_API: "通过模型 API 获取的回答，可能与真实 App 联网结果存在差异",
};

/** Always shown beside a sampled answer: a model API result must never read as the product's own answer. */
export function GeoSurfaceModeBadge({ mode }: { mode: GeoSurfaceMode }) {
	return <GeoStatusBadge label={GEO_SURFACE_MODE_LABELS[mode]} tone={SURFACE_TONES[mode]} />;
}

export function GeoCustomerModeBadge({ mode, className }: { mode: GeoSurfaceMode; className?: string }) {
	return (
		<Tooltip>
			<TooltipTrigger render={<span className="inline-flex cursor-help" />}>
				<GeoStatusBadge label={GEO_CUSTOMER_MODE_LABELS[mode]} tone={SURFACE_TONES[mode]} className={className} />
			</TooltipTrigger>
			<TooltipContent className="max-w-xs text-xs">{GEO_CUSTOMER_MODE_DESCRIPTIONS[mode]}</TooltipContent>
		</Tooltip>
	);
}

export function GeoPlatformBadge({ platform }: { platform: GeoPlatform }) {
	return <GeoStatusBadge label={GEO_PLATFORM_LABELS[platform]} />;
}

export function GeoFactPendingBadge() {
	return <GeoStatusBadge label="来源已采集、事实待审核" tone="warning" />;
}

export function GeoFactApprovedBadge() {
	return <GeoStatusBadge label="已审核事实" tone="success" />;
}
