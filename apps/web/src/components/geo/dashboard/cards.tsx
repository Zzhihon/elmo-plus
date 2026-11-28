import {
	IconAlertTriangle,
	IconArrowRight,
	IconArrowUpRight,
	IconChevronRight,
	IconHelpCircle,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
	GEO_PLATFORM_LABELS,
	type GeoFindingSeverity,
	type GeoPlatform,
	type GeoPriority,
	type GeoSurfaceMode,
} from "@workspace/geo-domain";
import type { MetricValue } from "@workspace/geo-reports";
import { buttonVariants } from "@workspace/ui/components/button";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { getSiteCompletenessFn, listTopImprovementsFn } from "@/server/geo/dashboard";
import type { DashboardData, DashboardPlatform } from "@/server/geo/dashboard-core";
import { CUSTOMER_MODE_LABELS, LOW_ROLE_EXPOSURE_THRESHOLD } from "@/server/geo/dashboard-metrics";
import {
	CUSTOMER_MODE_BADGE_STYLES,
	CUSTOMER_MODE_TOOLTIPS,
	dashboardKeys,
	errorText,
	percent,
	platformModeLabel,
	shareLabel,
} from "./format";

function Muted({ children, className }: { children: ReactNode; className?: string }) {
	return <p className={cn("text-xs text-slate-500", className)}>{children}</p>;
}

function NoAnswers() {
	return (
		<GeoEmptyState
			title="最近四周还没有可用的 AI 回答"
			description="监测问题已经设好，但这段时间里还没有成功拿到 AI 的回答。完成一轮提问后，这里会显示结果。"
		/>
	);
}

function SurfaceModePill({ mode, interactive = true }: { mode: GeoSurfaceMode; interactive?: boolean }) {
	const badge = (
		<span
			className={cn(
				"inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none",
				CUSTOMER_MODE_BADGE_STYLES[mode],
			)}
		>
			{CUSTOMER_MODE_LABELS[mode]}
		</span>
	);
	if (!interactive) return badge;
	return (
		<Tooltip>
			<TooltipTrigger render={<span className="inline-flex cursor-help" />}>{badge}</TooltipTrigger>
			<TooltipContent side="top" sideOffset={6} className="max-w-64">
				{CUSTOMER_MODE_TOOLTIPS[mode]}
			</TooltipContent>
		</Tooltip>
	);
}

function ChangeBadge({ change }: { change: number | null }) {
	if (change === null) {
		return <span className="text-xs text-slate-400">上一周期无对比数据</span>;
	}
	if (change === 0) {
		return (
			<span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
				持平
			</span>
		);
	}
	const up = change > 0;
	return (
		<span
			className={cn(
				"inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
				up ? "border-emerald-200/80 bg-emerald-50 text-emerald-700" : "border-rose-200/80 bg-rose-50 text-rose-700",
			)}
		>
			{up ? "↑" : "↓"} {Math.abs(change)} 个百分点
		</span>
	);
}

function SmallFigure({
	label,
	tooltip,
	value,
	hint,
	hintTone = "muted",
}: {
	label: string;
	tooltip: string;
	value: string;
	hint?: string;
	hintTone?: "muted" | "warning";
}) {
	return (
		<div className="flex flex-col gap-0.5">
			<Tooltip>
				<TooltipTrigger
					render={
						<span className="inline-flex w-fit cursor-help items-center gap-1 text-xs text-slate-500 transition-colors hover:text-slate-800" />
					}
				>
					<span>{label}</span>
					<IconHelpCircle className="size-3 text-slate-400" />
				</TooltipTrigger>
				<TooltipContent side="top" sideOffset={6} className="max-w-56">
					{tooltip}
				</TooltipContent>
			</Tooltip>
			<span className="text-base font-semibold tabular-nums text-slate-900">{value}</span>
			{hint && (
				<span className={cn("text-[11px]", hintTone === "warning" ? "font-medium text-amber-700" : "text-slate-400")}>
					{hint}
				</span>
			)}
		</div>
	);
}

function positionHint(platform: DashboardPlatform): { text: string; tone: "muted" | "warning" } | null {
	const { position, mentionRate } = platform;
	if (position.average === null) {
		return mentionRate.status === "OK" && mentionRate.numerator > 0 ? { text: "无可比排序", tone: "muted" } : null;
	}
	if (position.lowSample) {
		return { text: `仅 ${position.answers} 条，仅供参考`, tone: "warning" };
	}
	return { text: `基于 ${position.answers} 条回答`, tone: "muted" };
}

function PlatformTile({ platform }: { platform: DashboardPlatform }) {
	const organization = useGeoOrganization();
	const mention = platform.mentionRate;
	const posHint = positionHint(platform);
	return (
		<Link
			to="/app/org/$org/geo/console"
			params={{ org: organization.slug }}
			search={{ platform: platform.platform }}
			className="group flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-[#0183E4]/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0183E4]/30"
		>
			<div className="flex flex-col gap-3">
				<div className="flex items-start justify-between gap-2">
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-sm font-semibold text-slate-900 group-hover:text-[#03538E]">
							{GEO_PLATFORM_LABELS[platform.platform]}
						</span>
						<SurfaceModePill mode={platform.surfaceMode} />
					</div>
					<IconArrowUpRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#0183E4]" />
				</div>
				<div className="flex flex-col gap-1.5">
					<div className="flex flex-wrap items-baseline gap-2.5">
						<span className="text-4xl font-semibold tracking-tight tabular-nums text-slate-900">
							{percent(mention)}
						</span>
						<ChangeBadge change={platform.mentionChange} />
					</div>
					{mention.status === "OK" && mention.lowSample && (
						<span className="inline-flex w-fit items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
							<IconAlertTriangle className="size-3 shrink-0" />
							样本较少（<span className="tabular-nums">{mention.denominator}</span> 条），仅供参考
						</span>
					)}
				</div>
			</div>
			<div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
				<SmallFigure
					label="推荐率"
					tooltip="AI 成功回答的问题里，经确认明确推荐我们的比例（待复核的推荐暂不计入）"
					value={percent(platform.recommendationRate)}
					hint={
						platform.recommendationsAwaitingReview > 0
							? `${platform.recommendationsAwaitingReview} 条待复核`
							: undefined
					}
				/>
				<SmallFigure
					label="平均位次"
					tooltip="回答给出排序榜单或将我们与其他品牌同场列举时，我们在所有被提及品牌中的平均顺位（含未录入竞品）；孤立提及或无可比排序时不计入"
					value={platform.position.average === null ? "—" : `第 ${platform.position.average} 位`}
					hint={posHint?.text}
					hintTone={posHint?.tone}
				/>
				<SmallFigure
					label="官网被引用"
					tooltip="AI 回答里引用了我们官网页面的比例"
					value={platform.ownCitation.provided ? percent(platform.ownCitation.value) : "—"}
					hint={platform.ownCitation.provided ? undefined : "未给出来源"}
				/>
			</div>
		</Link>
	);
}

export function ExposureCard({ data }: { data: DashboardData }) {
	if (data.platforms.length === 0) return <NoAnswers />;
	const gridCols =
		data.platforms.length === 1
			? "grid-cols-1 max-w-md"
			: data.platforms.length === 2
				? "sm:grid-cols-2"
				: data.platforms.length === 3
					? "sm:grid-cols-2 xl:grid-cols-3"
					: "sm:grid-cols-2 xl:grid-cols-4";
	return (
		<div className={cn("grid gap-4", gridCols)}>
			{data.platforms.map((platform) => (
				<PlatformTile key={platform.platform} platform={platform} />
			))}
		</div>
	);
}

function PlatformTabs({
	platforms,
	value,
	onChange,
}: {
	platforms: DashboardPlatform[];
	value: GeoPlatform;
	onChange: (platform: GeoPlatform) => void;
}) {
	if (platforms.length < 2) return null;
	return (
		<Tabs value={value} onValueChange={(next) => onChange(next as GeoPlatform)}>
			<TabsList>
				{platforms.map((platform) => (
					<TabsTrigger key={platform.platform} value={platform.platform}>
						{GEO_PLATFORM_LABELS[platform.platform]}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	);
}

function RankBadge({ rank, isOwn }: { rank: number; isOwn: boolean }) {
	if (rank === 1) {
		return (
			<span
				className={cn(
					"inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
					isOwn ? "bg-[#0183E4] text-white" : "bg-slate-900 text-white",
				)}
			>
				1
			</span>
		);
	}
	if (rank === 2) {
		return (
			<span
				className={cn(
					"inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
					isOwn ? "bg-[#0183E4] text-white" : "bg-slate-200 text-slate-800",
				)}
			>
				2
			</span>
		);
	}
	if (rank === 3) {
		return (
			<span
				className={cn(
					"inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums",
					isOwn ? "bg-[#0183E4] text-white" : "bg-slate-100 text-slate-700",
				)}
			>
				3
			</span>
		);
	}
	return <span className="pl-1 text-xs tabular-nums text-slate-400">{rank}</span>;
}

export function CompetitorsCard({ data }: { data: DashboardData }) {
	const [selected, setSelected] = useState<GeoPlatform | null>(null);
	const platform = data.platforms.find((entry) => entry.platform === selected) ?? data.platforms[0];
	if (!platform) return <NoAnswers />;
	if (platform.competitors.length < 2) {
		return (
			<GeoEmptyState
				title="还没有设置竞品"
				description="在“监测问题与竞品”里添加要对比的竞品后，这里会显示我们和它们的排名。"
			/>
		);
	}
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<PlatformTabs platforms={data.platforms} value={platform.platform} onChange={setSelected} />
				<SurfaceModePill mode={platform.surfaceMode} />
			</div>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="w-12">排名</TableHead>
						<TableHead>品牌</TableHead>
						<TableHead className="text-right">曝光率</TableHead>
						<TableHead className="text-right">推荐率</TableHead>
						<TableHead className="w-36">声量占比</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{platform.competitors.map((row, index) => (
						<TableRow key={row.entityId ?? "own"} className={cn(row.isOwn && "bg-[#EBF5FF]/80 hover:bg-[#EBF5FF]")}>
							<TableCell>
								<RankBadge rank={index + 1} isOwn={row.isOwn} />
							</TableCell>
							<TableCell className={cn(row.isOwn ? "font-semibold text-[#03538E]" : "text-slate-800")}>
								<span>{row.name}</span>
								{row.isOwn && (
									<span className="ml-2 inline-flex items-center rounded bg-[#0183E4] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white">
										我方
									</span>
								)}
							</TableCell>
							<TableCell className={cn("text-right tabular-nums", row.isOwn && "font-semibold text-[#03538E]")}>
								{percent(row.mentionRate)}
							</TableCell>
							<TableCell className={cn("text-right tabular-nums", row.isOwn && "font-medium text-[#03538E]")}>
								{percent(row.recommendationRate)}
							</TableCell>
							<TableCell>
								<div className="flex items-center gap-2">
									<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
										<div
											className={cn("h-1.5 rounded-full", row.isOwn ? "bg-[#0183E4]" : "bg-slate-300")}
											style={{ width: `${Math.round((row.share ?? 0) * 100)}%` }}
										/>
									</div>
									<span
										className={cn(
											"w-9 text-right text-xs tabular-nums",
											row.isOwn ? "font-semibold text-[#03538E]" : "text-slate-600",
										)}
									>
										{shareLabel(row.share)}
									</span>
								</div>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<Muted>
				声量占比：所有被提到的品牌里，每个品牌被提到的次数占总次数的比例。“—”表示该竞品是后来才加入的，暂无可比回答。
			</Muted>
		</div>
	);
}

const LINE_COLORS: Record<GeoPlatform, string> = {
	doubao: "#0183E4",
	deepseek: "#6366f1",
	yuanbao: "#059669",
	qwen: "#d97706",
	chatgpt: "#0f766e",
	gemini: "#db2777",
};

export function TrendCard({ data }: { data: DashboardData }) {
	const [hidden, setHidden] = useState<ReadonlySet<GeoPlatform>>(() => new Set());
	const withPoints = data.platforms.filter((platform) => platform.trend.length > 0);
	if (withPoints.length === 0) return <NoAnswers />;

	const togglePlatform = (platform: GeoPlatform) => {
		setHidden((current) => {
			const next = new Set(current);
			if (next.has(platform)) {
				next.delete(platform);
				return next;
			}
			const visibleCount = withPoints.filter((entry) => !current.has(entry.platform)).length;
			if (visibleCount <= 1) return current;
			next.add(platform);
			return next;
		});
	};

	const weeks = [...new Set(withPoints.flatMap((platform) => platform.trend.map((point) => point.week)))].sort();
	const rows = weeks.map((week) => {
		const row: Record<string, string | number | null> = { week: week.slice(5) };
		for (const platform of withPoints) {
			const point = platform.trend.find((entry) => entry.week === week);
			row[platform.platform] =
				point && point.mentionRate.status === "OK" ? Math.round(point.mentionRate.rate * 1000) / 10 : null;
		}
		return row;
	});
	const config: ChartConfig = Object.fromEntries(
		withPoints.map((platform) => [
			platform.platform,
			{ label: platformModeLabel(platform.platform, platform.surfaceMode), color: LINE_COLORS[platform.platform] },
		]),
	);
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-1.5">
				{withPoints.map((platform) => {
					const active = !hidden.has(platform.platform);
					const color = LINE_COLORS[platform.platform];
					return (
						<button
							key={platform.platform}
							type="button"
							aria-pressed={active}
							onClick={() => togglePlatform(platform.platform)}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all",
								active
									? "border-slate-200 bg-white font-medium text-slate-800 shadow-[0_1px_1px_rgba(15,23,42,0.03)] hover:border-slate-300"
									: "border-transparent bg-slate-100 text-slate-400 line-through hover:bg-slate-200/70",
							)}
						>
							<span
								className="size-2 shrink-0 rounded-full transition-opacity"
								style={{ backgroundColor: color, opacity: active ? 1 : 0.35 }}
							/>
							<span>{GEO_PLATFORM_LABELS[platform.platform]}</span>
						</button>
					);
				})}
			</div>
			<ChartContainer config={config} className="aspect-auto h-[230px] w-full">
				<LineChart data={rows} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" />
					<XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11 }} />
					<YAxis
						domain={[0, 100]}
						ticks={[0, 25, 50, 75, 100]}
						tickLine={false}
						axisLine={false}
						tick={{ fontSize: 11 }}
						tickFormatter={(value) => `${value}%`}
					/>
					<ChartTooltip
						content={
							<ChartTooltipContent
								labelFormatter={(label) => `周起始 ${label}`}
								formatter={(value, name) => `${config[name as string]?.label ?? name}：${value}%`}
							/>
						}
					/>
					{withPoints.map((platform) => (
						<Line
							key={platform.platform}
							dataKey={platform.platform}
							type="monotone"
							hide={hidden.has(platform.platform)}
							stroke={`var(--color-${platform.platform})`}
							strokeWidth={2}
							dot={{ r: 3 }}
							activeDot={{ r: 5 }}
							connectNulls={false}
							isAnimationActive={false}
						/>
					))}
				</LineChart>
			</ChartContainer>
			<Muted>按周统计曝光率，点击上方平台标签可显示或隐藏折线；某周没有成功回答时该点留空。</Muted>
		</div>
	);
}

function roleRatePillClass(value: MetricValue): string {
	if (value.status !== "OK") return "text-slate-400";
	if (value.rate < LOW_ROLE_EXPOSURE_THRESHOLD) {
		return "inline-flex min-w-12 justify-center rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800";
	}
	if (value.rate >= 0.5) {
		return "inline-flex min-w-12 justify-center rounded-md bg-[#EBF5FF] px-2 py-0.5 font-semibold text-[#03538E]";
	}
	return "inline-flex min-w-12 justify-center px-2 py-0.5 text-slate-700";
}

export function RolesCard({ data }: { data: DashboardData }) {
	const organization = useGeoOrganization();
	const navigate = useNavigate();

	if (data.platforms.length === 0) return <NoAnswers />;
	if (data.roles.length === 0) {
		return (
			<GeoEmptyState
				title="监测问题还没有标注采购角色"
				description="给每个问题标上是谁在问（如设计院电气工程师、采购负责人）后，这里会显示各角色能否看到我们。"
			/>
		);
	}
	const unseen = data.roles.filter((row) =>
		row.byPlatform.every(
			(cell) => cell.mentionRate.status !== "OK" || cell.mentionRate.rate < LOW_ROLE_EXPOSURE_THRESHOLD,
		),
	);
	return (
		<div className="flex flex-col gap-3">
			{unseen.length > 0 && (
				<div className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
					<IconAlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
					<span>{unseen.map((row) => row.role.title).join("、")}提问时，AI 很少提到我们。</span>
				</div>
			)}
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>采购角色</TableHead>
						{data.platforms.map((platform) => (
							<TableHead key={platform.platform} className="text-right">
								{GEO_PLATFORM_LABELS[platform.platform]}
							</TableHead>
						))}
						<TableHead className="w-8" />
					</TableRow>
				</TableHeader>
				<TableBody>
					{data.roles.map((row) => (
						<TableRow
							key={row.role.key}
							className="group cursor-pointer transition-colors hover:bg-slate-50/90"
							onClick={(event) => {
								if ((event.target as HTMLElement).closest("a")) return;
								void navigate({
									to: "/app/org/$org/geo/console",
									params: { org: organization.slug },
									search: { role: row.role.title },
								});
							}}
						>
							<TableCell>
								<Link
									to="/app/org/$org/geo/console"
									params={{ org: organization.slug }}
									search={{ role: row.role.title }}
									className="font-medium text-slate-900 transition-colors group-hover:text-[#03538E]"
								>
									{row.role.title}
								</Link>
							</TableCell>
							{row.byPlatform.map((cell) => (
								<TableCell key={cell.platform} className="text-right tabular-nums">
									<span className={roleRatePillClass(cell.mentionRate)}>{percent(cell.mentionRate)}</span>
								</TableCell>
							))}
							<TableCell className="text-right">
								<IconChevronRight className="ml-auto size-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0183E4]" />
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<Muted>点击任意角色行可直达该角色的 AI 对话记录；“—”表示这段时间没有该角色问题的有效回答。</Muted>
		</div>
	);
}

export function ConversationCard({ data }: { data: DashboardData }) {
	const organization = useGeoOrganization();
	const conversation = data.conversation;
	if (!conversation) return <NoAnswers />;
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-xs font-medium text-slate-800">{GEO_PLATFORM_LABELS[conversation.platform]}</span>
					<SurfaceModePill mode={conversation.surfaceMode} />
					<span className="text-xs tabular-nums text-slate-400">
						{new Date(conversation.sampledAt).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}
					</span>
				</div>
				<span
					className={cn(
						"inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
						conversation.brandMentioned
							? "border-emerald-200/80 bg-emerald-50 text-emerald-700"
							: "border-amber-200/80 bg-amber-50 text-amber-800",
					)}
				>
					<span
						className={cn("size-1.5 rounded-full", conversation.brandMentioned ? "bg-emerald-500" : "bg-amber-500")}
					/>
					{conversation.brandMentioned ? "已提到我方" : "未提到我方"}
				</span>
			</div>
			<p className="text-sm font-medium text-slate-900">问：{conversation.question}</p>
			<p className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-700">
				{conversation.snippet.cutBefore && "…"}
				{conversation.snippet.parts.map((part) =>
					part.mark ? (
						<mark
							key={part.start}
							className={cn(
								"rounded px-1 py-0.5",
								part.mark === "own" ? "bg-[#DBEAFE] font-semibold text-[#03538E]" : "bg-amber-100 text-amber-900",
							)}
						>
							{part.text}
						</mark>
					) : (
						<span key={part.start}>{part.text}</span>
					),
				)}
				{conversation.snippet.cutAfter && "…"}
			</p>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Muted>
					{conversation.brandMentioned ? "这段回答提到了我们" : "这段回答没有提到我们"}
					{conversation.competitorNames.length > 0 && `，提到了 ${conversation.competitorNames.join("、")}`}
				</Muted>
				<Link
					to="/app/org/$org/geo/console"
					params={{ org: organization.slug }}
					search={{ observationId: conversation.observationId }}
					className={cn(
						buttonVariants({ variant: "outline", size: "sm" }),
						"border-slate-200 text-slate-700 hover:border-[#0183E4]/40 hover:bg-[#EBF5FF]/60 hover:text-[#03538E]",
					)}
				>
					查看完整对话
					<IconArrowRight className="size-3.5" />
				</Link>
			</div>
		</div>
	);
}

const PRIORITY_BADGES: Record<GeoPriority, { label: string; className: string }> = {
	P0: { label: "最优先", className: "border-rose-200 bg-rose-50 text-rose-700" },
	P1: { label: "优先", className: "border-amber-200 bg-amber-50 text-amber-800" },
	P2: { label: "建议", className: "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]" },
	P3: { label: "可选", className: "border-slate-200 bg-slate-100 text-slate-600" },
};

export function ImprovementsCard() {
	const organization = useGeoOrganization();
	const query = useQuery({
		queryKey: dashboardKeys.improvements(organization.id),
		queryFn: () => listTopImprovementsFn({ data: { organizationId: organization.id } }),
	});
	if (query.error) return <p className="text-sm text-destructive">{errorText(query.error)}</p>;
	if (!query.data) return <Skeleton className="h-32 w-full" />;
	return (
		<div className="flex flex-col gap-3">
			{query.data.length === 0 ? (
				<GeoEmptyState
					title="暂时没有待处理的提升建议"
					description="系统分析完最新的 AI 回答后，会在这里列出最值得先做的三件事。"
				/>
			) : (
				<ol className="flex flex-col gap-2">
					{query.data.map((item, index) => {
						const priority = PRIORITY_BADGES[item.priority];
						return (
							<li key={item.id}>
								<Link
									to="/app/org/$org/geo/recommendations"
									params={{ org: organization.slug }}
									search={{ tab: item.kind, highlight: item.id }}
									className="group flex items-start gap-3 rounded-lg border border-slate-200/80 bg-white p-3 transition-all hover:border-[#0183E4]/40 hover:bg-[#EBF5FF]/40"
								>
									<span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EBF5FF] text-xs font-semibold tabular-nums text-[#03538E]">
										{index + 1}
									</span>
									<div className="flex min-w-0 flex-1 flex-col gap-1">
										<div className="flex flex-wrap items-center gap-1.5">
											<span
												className={cn(
													"inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none",
													priority.className,
												)}
											>
												{priority.label}
											</span>
											<span className="truncate text-sm font-medium text-slate-900 group-hover:text-[#03538E]">
												{item.title}
											</span>
										</div>
										<span className="line-clamp-2 text-xs text-slate-500">{item.summary}</span>
									</div>
									<IconChevronRight className="mt-1 size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0183E4]" />
								</Link>
							</li>
						);
					})}
				</ol>
			)}
			<Link
				to="/app/org/$org/geo/recommendations"
				params={{ org: organization.slug }}
				className={cn(
					buttonVariants({ variant: "outline", size: "sm" }),
					"self-start border-slate-200 text-slate-700 hover:border-[#0183E4]/40 hover:bg-[#EBF5FF]/60 hover:text-[#03538E]",
				)}
			>
				查看全部建议
				<IconArrowRight className="size-3.5" />
			</Link>
		</div>
	);
}

const SEVERITY_TILES: [GeoFindingSeverity, string, string, string][] = [
	["HIGH", "严重问题", "border-rose-200/80 bg-rose-50/40", "text-rose-700"],
	["MEDIUM", "一般问题", "border-amber-200/80 bg-amber-50/40", "text-amber-800"],
	["LOW", "小问题", "border-slate-200 bg-slate-50/60", "text-slate-800"],
];

export function SiteCard() {
	const organization = useGeoOrganization();
	const query = useQuery({
		queryKey: dashboardKeys.site(organization.id),
		queryFn: () => getSiteCompletenessFn({ data: { organizationId: organization.id } }),
	});
	if (query.error) return <p className="text-sm text-destructive">{errorText(query.error)}</p>;
	if (!query.data) return <Skeleton className="h-32 w-full" />;
	const { openFindings, contentGaps } = query.data;
	const findingTotal = Object.values(openFindings).reduce((sum, value) => sum + value, 0);
	if (findingTotal === 0 && contentGaps.total === 0) {
		return (
			<GeoEmptyState
				title="官网暂时没有待处理的问题"
				description="如果还没有检查过官网，添加官网地址并完成一次检查后，这里会列出缺失的内容和需要修复的问题。"
			/>
		);
	}
	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-3 gap-2.5">
				{SEVERITY_TILES.map(([severity, label, surface, tone]) => (
					<div key={severity} className={cn("flex flex-col gap-0.5 rounded-lg border p-3", surface)}>
						<span className="text-xs text-slate-500">{label}</span>
						<span className={cn("text-2xl font-semibold tabular-nums", tone)}>{openFindings[severity]}</span>
					</div>
				))}
			</div>
			<div className="flex flex-col gap-1.5">
				<div className="flex items-center justify-between gap-2">
					<span className="text-sm font-medium text-slate-900">
						官网缺少的内容（<span className="tabular-nums">{contentGaps.total}</span>）
					</span>
					<Link
						to="/app/org/$org/geo/recommendations"
						params={{ org: organization.slug }}
						search={{ tab: "SITE_FIX" }}
						className="inline-flex items-center gap-1 text-xs font-medium text-[#0183E4] hover:text-[#0170C4] hover:underline"
					>
						查看官网修复建议
						<IconArrowRight className="size-3.5" />
					</Link>
				</div>
				{contentGaps.items.length === 0 ? (
					<Muted>暂未发现明显缺少的内容。</Muted>
				) : (
					<ul className="flex flex-col gap-1">
						{contentGaps.items.map((item) => (
							<li key={item.id}>
								<Link
									to="/app/org/$org/geo/recommendations"
									params={{ org: organization.slug }}
									search={{ tab: "CONTENT_GAP", highlight: item.id }}
									className="group flex items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm text-slate-700 transition-colors hover:border-[#B9DDFB] hover:bg-[#EBF5FF]/60 hover:text-[#03538E]"
								>
									<span className="flex min-w-0 items-center gap-2">
										<span className="size-1.5 shrink-0 rounded-full bg-[#0183E4]/70" />
										<span className="truncate">{item.title}</span>
									</span>
									<IconChevronRight className="size-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0183E4]" />
								</Link>
							</li>
						))}
					</ul>
				)}
			</div>
			<Muted>
				问题来自对官网页面的自动检查；缺少的内容来自 AI 回答里竞品被引用、而我们官网没有的资料（如产品手册、交付案例）。
			</Muted>
		</div>
	);
}

export function SamplesCard({ data }: { data: DashboardData }) {
	return (
		<div className="flex flex-col gap-2 text-sm">
			<p>
				统计时间：
				<span className="tabular-nums">
					{data.period.from} 至 {data.period.to}
				</span>
				<span className="text-slate-500 tabular-nums">
					（对比上一周期 {data.previousPeriod.from} 至 {data.previousPeriod.to}）
				</span>
			</p>
			<p>
				监测问题：
				{data.promptSet ? `${data.promptSet.name}（第 ${data.promptSet.version} 版）` : "尚未确定"}
			</p>
			{data.platforms.length > 0 && (
				<ul className="flex flex-col gap-1">
					{data.platforms.map((platform) => (
						<li key={platform.platform} className="text-slate-600 tabular-nums">
							{platformModeLabel(platform.platform, platform.surfaceMode)}：{platform.evaluated} 条有效回答
							{platform.notCounted > 0 && `，${platform.notCounted} 次未成功获取（不计入）`}
						</li>
					))}
				</ul>
			)}
			<Muted>
				真实产品端：官方网页/App 内真实提问；浏览器实测：登录真实 AI
				网页端自动提问并留存截图；人工记录：人工提问并上传截图；模型接口（API）：通过模型接口提问，结果可能与产品端不同。
			</Muted>
		</div>
	);
}
