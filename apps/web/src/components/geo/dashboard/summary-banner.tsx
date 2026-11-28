import { IconArrowRight, IconSparkles } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { GEO_PLATFORM_LABELS } from "@workspace/geo-domain";
import { buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import type { DashboardData } from "@/server/geo/dashboard-core";
import { buildDashboardSummary, type DashboardSummary } from "@/server/geo/dashboard-metrics";
import { percentRate } from "./format";

function formatRolePreview(roles: readonly string[]): string {
	if (roles.length <= 2) return roles.join("、");
	return `${roles.slice(0, 2).join("、")}等`;
}

function ExposureHeadline({ summary }: { summary: DashboardSummary }) {
	const { bestPlatform, worstPlatform, averageMentionRate } = summary;
	if (averageMentionRate === null) return null;

	if (summary.platformCount === 1 && bestPlatform) {
		return (
			<p className="text-sm leading-relaxed text-slate-700">
				「<span className="font-semibold text-slate-900">{summary.ownName}</span>」在{" "}
				<span className="font-medium text-slate-900">{GEO_PLATFORM_LABELS[bestPlatform.platform]}</span>{" "}
				中的品牌曝光率为{" "}
				<span className="font-semibold tabular-nums text-[#03538E]">{percentRate(bestPlatform.rate)}</span>（共{" "}
				<span className="tabular-nums">{summary.totalEvaluated}</span> 条有效回答）。
			</p>
		);
	}

	const showRange =
		bestPlatform !== null &&
		worstPlatform !== null &&
		Math.round(bestPlatform.rate * 100) > Math.round(worstPlatform.rate * 100);

	return (
		<p className="text-sm leading-relaxed text-slate-700">
			「<span className="font-semibold text-slate-900">{summary.ownName}</span>」在{" "}
			<span className="font-semibold tabular-nums text-slate-900">{summary.platformCount}</span> 个主流 AI
			平台中平均曝光率为{" "}
			<span className="font-semibold tabular-nums text-[#03538E]">{percentRate(averageMentionRate)}</span>
			{showRange && bestPlatform && worstPlatform && (
				<>
					（最高 {GEO_PLATFORM_LABELS[bestPlatform.platform]}{" "}
					<span className="font-semibold tabular-nums text-slate-900">{percentRate(bestPlatform.rate)}</span>
					，最低 {GEO_PLATFORM_LABELS[worstPlatform.platform]}{" "}
					<span className="font-semibold tabular-nums text-slate-900">{percentRate(worstPlatform.rate)}</span>）
				</>
			)}
			。
		</p>
	);
}

function GapAndRolesLine({ summary, hasRoles }: { summary: DashboardSummary; hasRoles: boolean }) {
	const competitorClause = summary.topCompetitorGap ? (
		<>
			当前落后头部竞品「<span className="font-medium text-slate-900">{summary.topCompetitorGap.name}</span>」
			<span className="font-semibold tabular-nums text-rose-700">{summary.topCompetitorGap.gapPoints} 个百分点</span>
		</>
	) : summary.isLeadingCompetitors ? (
		<span className="font-medium text-emerald-700">在已监测竞品对比中曝光率保持领先</span>
	) : null;

	const roleClause =
		summary.lowExposureRoleCount > 0 ? (
			<>
				有 <span className="font-semibold tabular-nums text-amber-800">{summary.lowExposureRoleCount} 类</span>
				采购角色几乎未被提到（{formatRolePreview(summary.lowExposureRoles)}）
			</>
		) : hasRoles && !competitorClause ? (
			<span>已标注的采购角色均已有稳定曝光</span>
		) : null;

	if (!competitorClause && !roleClause) {
		return (
			<p className="text-sm leading-relaxed text-slate-600">
				可在“监测问题与竞品”中补充竞品与采购角色标注，进一步定位曝光薄弱环节。
			</p>
		);
	}

	return (
		<p className="text-sm leading-relaxed text-slate-600">
			{competitorClause}
			{competitorClause && roleClause && "；"}
			{roleClause}。
		</p>
	);
}

export function DashboardSummaryBanner({ data }: { data: DashboardData }) {
	const organization = useGeoOrganization();
	const summary = buildDashboardSummary(data);

	if (summary.platformCount === 0 || summary.averageMentionRate === null) return null;

	return (
		<section
			aria-label="本期核心结论"
			className="flex flex-col gap-3 rounded-xl border border-slate-200 border-l-4 border-l-[#0183E4] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center lg:justify-between lg:gap-6"
		>
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				<div className="flex items-center gap-1.5 text-xs font-semibold text-[#03538E]">
					<IconSparkles className="size-3.5 text-[#0183E4]" />
					<span>本期摘要</span>
				</div>
				<ExposureHeadline summary={summary} />
				<GapAndRolesLine summary={summary} hasRoles={data.roles.length > 0} />
			</div>
			<div className="flex shrink-0 flex-wrap items-center gap-2">
				<Link
					to="/app/org/$org/geo/console"
					params={{ org: organization.slug }}
					search={{ status: "missed" }}
					className={cn(
						buttonVariants({ variant: "outline", size: "sm" }),
						"border-slate-200 text-slate-700 hover:border-[#0183E4]/40 hover:bg-[#EBF5FF]/60 hover:text-[#03538E]",
					)}
				>
					查看未提及对话
				</Link>
				<Link
					to="/app/org/$org/geo/recommendations"
					params={{ org: organization.slug }}
					className={cn(buttonVariants({ size: "sm" }), "bg-[#0183E4] text-white hover:bg-[#0170C4]")}
				>
					查看提升建议
					<IconArrowRight className="size-3.5" />
				</Link>
			</div>
		</section>
	);
}
