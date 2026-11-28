import {
	IconAdjustmentsHorizontal,
	IconArrowDown,
	IconArrowUp,
	IconFileText,
	IconInfoCircle,
	IconPlus,
	IconX,
} from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GEO_PLATFORM_LABELS, type GeoSurfaceMode } from "@workspace/geo-domain";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@workspace/ui/components/sheet";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { GeoPageFrame } from "@/components/geo/shell/page-frame";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import {
	getDashboardFn,
	getDashboardLayoutFn,
	resetDashboardLayoutFn,
	saveDashboardLayoutFn,
} from "@/server/geo/dashboard";
import type { DashboardData } from "@/server/geo/dashboard-core";
import {
	DASHBOARD_CARD_INFO,
	DASHBOARD_CARD_TYPES,
	type DashboardCard,
	type DashboardCardType,
	DEFAULT_DASHBOARD_LAYOUT,
	moveDashboardCard,
} from "@/server/geo/dashboard-layout";
import { CUSTOMER_MODE_LABELS, HEADLINE_MODE_PREFERENCE } from "@/server/geo/dashboard-metrics";
import {
	CompetitorsCard,
	ConversationCard,
	ExposureCard,
	ImprovementsCard,
	RolesCard,
	SamplesCard,
	SiteCard,
	TrendCard,
} from "./cards";
import {
	CUSTOMER_MODE_BADGE_STYLES,
	CUSTOMER_MODE_TOOLTIPS,
	dashboardKeys,
	errorText,
	METRIC_DEFINITIONS,
} from "./format";
import { DashboardSummaryBanner } from "./summary-banner";

const EXECUTIVE_DEFAULT_ORDER: readonly DashboardCardType[] = [
	"exposure",
	"competitors",
	"trend",
	"roles",
	"improvements",
	"site",
	"conversation",
];

const BASE_COLS: Record<DashboardCardType, 5 | 7 | 12> = {
	exposure: 12,
	competitors: 7,
	trend: 5,
	roles: 7,
	improvements: 5,
	site: 5,
	conversation: 7,
	samples: 12,
};

const SPAN_CLASS: Record<5 | 6 | 7 | 12, string> = {
	5: "lg:col-span-5",
	6: "lg:col-span-6",
	7: "lg:col-span-7",
	12: "lg:col-span-12",
};

/** Pair adjacent cards into full 12-column rows so custom layouts leave no awkward half-empty tracks. */
function computeCardSpans(cards: readonly DashboardCard[]): string[] {
	const spans: string[] = new Array(cards.length);
	let i = 0;
	while (i < cards.length) {
		const current = cards[i];
		if (!current) break;
		const w1 = BASE_COLS[current.type];
		if (w1 === 12) {
			spans[i] = SPAN_CLASS[12];
			i += 1;
			continue;
		}
		const next = cards[i + 1];
		if (next) {
			const w2 = BASE_COLS[next.type];
			if (w1 + w2 === 12) {
				spans[i] = SPAN_CLASS[w1];
				spans[i + 1] = SPAN_CLASS[w2];
				i += 2;
				continue;
			}
			if (w1 + w2 === 10) {
				spans[i] = SPAN_CLASS[6];
				spans[i + 1] = SPAN_CLASS[6];
				i += 2;
				continue;
			}
		}
		spans[i] = SPAN_CLASS[12];
		i += 1;
	}
	return spans;
}

function CardBody({ type, data }: { type: DashboardCardType; data: DashboardData | undefined }) {
	if (type === "improvements") return <ImprovementsCard />;
	if (type === "site") return <SiteCard />;
	if (!data) return <Skeleton className="h-40 w-full" />;
	switch (type) {
		case "exposure":
			return <ExposureCard data={data} />;
		case "competitors":
			return <CompetitorsCard data={data} />;
		case "trend":
			return <TrendCard data={data} />;
		case "roles":
			return <RolesCard data={data} />;
		case "conversation":
			return <ConversationCard data={data} />;
		case "samples":
			return <SamplesCard data={data} />;
	}
}

function DashboardContextStrip({ data }: { data: DashboardData }) {
	if (!data.promptSet) return null;
	const totalEvaluated = data.platforms.reduce((sum, platform) => sum + platform.evaluated, 0);
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-slate-200/90 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
			<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
				<span>
					统计周期{" "}
					<span className="font-medium tabular-nums text-slate-800">
						{data.period.from} 至 {data.period.to}
					</span>
					<span className="tabular-nums text-slate-400">
						（对比 {data.previousPeriod.from} 至 {data.previousPeriod.to}）
					</span>
				</span>
				<span className="text-slate-300" aria-hidden="true">
					·
				</span>
				<span>
					<span className="font-medium text-slate-800">{data.promptSet.name}</span>{" "}
					<span className="tabular-nums text-slate-500">v{data.promptSet.version}</span>
				</span>
				{data.platforms.length > 0 && (
					<>
						<span className="text-slate-300" aria-hidden="true">
							·
						</span>
						<span className="font-medium tabular-nums text-slate-800">
							{data.platforms.length} 个平台 · {totalEvaluated} 条有效回答
						</span>
					</>
				)}
			</div>
			<Popover>
				<PopoverTrigger
					render={
						<Button
							variant="ghost"
							size="sm"
							className="h-7 gap-1.5 px-2 text-xs font-medium text-[#03538E] hover:bg-[#EBF5FF] hover:text-[#03538E]"
						/>
					}
				>
					<IconInfoCircle className="size-3.5" />
					样本与口径说明
				</PopoverTrigger>
				<PopoverContent align="end" className="w-[420px] max-w-[calc(100vw-2rem)] p-4">
					<div className="flex flex-col gap-4 text-xs">
						{data.platforms.length > 0 && (
							<div className="flex flex-col gap-2">
								<p className="font-semibold text-slate-900">各平台样本明细</p>
								<ul className="flex flex-col gap-1.5">
									{data.platforms.map((platform) => (
										<li key={platform.platform} className="flex items-center justify-between gap-2 text-slate-600">
											<span className="flex items-center gap-1.5">
												<span className="font-medium text-slate-800">{GEO_PLATFORM_LABELS[platform.platform]}</span>
												<span
													className={cn(
														"inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
														CUSTOMER_MODE_BADGE_STYLES[platform.surfaceMode],
													)}
												>
													{CUSTOMER_MODE_LABELS[platform.surfaceMode]}
												</span>
											</span>
											<span className="tabular-nums text-slate-700">
												{platform.evaluated} 条有效
												{platform.notCounted > 0 && (
													<span className="text-slate-400">（{platform.notCounted} 条未计入）</span>
												)}
											</span>
										</li>
									))}
								</ul>
								<p className="text-[11px] leading-relaxed text-slate-500">
									每个平台只采用一种获取方式统计，“真实产品端”优先；未成功获取的回答不计入分母。
								</p>
							</div>
						)}
						<div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
							<p className="font-semibold text-slate-900">采集方式说明</p>
							<ul className="flex flex-col gap-1.5">
								{HEADLINE_MODE_PREFERENCE.map((mode: GeoSurfaceMode) => (
									<li key={mode} className="flex items-start gap-2 text-slate-600">
										<span
											className={cn(
												"mt-0.5 inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
												CUSTOMER_MODE_BADGE_STYLES[mode],
											)}
										>
											{CUSTOMER_MODE_LABELS[mode]}
										</span>
										<span className="leading-relaxed">{CUSTOMER_MODE_TOOLTIPS[mode]}</span>
									</li>
								))}
							</ul>
						</div>
						<div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
							<p className="font-semibold text-slate-900">核心指标定义</p>
							<dl className="grid gap-1.5">
								{METRIC_DEFINITIONS.map((item) => (
									<div key={item.key} className="flex gap-1.5 leading-relaxed">
										<dt className="shrink-0 font-medium text-slate-800">{item.term}：</dt>
										<dd className="text-slate-600">{item.definition}</dd>
									</div>
								))}
							</dl>
						</div>
					</div>
				</PopoverContent>
			</Popover>
		</div>
	);
}

function DashboardTile({
	card,
	spanClass,
	editing,
	first,
	last,
	onMove,
	onRemove,
	children,
}: {
	card: DashboardCard;
	spanClass: string;
	editing: boolean;
	first: boolean;
	last: boolean;
	onMove: (offset: -1 | 1) => void;
	onRemove: () => void;
	children: ReactNode;
}) {
	const info = DASHBOARD_CARD_INFO[card.type];
	return (
		<Card
			className={cn(
				"border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
				spanClass,
				editing && "border-[#0183E4]/50 ring-2 ring-[#0183E4]/20",
			)}
		>
			<CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
				<div className="flex flex-col gap-1">
					<CardTitle className="text-base text-slate-900">{info.title}</CardTitle>
					{card.type !== "exposure" && <CardDescription>{info.description}</CardDescription>}
				</div>
				{editing && (
					<div className="flex shrink-0 items-center gap-1">
						<Button variant="ghost" size="icon" aria-label="上移" disabled={first} onClick={() => onMove(-1)}>
							<IconArrowUp className="size-4" />
						</Button>
						<Button variant="ghost" size="icon" aria-label="下移" disabled={last} onClick={() => onMove(1)}>
							<IconArrowDown className="size-4" />
						</Button>
						<Button variant="ghost" size="icon" aria-label="移除" onClick={onRemove}>
							<IconX className="size-4" />
						</Button>
					</div>
				)}
			</CardHeader>
			<CardContent>{children}</CardContent>
		</Card>
	);
}

function CardCatalog({ cards, onAdd }: { cards: DashboardCard[]; onAdd: (type: DashboardCardType) => void }) {
	const missing = DASHBOARD_CARD_TYPES.filter((type) => !cards.some((card) => card.type === type));
	return (
		<Sheet>
			<SheetTrigger render={<Button variant="outline" size="sm" />}>
				<IconPlus className="size-4" />
				添加卡片
			</SheetTrigger>
			<SheetContent className="flex flex-col gap-4">
				<SheetHeader>
					<SheetTitle>添加卡片</SheetTitle>
					<SheetDescription>选择要放到看板上的内容，新卡片会加在最后。</SheetDescription>
				</SheetHeader>
				<div className="flex flex-col gap-2 px-4">
					{missing.length === 0 ? (
						<p className="text-sm text-muted-foreground">所有卡片都已经在看板上了。</p>
					) : (
						missing.map((type) => (
							<div key={type} className="flex items-start justify-between gap-3 rounded-md border p-3">
								<div className="flex flex-col gap-0.5">
									<span className="text-sm font-medium">{DASHBOARD_CARD_INFO[type].title}</span>
									<span className="text-xs text-muted-foreground">{DASHBOARD_CARD_INFO[type].description}</span>
								</div>
								<Button size="sm" variant="secondary" onClick={() => onAdd(type)}>
									添加
								</Button>
							</div>
						))
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}

function HeaderActions({
	orgSlug,
	cards,
	canCustomize,
	editing,
	ready,
	saving,
	onEdit,
	onAdd,
	onReset,
	onCancel,
	onSave,
}: {
	orgSlug: string;
	cards: DashboardCard[];
	canCustomize: boolean;
	editing: boolean;
	ready: boolean;
	saving: boolean;
	onEdit: () => void;
	onAdd: (type: DashboardCardType) => void;
	onReset: () => void;
	onCancel: () => void;
	onSave: () => void;
}) {
	if (editing) {
		return (
			<>
				<CardCatalog cards={cards} onAdd={onAdd} />
				<Button variant="ghost" size="sm" disabled={saving} onClick={onReset}>
					恢复默认
				</Button>
				<Button variant="ghost" size="sm" onClick={onCancel}>
					取消
				</Button>
				<Button size="sm" className="bg-[#0183E4] text-white hover:bg-[#0170C4]" disabled={saving} onClick={onSave}>
					保存
				</Button>
			</>
		);
	}
	return (
		<>
			{canCustomize && (
				<Button
					variant="ghost"
					size="sm"
					disabled={!ready}
					onClick={onEdit}
					className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
				>
					<IconAdjustmentsHorizontal className="size-4" />
					自定义布局
				</Button>
			)}
			<Link
				to="/app/org/$org/geo/reports"
				params={{ org: orgSlug }}
				className={cn(
					buttonVariants({ variant: "outline", size: "sm" }),
					"border-slate-200 bg-white text-slate-700 hover:border-[#0183E4]/40 hover:bg-[#EBF5FF]/60 hover:text-[#03538E]",
				)}
			>
				<IconFileText className="size-4" />
				查看报告
			</Link>
		</>
	);
}

function NoQuestionsYet() {
	const organization = useGeoOrganization();
	return (
		<GeoEmptyState
			title="还没有设定要监测的问题"
			description="先确定买家会问 AI 的一组问题和要对比的竞品，完成第一轮提问后，这里就会显示我们的曝光情况。"
			action={
				<Link
					to="/app/org/$org/geo/setup"
					params={{ org: organization.slug }}
					className={cn(buttonVariants({ size: "sm" }), "bg-[#0183E4] text-white hover:bg-[#0170C4]")}
				>
					设置监测问题与竞品
				</Link>
			}
		/>
	);
}

function DashboardGrid({
	cards,
	data,
	editing,
	canCustomize,
	onChange,
}: {
	cards: DashboardCard[];
	data: DashboardData | undefined;
	editing: boolean;
	canCustomize: boolean;
	onChange: (cards: DashboardCard[]) => void;
}) {
	if (data && !data.promptSet) return <NoQuestionsYet />;
	if (cards.length === 0) {
		return (
			<GeoEmptyState
				title="看板上没有卡片"
				description={canCustomize ? "点击“自定义布局”，从卡片库里添加想看的内容。" : "看板上暂时没有内容。"}
			/>
		);
	}
	const spans = computeCardSpans(cards);
	return (
		<div className="grid gap-4 lg:grid-cols-12">
			{cards.map((card, index) => (
				<DashboardTile
					key={card.id}
					card={card}
					spanClass={spans[index] ?? "lg:col-span-12"}
					editing={editing}
					first={index === 0}
					last={index === cards.length - 1}
					onMove={(offset) => onChange(moveDashboardCard(cards, card.id, offset))}
					onRemove={() => onChange(cards.filter((entry) => entry.id !== card.id))}
				>
					<CardBody type={card.type} data={data} />
				</DashboardTile>
			))}
		</div>
	);
}

function defaultExecutiveCards(): DashboardCard[] {
	return EXECUTIVE_DEFAULT_ORDER.map((type) => ({ id: type, type }));
}

export function GeoDashboardView() {
	const organization = useGeoOrganization();
	const viewer = useGeoViewer();
	const queryClient = useQueryClient();
	const canCustomize = viewer.can("dashboard.customize");
	const [draft, setDraft] = useState<DashboardCard[] | null>(null);
	const [saveError, setSaveError] = useState<string | null>(null);
	const layout = useQuery({
		queryKey: dashboardKeys.layout(organization.id),
		queryFn: () => getDashboardLayoutFn({ data: { organizationId: organization.id } }),
	});
	const dashboard = useQuery({
		queryKey: dashboardKeys.data(organization.id),
		queryFn: () => getDashboardFn({ data: { organizationId: organization.id } }),
	});
	const onSaved = (result: { cards: DashboardCard[]; saved: boolean }) => {
		queryClient.setQueryData(dashboardKeys.layout(organization.id), result);
		setDraft(null);
		setSaveError(null);
	};
	const save = useMutation({
		mutationFn: (cards: DashboardCard[]) => saveDashboardLayoutFn({ data: { organizationId: organization.id, cards } }),
		onSuccess: onSaved,
		onError: (failure) => setSaveError(errorText(failure)),
	});
	const reset = useMutation({
		mutationFn: () => resetDashboardLayoutFn({ data: { organizationId: organization.id } }),
		onSuccess: onSaved,
		onError: (failure) => setSaveError(errorText(failure)),
	});

	const editing = draft !== null;
	const hasSavedLayout = Boolean(layout.data?.saved);
	const baseCards = hasSavedLayout
		? (layout.data?.cards ?? DEFAULT_DASHBOARD_LAYOUT)
		: layout.data || layout.error
			? defaultExecutiveCards()
			: [];
	const cards = draft ?? baseCards;

	return (
		<GeoPageFrame
			title="曝光看板"
			description="我们的品牌在主流 AI 回答里被看到、被推荐的情况，以及和竞品的对比。"
			actions={
				<HeaderActions
					orgSlug={organization.slug}
					cards={cards}
					canCustomize={canCustomize}
					editing={editing}
					ready={Boolean(layout.data)}
					saving={save.isPending || reset.isPending}
					onEdit={() => setDraft(hasSavedLayout ? (layout.data?.cards ?? []) : defaultExecutiveCards())}
					onAdd={(type) => setDraft([...cards, { id: type, type }])}
					onReset={() => reset.mutate()}
					onCancel={() => setDraft(null)}
					onSave={() => save.mutate(cards)}
				/>
			}
		>
			{saveError && <p className="text-sm text-destructive">{saveError}</p>}
			{layout.error && <p className="text-sm text-muted-foreground">没能读取你保存的看板布局，先按默认布局显示。</p>}
			{dashboard.error && <p className="text-sm text-destructive">{errorText(dashboard.error)}</p>}
			{dashboard.data && <DashboardContextStrip data={dashboard.data} />}
			{dashboard.data && <DashboardSummaryBanner data={dashboard.data} />}
			{!layout.data && !layout.error ? (
				<Skeleton className="h-96 w-full" />
			) : (
				<DashboardGrid
					cards={cards}
					data={dashboard.data}
					editing={editing}
					canCustomize={canCustomize}
					onChange={setDraft}
				/>
			)}
		</GeoPageFrame>
	);
}
