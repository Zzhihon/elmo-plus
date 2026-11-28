import { IconCheck, IconSearch, IconX } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useMemo, useState } from "react";
import { geoErrorMessage } from "@/components/geo/brands/format";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import { getQuestionCatalogFn, saveCatalogSelectionFn } from "@/server/geo/setup";
import type { GeoCatalogItemView, GeoQuestionCatalogView } from "@/server/geo/setup-core";

function startingSelection(catalog: GeoQuestionCatalogView): Set<string> {
	const pick = (item: GeoCatalogItemView) => (catalog.hasSelection ? item.monitored : item.recommended);
	return new Set(catalog.items.filter((item) => pick(item) && !item.unavailable).map((item) => item.code));
}

function sameSelection(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	return a.size === b.size && [...a].every((code) => b.has(code));
}

function matchesSearch(item: GeoCatalogItemView, roleTitle: string, normalizedQuery: string): boolean {
	return (
		item.question.toLowerCase().includes(normalizedQuery) ||
		item.productLine.toLowerCase().includes(normalizedQuery) ||
		item.intent.toLowerCase().includes(normalizedQuery) ||
		roleTitle.toLowerCase().includes(normalizedQuery)
	);
}

function SelectionStatusPill({ count, min, max }: { count: number; min: number; max: number }) {
	if (count < min) {
		return (
			<span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 tabular-nums">
				还差 {min - count} 个
			</span>
		);
	}
	if (count > max) {
		return (
			<span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 tabular-nums">
				超出 {count - max} 个
			</span>
		);
	}
	return (
		<span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
			<IconCheck className="size-3" />
			数量合适
		</span>
	);
}

function SelectionHeaderBar({
	catalog,
	count,
	dirty,
	canSelect,
	saving,
	query,
	matchedCount,
	onQueryChange,
	onReset,
	onSave,
}: {
	catalog: GeoQuestionCatalogView;
	count: number;
	dirty: boolean;
	canSelect: boolean;
	saving: boolean;
	query: string;
	matchedCount: number;
	onQueryChange: (next: string) => void;
	onReset: () => void;
	onSave: () => void;
}) {
	const underMin = count < catalog.min;
	const overMax = count > catalog.max;
	const inRange = !underMin && !overMax;
	const progressPct = Math.min(100, Math.round((count / Math.max(catalog.max, 1)) * 100));
	const minMarkerPct = Math.min(100, Math.round((catalog.min / Math.max(catalog.max, 1)) * 100));
	const normalizedQuery = query.trim();
	const countTone = inRange ? "text-[#03538E]" : overMax ? "text-rose-700" : "text-amber-800";
	const barTone = overMax ? "bg-rose-500" : underMin ? "bg-amber-500" : "bg-[#0183E4]";

	return (
		<div className="sticky top-14 z-10 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-sm group-has-data-[collapsible=icon]/sidebar-wrapper:top-12">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-col gap-1">
					<div className="flex flex-wrap items-center gap-2 text-sm">
						<span className="text-slate-700">
							已选 <span className={cn("font-semibold tabular-nums", countTone)}>{count}</span> 个问题，建议{" "}
							<span className="font-medium text-slate-900 tabular-nums">
								{catalog.min}–{catalog.max}
							</span>{" "}
							个
						</span>
						<SelectionStatusPill count={count} min={catalog.min} max={catalog.max} />
					</div>
					<p className="text-xs text-slate-500">
						我们会定期把这些问题发给各个 AI 平台，看回答里有没有提到你们。
						{!catalog.hasSelection && " 已为你预先勾选了推荐问题。"}
					</p>
				</div>
				{canSelect && (
					<div className="flex items-center gap-2">
						<Button size="sm" variant="outline" onClick={onReset} disabled={saving}>
							恢复推荐
						</Button>
						<Button
							size="sm"
							className="bg-[#0183E4] text-white hover:bg-[#0170C4]"
							onClick={onSave}
							disabled={!inRange || !dirty || saving}
						>
							{saving ? "保存中…" : "保存选择"}
						</Button>
					</div>
				)}
			</div>

			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
				<div className="flex flex-1 flex-col gap-1">
					<div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
						<div className={cn("h-full rounded-full transition-all", barTone)} style={{ width: `${progressPct}%` }} />
						<span
							aria-hidden="true"
							title={`建议最少 ${catalog.min} 个`}
							className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70"
							style={{ left: `${minMarkerPct}%` }}
						/>
					</div>
					<div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
						<span>0</span>
						<span>建议下限 {catalog.min}</span>
						<span>建议上限 {catalog.max}</span>
					</div>
				</div>
				<div className="relative w-full sm:w-72">
					<IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
					<Input
						value={query}
						onChange={(event) => onQueryChange(event.target.value)}
						placeholder="搜索问题、产品线或意图…"
						className="h-8 bg-white pr-8 pl-8 text-sm"
					/>
					{query && (
						<button
							type="button"
							aria-label="清空搜索"
							onClick={() => onQueryChange("")}
							className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
						>
							<IconX className="size-3.5" />
						</button>
					)}
				</div>
			</div>
			{normalizedQuery && (
				<p className="text-xs text-slate-500 tabular-nums">
					筛选结果：匹配 {matchedCount} / {catalog.items.length} 个问题
				</p>
			)}
		</div>
	);
}

function RoleQuestionCard({
	role,
	allItems,
	items,
	selected,
	canSelect,
	saving,
	onToggle,
	onSelectGroup,
	onClearGroup,
}: {
	role: { code: string; title: string };
	allItems: GeoCatalogItemView[];
	items: GeoCatalogItemView[];
	selected: ReadonlySet<string>;
	canSelect: boolean;
	saving: boolean;
	onToggle: (code: string, checked: boolean) => void;
	onSelectGroup: (items: GeoCatalogItemView[]) => void;
	onClearGroup: (items: GeoCatalogItemView[]) => void;
}) {
	const selectableItems = items.filter((item) => !item.unavailable);
	const pickedInRole = allItems.filter((item) => selected.has(item.code)).length;
	const pickedVisible = selectableItems.filter((item) => selected.has(item.code)).length;
	const allVisiblePicked = selectableItems.length > 0 && pickedVisible === selectableItems.length;

	return (
		<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
			<CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
				<div className="flex flex-col gap-0.5">
					<CardTitle className="text-base text-slate-900">{role.title}</CardTitle>
					<CardDescription className="tabular-nums">
						已选 {pickedInRole} / {allItems.filter((item) => !item.unavailable).length} 个
					</CardDescription>
				</div>
				{canSelect && selectableItems.length > 0 && (
					<div className="flex shrink-0 items-center gap-1">
						<Button
							type="button"
							size="sm"
							variant="ghost"
							className="h-7 px-2 text-xs text-[#03538E] hover:bg-[#EBF5FF]"
							disabled={allVisiblePicked || saving}
							onClick={() => onSelectGroup(selectableItems)}
						>
							全选本组
						</Button>
						<Button
							type="button"
							size="sm"
							variant="ghost"
							className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900"
							disabled={pickedVisible === 0 || saving}
							onClick={() => onClearGroup(items)}
						>
							清空本组
						</Button>
					</div>
				)}
			</CardHeader>
			<CardContent className="flex flex-col gap-1.5">
				{items.map((item) => {
					const isChecked = selected.has(item.code);
					return (
						<label
							key={item.code}
							htmlFor={`catalog-${item.code}`}
							className={cn(
								"flex items-start gap-3 rounded-md border p-2.5 text-sm transition-colors",
								canSelect && !item.unavailable ? "cursor-pointer" : "cursor-default",
								isChecked
									? "border-[#B9DDFB] bg-[#EBF5FF]/40"
									: "border-transparent hover:border-slate-200 hover:bg-slate-50/70",
								item.unavailable && "opacity-60",
							)}
						>
							<Checkbox
								id={`catalog-${item.code}`}
								className="mt-0.5"
								checked={isChecked}
								disabled={!canSelect || item.unavailable}
								onCheckedChange={(checked) => onToggle(item.code, checked === true)}
							/>
							<span className="flex flex-1 flex-col gap-1">
								<span className={cn("text-slate-900", item.unavailable && "text-slate-400 line-through")}>
									{item.question}
								</span>
								<span className="flex flex-wrap items-center gap-1.5">
									{item.recommended && (
										<Badge variant="outline" className="border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]">
											推荐
										</Badge>
									)}
									{item.monitored && (
										<Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
											监测中
										</Badge>
									)}
									{item.unavailable && <Badge variant="outline">暂不可用</Badge>}
									<span className="text-xs text-slate-500">
										{item.productLine} · {item.intent}
									</span>
								</span>
							</span>
						</label>
					);
				})}
			</CardContent>
		</Card>
	);
}

export function QuestionPicker({ organizationId }: { organizationId: string }) {
	const viewer = useGeoViewer();
	const canSelect = viewer.can("prompt.select_catalog");
	const queryClient = useQueryClient();
	const queryKey = ["geo-question-catalog", organizationId];
	const catalogQuery = useQuery({ queryKey, queryFn: () => getQuestionCatalogFn({ data: { organizationId } }) });
	const catalog = catalogQuery.data;

	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [saved, setSaved] = useState(false);
	const [query, setQuery] = useState("");
	const initial = useMemo(() => (catalog ? startingSelection(catalog) : new Set<string>()), [catalog]);
	useEffect(() => setSelected(new Set(initial)), [initial]);

	const save = useMutation({
		mutationFn: () => saveCatalogSelectionFn({ data: { organizationId, codes: [...selected] } }),
		onSuccess: async () => {
			setSaved(true);
			await queryClient.invalidateQueries({ queryKey });
		},
	});

	const normalizedQuery = query.trim().toLowerCase();
	const roleGroups = useMemo(() => {
		if (!catalog) return [];
		return catalog.roles
			.map((role) => {
				const allItems = catalog.items.filter((item) => item.buyerRoleCode === role.code);
				const items = normalizedQuery
					? allItems.filter((item) => matchesSearch(item, role.title, normalizedQuery))
					: allItems;
				return { role, allItems, items };
			})
			.filter((group) => !normalizedQuery || group.items.length > 0);
	}, [catalog, normalizedQuery]);

	const matchedCount = useMemo(() => roleGroups.reduce((sum, group) => sum + group.items.length, 0), [roleGroups]);

	if (catalogQuery.isPending) return <Skeleton className="h-96 w-full" />;
	if (catalogQuery.isError || !catalog) {
		return (
			<Alert variant="destructive">
				<AlertDescription>{geoErrorMessage(catalogQuery.error)}</AlertDescription>
			</Alert>
		);
	}

	const dirty = !catalog.hasSelection || !sameSelection(selected, initial);

	const updateSelection = (updater: (next: Set<string>) => void) => {
		setSaved(false);
		setSelected((current) => {
			const next = new Set(current);
			updater(next);
			return next;
		});
	};

	const resetToRecommended = () => {
		setSaved(false);
		setSelected(
			new Set(catalog.items.filter((item) => item.recommended && !item.unavailable).map((item) => item.code)),
		);
	};

	return (
		<div className="flex flex-col gap-4">
			<SelectionHeaderBar
				catalog={catalog}
				count={selected.size}
				dirty={dirty}
				canSelect={canSelect}
				saving={save.isPending}
				query={query}
				matchedCount={matchedCount}
				onQueryChange={setQuery}
				onReset={resetToRecommended}
				onSave={() => save.mutate()}
			/>

			{!canSelect && (
				<Alert>
					<AlertDescription>你可以查看正在监测的问题；如需调整，请联系管理员或运营人员。</AlertDescription>
				</Alert>
			)}
			{save.isError && (
				<Alert variant="destructive">
					<AlertDescription>{geoErrorMessage(save.error)}</AlertDescription>
				</Alert>
			)}
			{saved && !dirty && (
				<Alert className="border-emerald-200 bg-emerald-50/70 text-emerald-900">
					<AlertDescription>已保存。下一轮检查会使用这组问题。</AlertDescription>
				</Alert>
			)}

			{roleGroups.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
					<p className="text-sm font-medium text-slate-900">没有找到包含“{query.trim()}”的问题</p>
					<Button size="sm" variant="outline" onClick={() => setQuery("")}>
						清空搜索
					</Button>
				</div>
			) : (
				<div className="grid gap-4 lg:grid-cols-2">
					{roleGroups.map(({ role, allItems, items }) => (
						<RoleQuestionCard
							key={role.code}
							role={role}
							allItems={allItems}
							items={items}
							selected={selected}
							canSelect={canSelect}
							saving={save.isPending}
							onToggle={(code, checked) => updateSelection((next) => (checked ? next.add(code) : next.delete(code)))}
							onSelectGroup={(groupItems) =>
								updateSelection((next) => {
									for (const item of groupItems) {
										if (!item.unavailable) next.add(item.code);
									}
								})
							}
							onClearGroup={(groupItems) =>
								updateSelection((next) => {
									for (const item of groupItems) next.delete(item.code);
								})
							}
						/>
					))}
				</div>
			)}
		</div>
	);
}
