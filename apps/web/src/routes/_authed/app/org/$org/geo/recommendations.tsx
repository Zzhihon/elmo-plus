import { IconRefresh } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { GeoCitedContentType, GeoPriority, GeoRecommendationKind } from "@workspace/geo-domain";
import {
	GEO_CITED_CONTENT_TYPE_LABELS,
	GEO_ON_SITE_CONTENT_TYPES,
} from "@workspace/geo-reports/recommendations/labels";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { CompetitorComparison } from "@/components/geo/recommendations/competitor-comparison";
import { RECOMMENDATION_TAB_LABELS, recommendationKeys } from "@/components/geo/recommendations/labels";
import { RecommendationCard } from "@/components/geo/recommendations/recommendation-card";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { GeoPageFrame } from "@/components/geo/shell/page-frame";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import { errorMessage, formatDateTime } from "@/components/geo/site-pages/site-labels";
import { pageHead } from "@/lib/route-head";
import {
	getCompetitorComparisonFn,
	listRecommendationsFn,
	regenerateRecommendationsFn,
} from "@/server/geo/recommendations";
import type { RecommendationItem } from "@/server/geo/recommendations-core";

const recommendationsSearchSchema = z.object({
	tab: z
		.enum(["ALL", "CONTENT_GAP", "THIRD_PARTY_CHANNEL", "SITE_FIX", "FACT_CORRECTION", "COMPARISON"])
		.optional()
		.catch(undefined),
	highlight: z.guid().optional().catch(undefined),
});

type RecommendationTab = NonNullable<z.infer<typeof recommendationsSearchSchema>["tab"]>;
type PriorityFilter = "ALL" | "P0" | "P1";

export const Route = createFileRoute("/_authed/app/org/$org/geo/recommendations")({
	staticData: { crumb: "提升建议" },
	validateSearch: recommendationsSearchSchema,
	head: pageHead({ description: "想被 AI 更多提到，官网和站外该补什么。" }),
	component: GeoRecommendationsPage,
});

const SECTION_HINTS: Record<GeoRecommendationKind, string> = {
	CONTENT_GAP: "AI 推荐竞品时引用了这些内容，我们的官网缺少或写得不够具体。",
	THIRD_PARTY_CHANNEL: "AI 经常引用这些平台上的内容来介绍竞品，而这些平台上还看不到我们。",
	SITE_FIX: "这些问题会让 AI 和搜索引擎读不到或读错官网内容。",
	FACT_CORRECTION: "AI 回答里关于我们的错误说法，需要在官网和常被引用的平台上更正。",
};

const KIND_TABS: readonly GeoRecommendationKind[] = [
	"CONTENT_GAP",
	"THIRD_PARTY_CHANNEL",
	"SITE_FIX",
	"FACT_CORRECTION",
];

const FOLDED_SHOWN = 5;

function KpiCard({
	label,
	value,
	hint,
	tone = "default",
	extra,
}: {
	label: string;
	value: string | number;
	hint?: string;
	tone?: "default" | "danger" | "brand";
	extra?: React.ReactNode;
}) {
	return (
		<div
			className={cn(
				"flex flex-col justify-between gap-2 rounded-lg border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
				tone === "danger"
					? "border-rose-200 bg-rose-50/40"
					: tone === "brand"
						? "border-[#B9DDFB] bg-[#EBF5FF]/40"
						: "border-slate-200",
			)}
		>
			<p className="text-xs font-medium text-slate-500">{label}</p>
			<div className="flex items-baseline justify-between gap-2">
				<span
					className={cn(
						"tabular-nums font-semibold tracking-tight",
						typeof value === "number" ? "text-2xl" : "text-sm",
						tone === "danger" ? "text-rose-700" : tone === "brand" ? "text-[#03538E]" : "text-slate-900",
					)}
				>
					{value}
				</span>
				{hint && <span className="text-xs text-slate-500 tabular-nums">{hint}</span>}
			</div>
			{extra}
		</div>
	);
}

function ItemList({
	items,
	organizationId,
	orgSlug,
	highlightId,
	folded = false,
	showCategory = false,
}: {
	items: RecommendationItem[];
	organizationId: string;
	orgSlug: string;
	highlightId?: string;
	folded?: boolean;
	showCategory?: boolean;
}) {
	const highlightPastFold =
		folded && highlightId ? items.findIndex((item) => item.id === highlightId) >= FOLDED_SHOWN : false;
	const [expanded, setExpanded] = useState(highlightPastFold);

	useEffect(() => {
		if (highlightPastFold) setExpanded(true);
	}, [highlightPastFold]);

	const shown = folded && !expanded ? items.slice(0, FOLDED_SHOWN) : items;
	return (
		<div className="flex flex-col gap-3">
			{shown.map((item) => (
				<RecommendationCard
					key={item.id}
					item={item}
					organizationId={organizationId}
					orgSlug={orgSlug}
					highlighted={item.id === highlightId}
					showCategory={showCategory}
				/>
			))}
			{folded && items.length > FOLDED_SHOWN && (
				<Button variant="ghost" size="sm" className="self-start text-[#03538E]" onClick={() => setExpanded(!expanded)}>
					{expanded ? "收起" : `展开其余 ${items.length - FOLDED_SHOWN} 项`}
				</Button>
			)}
		</div>
	);
}

function PriorityFilterBar({
	value,
	onChange,
	items,
}: {
	value: PriorityFilter;
	onChange: (next: PriorityFilter) => void;
	items: RecommendationItem[];
}) {
	const p0Count = items.filter((item) => item.priority === "P0").length;
	const p1Count = items.filter((item) => item.priority === "P1").length;
	const options: { key: PriorityFilter; label: string; count: number; activeClass: string }[] = [
		{
			key: "ALL",
			label: "全部",
			count: items.length,
			activeClass: "border-[#0183E4] bg-[#0183E4] text-white",
		},
		{
			key: "P0",
			label: "P0 最优先",
			count: p0Count,
			activeClass: "border-rose-600 bg-rose-600 text-white",
		},
		{
			key: "P1",
			label: "P1 优先",
			count: p1Count,
			activeClass: "border-amber-600 bg-amber-600 text-white",
		},
	];
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<span className="mr-1 text-xs text-slate-500">优先级：</span>
			{options.map((opt) => {
				const active = value === opt.key;
				return (
					<button
						key={opt.key}
						type="button"
						onClick={() => onChange(opt.key)}
						className={cn(
							"inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors tabular-nums",
							active
								? opt.activeClass
								: "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
						)}
					>
						<span>{opt.label}</span>
						<span className={cn("text-[11px]", active ? "text-white/85" : "text-slate-400")}>{opt.count}</span>
					</button>
				);
			})}
		</div>
	);
}

function ContentGapList({
	items,
	organizationId,
	orgSlug,
	highlightId,
}: {
	items: RecommendationItem[];
	organizationId: string;
	orgSlug: string;
	highlightId?: string;
}) {
	const groups = GEO_ON_SITE_CONTENT_TYPES.map((type) => ({
		type,
		label: GEO_CITED_CONTENT_TYPE_LABELS[type as GeoCitedContentType],
		items: items.filter((item) => item.contentType === type),
	})).filter((group) => group.items.length > 0);
	const groupedIds = new Set(groups.flatMap((group) => group.items.map((item) => item.id)));
	const ungrouped = items.filter((item) => !groupedIds.has(item.id));

	return (
		<div className="flex flex-col gap-5">
			{groups.map((group) => (
				<div key={group.type} className="flex flex-col gap-2.5">
					<div className="flex items-center gap-2">
						<p className="text-sm font-semibold text-slate-800">{group.label}</p>
						<span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 tabular-nums">
							{group.items.length}
						</span>
					</div>
					<ItemList items={group.items} organizationId={organizationId} orgSlug={orgSlug} highlightId={highlightId} />
				</div>
			))}
			{ungrouped.length > 0 && (
				<ItemList items={ungrouped} organizationId={organizationId} orgSlug={orgSlug} highlightId={highlightId} />
			)}
		</div>
	);
}

function RegenerateButton({ organizationId }: { organizationId: string }) {
	const viewer = useGeoViewer();
	const queryClient = useQueryClient();
	const [queued, setQueued] = useState(false);
	const regenerate = useMutation({
		mutationFn: () => regenerateRecommendationsFn({ data: { organizationId } }),
		onSuccess: () => {
			setQueued(true);
			setTimeout(() => queryClient.invalidateQueries({ queryKey: recommendationKeys.all(organizationId) }), 15_000);
		},
	});
	if (!viewer.can("recommendation.generate")) return null;
	return (
		<div className="flex flex-col items-end gap-1">
			<Button size="sm" variant="outline" onClick={() => regenerate.mutate()} disabled={regenerate.isPending}>
				<IconRefresh />
				重新生成
			</Button>
			{queued && <span className="text-xs text-muted-foreground">已提交，稍后刷新即可看到结果</span>}
			{regenerate.error && <span className="text-xs text-destructive">{errorMessage(regenerate.error)}</span>}
		</div>
	);
}

function ComparisonPanel({ organizationId, enabled }: { organizationId: string; enabled: boolean }) {
	const comparison = useQuery({
		queryKey: recommendationKeys.comparison(organizationId),
		queryFn: () => getCompetitorComparisonFn({ data: { organizationId } }),
		enabled,
	});
	return (
		<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
			<CardHeader>
				<CardTitle className="text-base text-slate-900">AI 引用内容类型对比</CardTitle>
				<CardDescription>
					同一组问题下，对比我方与竞品被 AI 提及的比例，以及 AI 推荐各品牌时引用的具体网页类型。
				</CardDescription>
			</CardHeader>
			<CardContent>
				{comparison.isLoading ? (
					<Skeleton className="h-48 w-full" />
				) : comparison.error ? (
					<p className="text-sm text-destructive">{errorMessage(comparison.error)}</p>
				) : comparison.data ? (
					<CompetitorComparison comparison={comparison.data} />
				) : null}
			</CardContent>
		</Card>
	);
}

function matchesPriority(priority: GeoPriority, filter: PriorityFilter): boolean {
	return filter === "ALL" || priority === filter;
}

function RecommendationTabBody({
	tabKey,
	hasAnyItems,
	tabItems,
	filteredTabItems,
	priorityFilter,
	onPriorityChange,
	hasHiddenDecided,
	organizationId,
	orgSlug,
	highlightId,
}: {
	tabKey: "ALL" | GeoRecommendationKind;
	hasAnyItems: boolean;
	tabItems: RecommendationItem[];
	filteredTabItems: RecommendationItem[];
	priorityFilter: PriorityFilter;
	onPriorityChange: (next: PriorityFilter) => void;
	hasHiddenDecided: boolean;
	organizationId: string;
	orgSlug: string;
	highlightId?: string;
}) {
	if (!hasAnyItems) {
		return (
			<GeoEmptyState
				title="还没有建议"
				description="完成一轮采样和评估、并采集官网后，系统会自动生成建议；每天也会自动更新一次。"
			/>
		);
	}
	if (tabItems.length === 0) {
		return (
			<GeoEmptyState
				title="当前分类没有待处理事项"
				description={
					hasHiddenDecided
						? "已处理的事项默认收起，可打开右上角“显示已处理”查看。"
						: "可以切换到其他分类或“竞品引用对比”继续查看。"
				}
			/>
		);
	}
	return (
		<>
			<PriorityFilterBar value={priorityFilter} onChange={onPriorityChange} items={tabItems} />
			{filteredTabItems.length === 0 ? (
				<GeoEmptyState
					title="当前优先级下暂无建议"
					description="切换到“全部”可查看该分类下的所有建议项。"
					action={
						<Button size="sm" variant="outline" onClick={() => onPriorityChange("ALL")}>
							查看全部优先级
						</Button>
					}
				/>
			) : tabKey === "CONTENT_GAP" ? (
				<ContentGapList
					items={filteredTabItems}
					organizationId={organizationId}
					orgSlug={orgSlug}
					highlightId={highlightId}
				/>
			) : (
				<ItemList
					items={filteredTabItems}
					organizationId={organizationId}
					orgSlug={orgSlug}
					highlightId={highlightId}
					folded={tabKey === "SITE_FIX"}
					showCategory={tabKey === "ALL"}
				/>
			)}
		</>
	);
}

function RecommendationsWorkspace({
	data,
	organizationId,
	orgSlug,
	activeTab,
	highlightId,
	onTabChange,
}: {
	data: Awaited<ReturnType<typeof listRecommendationsFn>>;
	organizationId: string;
	orgSlug: string;
	activeTab: RecommendationTab;
	highlightId?: string;
	onTabChange: (tab: RecommendationTab) => void;
}) {
	const highlightedDecided = Boolean(
		highlightId && data.items.some((item) => item.id === highlightId && item.status !== "OPEN"),
	);
	const [showDecided, setShowDecided] = useState(highlightedDecided);
	const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");

	useEffect(() => {
		if (highlightedDecided) setShowDecided(true);
		if (highlightId) setPriorityFilter("ALL");
	}, [highlightId, highlightedDecided]);

	const stats = useMemo(() => {
		const open = data.items.filter((item) => item.status === "OPEN");
		return {
			openCount: open.length,
			p0Count: open.filter((item) => item.priority === "P0").length,
			p1Count: open.filter((item) => item.priority === "P1").length,
			convertedCount: data.items.filter((item) => item.status === "CONVERTED").length,
			decidedCount: data.items.length - open.length,
		};
	}, [data.items]);

	const visibleItems = useMemo(
		() => data.items.filter((item) => showDecided || item.status === "OPEN"),
		[data.items, showDecided],
	);

	const countByKind = useMemo(() => {
		const map: Record<GeoRecommendationKind, number> = {
			CONTENT_GAP: 0,
			THIRD_PARTY_CHANNEL: 0,
			SITE_FIX: 0,
			FACT_CORRECTION: 0,
		};
		for (const item of visibleItems) map[item.kind] += 1;
		return map;
	}, [visibleItems]);

	const tabItems = useMemo(() => {
		if (activeTab === "COMPARISON") return [];
		if (activeTab === "ALL") return visibleItems;
		return visibleItems.filter((item) => item.kind === activeTab);
	}, [activeTab, visibleItems]);

	const filteredTabItems = useMemo(
		() => tabItems.filter((item) => matchesPriority(item.priority, priorityFilter)),
		[tabItems, priorityFilter],
	);

	const handleTabChange = (value: unknown) => {
		const next = String(value) as RecommendationTab;
		setPriorityFilter("ALL");
		onTabChange(next);
	};

	return (
		<div className="flex flex-col gap-5">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				<KpiCard
					label="待处理建议"
					value={stats.openCount}
					hint={stats.p1Count > 0 ? `含 ${stats.p1Count} 项 P1 优先` : "当前待办总数"}
				/>
				<KpiCard
					label="最优先（P0）"
					value={stats.p0Count}
					tone={stats.p0Count > 0 ? "danger" : "default"}
					hint={stats.p0Count > 0 ? "建议优先推进" : "暂无紧急项"}
				/>
				<KpiCard
					label="已转优化工单"
					value={stats.convertedCount}
					tone={stats.convertedCount > 0 ? "brand" : "default"}
					hint="已纳入执行闭环"
				/>
				<KpiCard
					label="最近更新"
					value={data.lastGeneratedAt ? formatDateTime(data.lastGeneratedAt) : "暂无记录"}
					extra={
						stats.decidedCount > 0 ? (
							<div className="flex items-center gap-2 pt-0.5">
								<Switch id="show-decided" checked={showDecided} onCheckedChange={setShowDecided} />
								<Label htmlFor="show-decided" className="cursor-pointer text-xs font-normal text-slate-600">
									显示已处理 ({stats.decidedCount})
								</Label>
							</div>
						) : null
					}
				/>
			</div>

			<Tabs value={activeTab} onValueChange={handleTabChange}>
				<div className="overflow-x-auto pb-1">
					<TabsList className="h-auto flex-wrap justify-start gap-1 bg-slate-100/90 p-1">
						<TabsTrigger value="ALL" className="tabular-nums">
							全部待办 ({visibleItems.length})
						</TabsTrigger>
						{KIND_TABS.map((kind) => (
							<TabsTrigger key={kind} value={kind} className="tabular-nums">
								{RECOMMENDATION_TAB_LABELS[kind]} ({countByKind[kind]})
							</TabsTrigger>
						))}
						<TabsTrigger value="COMPARISON">竞品引用对比</TabsTrigger>
					</TabsList>
				</div>

				<TabsContent value="COMPARISON" className="pt-3">
					<ComparisonPanel organizationId={organizationId} enabled={activeTab === "COMPARISON"} />
				</TabsContent>

				{(["ALL", ...KIND_TABS] as const).map((tabKey) => (
					<TabsContent key={tabKey} value={tabKey} className="flex flex-col gap-4 pt-3">
						{tabKey !== "ALL" && (
							<p className="rounded-md border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-slate-600">
								{SECTION_HINTS[tabKey]}
							</p>
						)}
						<RecommendationTabBody
							tabKey={tabKey}
							hasAnyItems={data.items.length > 0}
							tabItems={tabItems}
							filteredTabItems={filteredTabItems}
							priorityFilter={priorityFilter}
							onPriorityChange={setPriorityFilter}
							hasHiddenDecided={stats.decidedCount > 0 && !showDecided}
							organizationId={organizationId}
							orgSlug={orgSlug}
							highlightId={highlightId}
						/>
					</TabsContent>
				))}
			</Tabs>
		</div>
	);
}

function GeoRecommendationsPage() {
	const viewer = useGeoViewer();
	const { org } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const organizationId = viewer.organizationId;
	const activeTab: RecommendationTab = search.tab ?? "ALL";

	const list = useQuery({
		queryKey: recommendationKeys.list(organizationId),
		queryFn: () => listRecommendationsFn({ data: { organizationId } }),
	});

	const handleTabChange = (next: RecommendationTab) => {
		navigate({
			search: {
				tab: next === "ALL" ? undefined : next,
				highlight: undefined,
			},
			replace: true,
		});
	};

	return (
		<GeoPageFrame
			title="提升建议"
			description="根据 AI 真实回答和官网现状，按优先级拆解官网补齐、站外渠道、技术修复与事实纠错动作。"
			actions={<RegenerateButton organizationId={organizationId} />}
		>
			{list.isLoading ? (
				<div className="flex flex-col gap-4">
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-24 w-full" />
					</div>
					<Skeleton className="h-64 w-full" />
				</div>
			) : list.error ? (
				<GeoEmptyState title="加载失败" description={errorMessage(list.error)} />
			) : list.data ? (
				<RecommendationsWorkspace
					data={list.data}
					organizationId={organizationId}
					orgSlug={org}
					activeTab={activeTab}
					highlightId={search.highlight}
					onTabChange={handleTabChange}
				/>
			) : null}
		</GeoPageFrame>
	);
}
