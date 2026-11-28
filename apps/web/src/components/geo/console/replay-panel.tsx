import { IconSearch, IconX } from "@tabler/icons-react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { GEO_PLATFORM_LABELS, type GeoPlatform } from "@workspace/geo-domain";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useMemo, useState } from "react";
import { formatDateTime } from "@/components/geo/sampling/format";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { getReplayAnswerFn, listConsoleQuestionsFn, listReplaySamplesFn } from "@/server/geo/console";
import type { ConsoleQuestion, ConsoleQuestionCoverage, ConsoleSampleSummary } from "@/server/geo/console-core";
import { ChatTranscript } from "./chat-transcript";
import { channelLabel, consoleKeys, pickReplaySample } from "./labels";

export type ReplayStatusFilter = "all" | "mentioned" | "missed";

export interface ReplaySelection {
	promptId?: string;
	observationId?: string;
	compare?: boolean;
	platform?: GeoPlatform;
	role?: string;
	status?: ReplayStatusFilter;
}

const ALL_ROLES = "__all__";

function coverageDotClass(status: ConsoleQuestionCoverage["status"]): string {
	switch (status) {
		case "MENTIONED":
			return "bg-[#0183E4]";
		case "COMPETITOR_ONLY":
			return "bg-amber-500";
		case "NOT_MENTIONED":
			return "bg-slate-300";
		case "NO_SAMPLE":
			return "border border-dashed border-slate-400 bg-transparent";
	}
}

function coverageHint(coverage: ConsoleQuestionCoverage): { text: string; className: string; title?: string } {
	switch (coverage.status) {
		case "MENTIONED": {
			const names = coverage.mentionedPlatformList.map((platform) => GEO_PLATFORM_LABELS[platform]);
			return {
				text: `${coverage.mentionedPlatforms}/${coverage.evaluatedPlatforms} 平台提及`,
				className: "text-[#03538E]",
				title:
					names.length > 0
						? `最新回答中提及我方品牌的平台：${names.join("、")}（共 ${coverage.evaluatedPlatforms} 个已评测平台）`
						: undefined,
			};
		}
		case "COMPETITOR_ONLY":
			return { text: "仅提竞品", className: "text-amber-700" };
		case "NOT_MENTIONED":
			return { text: "暂未提及", className: "text-slate-500" };
		case "NO_SAMPLE":
			return { text: "未采样", className: "text-slate-400" };
	}
}

function matchesStatusFilter(coverage: ConsoleQuestionCoverage, status: ReplayStatusFilter): boolean {
	if (status === "mentioned") return coverage.status === "MENTIONED";
	if (status === "missed") return coverage.status !== "MENTIONED";
	return true;
}

function QuestionList({
	questions,
	selected,
	onSelect,
	onResetFilters,
	hasActiveFilters,
}: {
	questions: ConsoleQuestion[];
	selected: string | undefined;
	onSelect: (promptId: string) => void;
	onResetFilters: () => void;
	hasActiveFilters: boolean;
}) {
	if (questions.length === 0) {
		return (
			<div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-white px-4 py-8 text-center">
				<p className="text-sm text-slate-600">没有符合筛选条件的监测问题</p>
				{hasActiveFilters && (
					<Button type="button" size="sm" variant="outline" onClick={onResetFilters}>
						重置筛选
					</Button>
				)}
			</div>
		);
	}
	return (
		<div className="flex max-h-[38rem] flex-col gap-1.5 overflow-y-auto pr-1">
			{questions.map((question) => {
				const hint = coverageHint(question.coverage);
				const active = selected === question.promptId;
				return (
					<button
						key={question.promptId}
						type="button"
						onClick={() => onSelect(question.promptId)}
						className={cn(
							"flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
							active
								? "border-[#0183E4] bg-[#EFF6FF] shadow-2xs"
								: "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50",
						)}
					>
						<span
							aria-hidden="true"
							className={cn("mt-1.5 size-2 shrink-0 rounded-full", coverageDotClass(question.coverage.status))}
						/>
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex items-center justify-between gap-2 text-xs">
								<span className="truncate text-slate-500">{question.buyerRoleTitle ?? "通用提问"}</span>
								<span title={hint.title} className={cn("shrink-0 font-medium tabular-nums", hint.className)}>
									{hint.text}
								</span>
							</div>
							<span className="line-clamp-2 leading-snug text-slate-900">{question.questionText}</span>
							{question.coverage.mentionedPlatformList.length > 0 && (
								<div className="flex flex-wrap items-center gap-1 pt-0.5">
									<span className="text-[11px] text-slate-400">提及：</span>
									{question.coverage.mentionedPlatformList.map((platform) => (
										<span
											key={platform}
											className="rounded-sm bg-[#DBEAFE] px-1.5 py-0.5 text-[11px] leading-none font-medium text-[#03538E]"
										>
											{GEO_PLATFORM_LABELS[platform]}
										</span>
									))}
								</div>
							)}
						</div>
					</button>
				);
			})}
		</div>
	);
}

/** Newest sample first, so the first one per platform is the latest. */
function byPlatform(samples: ConsoleSampleSummary[]): Map<GeoPlatform, ConsoleSampleSummary[]> {
	const grouped = new Map<GeoPlatform, ConsoleSampleSummary[]>();
	for (const sample of samples) grouped.set(sample.platform, [...(grouped.get(sample.platform) ?? []), sample]);
	return grouped;
}

function AnswerCard({
	organizationId,
	orgSlug,
	observationId,
}: {
	organizationId: string;
	orgSlug: string;
	observationId: string;
}) {
	const answer = useQuery({
		queryKey: consoleKeys.answer(organizationId, observationId),
		queryFn: () => getReplayAnswerFn({ data: { organizationId, observationId } }),
	});
	if (answer.isLoading) return <Skeleton className="h-72 w-full" />;
	if (answer.error) return <GeoEmptyState title="这条回答打不开" description={answer.error.message} />;
	if (!answer.data) return null;
	return <ChatTranscript key={answer.data.id} answer={answer.data} orgSlug={orgSlug} />;
}

function CompareView({
	organizationId,
	orgSlug,
	latest,
}: {
	organizationId: string;
	orgSlug: string;
	latest: ConsoleSampleSummary[];
}) {
	const answers = useQueries({
		queries: latest.map((sample) => ({
			queryKey: consoleKeys.answer(organizationId, sample.id),
			queryFn: () => getReplayAnswerFn({ data: { organizationId, observationId: sample.id } }),
		})),
	});
	return (
		<div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
			{latest.map((sample, index) => {
				const query = answers[index];
				return (
					<Card key={sample.id}>
						<CardContent>
							{query?.data ? (
								<ChatTranscript key={query.data.id} answer={query.data} orgSlug={orgSlug} compact />
							) : query?.error ? (
								<p className="text-sm text-muted-foreground">{query.error.message}</p>
							) : (
								<Skeleton className="h-72 w-full" />
							)}
						</CardContent>
					</Card>
				);
			})}
		</div>
	);
}

function SampleSelect({
	samples,
	value,
	onChange,
}: {
	samples: ConsoleSampleSummary[];
	value: string;
	onChange: (observationId: string) => void;
}) {
	const label = (sample: ConsoleSampleSummary) =>
		`${formatDateTime(sample.sampledAt)} · ${channelLabel(sample.platform, sample.surfaceMode)}`;
	return (
		<Select
			items={Object.fromEntries(samples.map((sample) => [sample.id, label(sample)]))}
			value={value}
			onValueChange={(next) => onChange(String(next))}
		>
			<SelectTrigger className="w-full sm:w-80" aria-label="选择采样时间">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{samples.map((sample) => (
					<SelectItem key={sample.id} value={sample.id}>
						{label(sample)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function SampleViewer({
	organizationId,
	promptId,
	question,
	selection,
	onChange,
}: {
	organizationId: string;
	promptId: string;
	question: ConsoleQuestion | undefined;
	selection: ReplaySelection;
	onChange: (next: ReplaySelection) => void;
}) {
	const organization = useGeoOrganization();
	const samples = useQuery({
		queryKey: consoleKeys.samples(organizationId, promptId),
		queryFn: () => listReplaySamplesFn({ data: { organizationId, promptId } }),
	});
	const grouped = useMemo(() => byPlatform(samples.data ?? []), [samples.data]);

	if (samples.isLoading) return <Skeleton className="h-96 w-full" />;
	if (samples.error) return <GeoEmptyState title="加载失败" description={samples.error.message} />;
	const all = samples.data ?? [];
	const current = pickReplaySample(all, grouped, selection);
	if (!current) {
		return (
			<GeoEmptyState
				title="这个问题还没有可回放的回答"
				description={
					question ? `“${question.questionText}”还没有成功采到的 AI 回答。可以切到“实时提问”现场问一次。` : undefined
				}
			/>
		);
	}
	const platformSamples = grouped.get(current.platform) ?? [];
	const latestPerPlatform = [...grouped.values()].flatMap((list) => list.slice(0, 1));

	return (
		<>
			<div className="flex flex-wrap items-center gap-2">
				{[...grouped.entries()].map(([platform, list]) => {
					const active = !selection.compare && current.platform === platform;
					const latestMentioned = list[0]?.brandMentioned === true;
					return (
						<Button
							key={platform}
							size="sm"
							variant={active ? "default" : "outline"}
							className={cn(
								!active && latestMentioned && "border-[#93C5FD] bg-[#EFF6FF]/70 text-[#03538E] hover:bg-[#DBEAFE]/70",
							)}
							onClick={() =>
								onChange({
									...selection,
									promptId,
									platform,
									observationId: list[0]?.id,
									compare: false,
								})
							}
						>
							{GEO_PLATFORM_LABELS[platform]}
							{latestMentioned && (
								<span
									className={cn(
										"ml-1 rounded-sm px-1 py-0.5 text-[10px] leading-none font-medium",
										active ? "bg-white/20 text-white" : "bg-[#DBEAFE] text-[#03538E]",
									)}
								>
									提及
								</span>
							)}
							<Badge variant="secondary" className="ml-1 tabular-nums">
								{list.length}
							</Badge>
						</Button>
					);
				})}
				{grouped.size > 1 && (
					<Button
						size="sm"
						variant={selection.compare ? "default" : "outline"}
						onClick={() =>
							onChange({
								...selection,
								promptId,
								observationId: undefined,
								compare: !selection.compare,
							})
						}
					>
						各平台并排对比
					</Button>
				)}
			</div>

			{selection.compare ? (
				<CompareView organizationId={organizationId} orgSlug={organization.slug} latest={latestPerPlatform} />
			) : (
				<Card>
					<CardContent className="flex flex-col gap-4">
						{platformSamples.length > 1 && (
							<SampleSelect
								samples={platformSamples}
								value={current.id}
								onChange={(observationId) =>
									onChange({
										...selection,
										promptId,
										platform: current.platform,
										observationId,
										compare: false,
									})
								}
							/>
						)}
						<AnswerCard organizationId={organizationId} orgSlug={organization.slug} observationId={current.id} />
					</CardContent>
				</Card>
			)}
		</>
	);
}

function collectRoles(questions: ConsoleQuestion[], selectedRole: string | undefined): string[] {
	const seen = new Set<string>();
	const list: string[] = [];
	for (const question of questions) {
		if (question.buyerRoleTitle && !seen.has(question.buyerRoleTitle)) {
			seen.add(question.buyerRoleTitle);
			list.push(question.buyerRoleTitle);
		}
	}
	if (selectedRole && !seen.has(selectedRole)) list.push(selectedRole);
	return list;
}

function filterByRoleAndQuery(
	questions: ConsoleQuestion[],
	role: string | undefined,
	normalizedQuery: string,
): ConsoleQuestion[] {
	return questions.filter((question) => {
		if (role && question.buyerRoleTitle !== role) return false;
		if (!normalizedQuery) return true;
		const textMatch = question.questionText.toLowerCase().includes(normalizedQuery);
		const roleMatch = question.buyerRoleTitle?.toLowerCase().includes(normalizedQuery) ?? false;
		return textMatch || roleMatch;
	});
}

function countByStatus(questions: ConsoleQuestion[]): { all: number; mentioned: number; missed: number } {
	let mentioned = 0;
	for (const question of questions) {
		if (question.coverage.status === "MENTIONED") mentioned++;
	}
	return { all: questions.length, mentioned, missed: questions.length - mentioned };
}

function resolvePromptId(
	preferredPromptId: string | null | undefined,
	filteredQuestions: ConsoleQuestion[],
	hasActiveFilters: boolean,
): string | undefined {
	if (preferredPromptId && filteredQuestions.some((question) => question.promptId === preferredPromptId)) {
		return preferredPromptId;
	}
	if (!hasActiveFilters && preferredPromptId) return preferredPromptId;
	return filteredQuestions[0]?.promptId;
}

function QuestionFilters({
	searchQuery,
	onSearchChange,
	roleOptions,
	selectedRole,
	onRoleChange,
	statusFilter,
	statusCounts,
	onStatusChange,
}: {
	searchQuery: string;
	onSearchChange: (value: string) => void;
	roleOptions: string[];
	selectedRole: string | undefined;
	onRoleChange: (role: string | undefined) => void;
	statusFilter: ReplayStatusFilter;
	statusCounts: { all: number; mentioned: number; missed: number };
	onStatusChange: (status: ReplayStatusFilter) => void;
}) {
	const roleItems: Record<string, string> = {
		[ALL_ROLES]: "全部采购角色",
		...Object.fromEntries(roleOptions.map((role) => [role, role])),
	};
	const statusTabs: { value: ReplayStatusFilter; label: string; count: number }[] = [
		{ value: "all", label: "全部", count: statusCounts.all },
		{ value: "missed", label: "未提到", count: statusCounts.missed },
		{ value: "mentioned", label: "已提到", count: statusCounts.mentioned },
	];

	return (
		<>
			<div className="relative">
				<IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
				<Input
					value={searchQuery}
					onChange={(event) => onSearchChange(event.target.value)}
					placeholder="搜索监测问题…"
					className="h-9 bg-white pr-8 pl-8 text-sm"
				/>
				{searchQuery && (
					<button
						type="button"
						aria-label="清空搜索"
						onClick={() => onSearchChange("")}
						className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
					>
						<IconX className="size-3.5" />
					</button>
				)}
			</div>

			{roleOptions.length > 0 && (
				<Select
					items={roleItems}
					value={selectedRole ?? ALL_ROLES}
					onValueChange={(next) => onRoleChange(!next || next === ALL_ROLES ? undefined : String(next))}
				>
					<SelectTrigger size="sm" className="w-full bg-white" aria-label="按采购角色筛选">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL_ROLES}>全部采购角色</SelectItem>
						{roleOptions.map((role) => (
							<SelectItem key={role} value={role}>
								{role}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}

			<div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
				{statusTabs.map((tab) => {
					const active = statusFilter === tab.value;
					return (
						<button
							key={tab.value}
							type="button"
							onClick={() => onStatusChange(tab.value)}
							className={cn(
								"rounded-md px-2 py-1 text-xs font-medium transition-colors tabular-nums",
								active ? "bg-white text-[#03538E] shadow-2xs" : "text-slate-600 hover:bg-white/60 hover:text-slate-900",
							)}
						>
							{tab.label} ({tab.count})
						</button>
					);
				})}
			</div>
		</>
	);
}

export function ReplayPanel({
	organizationId,
	selection,
	onChange,
}: {
	organizationId: string;
	selection: ReplaySelection;
	onChange: (next: ReplaySelection) => void;
}) {
	const [searchQuery, setSearchQuery] = useState("");
	const questions = useQuery({
		queryKey: consoleKeys.questions(organizationId),
		queryFn: () => listConsoleQuestionsFn({ data: { organizationId } }),
	});
	const deepLinkId = selection.promptId ? undefined : selection.observationId;
	const deepLinked = useQuery({
		queryKey: consoleKeys.answer(organizationId, deepLinkId ?? ""),
		queryFn: () => getReplayAnswerFn({ data: { organizationId, observationId: deepLinkId ?? "" } }),
		enabled: Boolean(deepLinkId),
	});

	const allQuestions = questions.data?.questions ?? [];
	const roleOptions = useMemo(() => collectRoles(allQuestions, selection.role), [allQuestions, selection.role]);
	const statusFilter: ReplayStatusFilter = selection.status ?? "all";
	const normalizedQuery = searchQuery.trim().toLowerCase();

	const byRoleAndSearch = useMemo(
		() => filterByRoleAndQuery(allQuestions, selection.role, normalizedQuery),
		[allQuestions, selection.role, normalizedQuery],
	);
	const statusCounts = useMemo(() => countByStatus(byRoleAndSearch), [byRoleAndSearch]);
	const filteredQuestions = useMemo(
		() => byRoleAndSearch.filter((question) => matchesStatusFilter(question.coverage, statusFilter)),
		[byRoleAndSearch, statusFilter],
	);

	if (questions.isLoading || deepLinked.isLoading) return <Skeleton className="h-96 w-full" />;
	if (questions.error) return <GeoEmptyState title="加载失败" description={questions.error.message} />;
	const data = questions.data;
	if (!data?.set || data.questions.length === 0) {
		return (
			<GeoEmptyState
				title="还没有正在监测的问题"
				description="问题清单定稿后，这里会列出每个问题，并能回放 AI 平台当时的回答。"
			/>
		);
	}

	const hasActiveFilters = Boolean(normalizedQuery || selection.role || statusFilter !== "all");
	const promptId = resolvePromptId(
		selection.promptId ?? deepLinked.data?.promptId,
		filteredQuestions,
		hasActiveFilters,
	);

	return (
		<div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
			<div className="flex flex-col gap-3">
				<div className="flex items-center justify-between gap-2 text-xs text-slate-500">
					<span className="font-medium text-slate-700">
						监测中的问题（共 <span className="tabular-nums">{data.questions.length}</span> 条）
					</span>
					<span className="truncate">
						{data.set.name} v{data.set.version}
					</span>
				</div>

				<QuestionFilters
					searchQuery={searchQuery}
					onSearchChange={setSearchQuery}
					roleOptions={roleOptions}
					selectedRole={selection.role}
					onRoleChange={(role) =>
						onChange({
							...selection,
							role,
							promptId: undefined,
							observationId: undefined,
						})
					}
					statusFilter={statusFilter}
					statusCounts={statusCounts}
					onStatusChange={(status) =>
						onChange({
							...selection,
							status,
							promptId: undefined,
							observationId: undefined,
						})
					}
				/>

				<QuestionList
					questions={filteredQuestions}
					selected={promptId ?? undefined}
					hasActiveFilters={hasActiveFilters}
					onResetFilters={() => {
						setSearchQuery("");
						onChange({
							...selection,
							role: undefined,
							status: "all",
							promptId: undefined,
							observationId: undefined,
						});
					}}
					onSelect={(next) =>
						onChange({
							...selection,
							promptId: next,
							platform: undefined,
							observationId: undefined,
						})
					}
				/>
			</div>

			<div className="flex min-w-0 flex-col gap-4">
				{promptId ? (
					<SampleViewer
						key={promptId}
						organizationId={organizationId}
						promptId={promptId}
						question={data.questions.find((question) => question.promptId === promptId)}
						selection={selection}
						onChange={onChange}
					/>
				) : (
					<GeoEmptyState
						title="当前筛选下没有监测问题"
						description="调整搜索词、采购角色或曝光状态后，即可查看对应的 AI 回答回放。"
					/>
				)}
			</div>
		</div>
	);
}
