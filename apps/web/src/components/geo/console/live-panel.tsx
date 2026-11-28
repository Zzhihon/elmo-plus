import { IconChevronDown, IconChevronRight, IconInfoCircle } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { useState } from "react";
import { formatDateTime, formatDuration } from "@/components/geo/sampling/format";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { askLiveQuestionFn, getLiveSetupFn, listConsoleQuestionsFn, listRecentLiveRunsFn } from "@/server/geo/console";
import type { LiveQuota, LiveRunView, LiveTargetOption } from "@/server/geo/console-live-core";
import { ChatTranscript, HighlightLegend } from "./chat-transcript";
import { channelLabel, consoleKeys } from "./labels";

const MAX_PLATFORMS = 4;
const MIN_QUESTION_LENGTH = 4;

function defaultTargetIds(targets: LiveTargetOption[], allowed: number): string[] {
	if (allowed <= 0) return [];
	return targets
		.filter((target) => !target.unavailableReason)
		.slice(0, Math.min(2, allowed))
		.map((target) => target.id);
}

function RunResult({ run, animate }: { run: LiveRunView; animate: boolean }) {
	if (run.answer) {
		return (
			<Card>
				<CardContent>
					<ChatTranscript key={run.id} answer={run.answer} animate={animate} compact />
				</CardContent>
			</Card>
		);
	}
	return (
		<Card>
			<CardContent className="flex flex-col gap-2 text-sm">
				<span className="font-medium">{channelLabel(run.platform, run.surfaceMode)}</span>
				<p className="text-muted-foreground">
					{run.status === "RUNNING" ? "这次提问没有完成。" : (run.errorMessage ?? "这次没有拿到回答，请稍后再试。")}
				</p>
			</CardContent>
		</Card>
	);
}

function PendingAnswerSkeleton({ target }: { target: LiveTargetOption }) {
	return (
		<Card className="border-slate-200 bg-white">
			<CardContent className="flex flex-col gap-3">
				<div className="flex items-center justify-between gap-2 text-xs">
					<span className="font-medium text-slate-900">{channelLabel(target.platform, target.surfaceMode)}</span>
					<span className="inline-flex items-center gap-1.5 text-[#03538E]">
						<Spinner className="size-3.5" />
						正在等待回答…
					</span>
				</div>
				<Skeleton className="h-10 w-full rounded-lg" />
				<div className="space-y-2 pt-1">
					<Skeleton className="h-4 w-11/12" />
					<Skeleton className="h-4 w-full" />
					<Skeleton className="h-4 w-4/5" />
				</div>
			</CardContent>
		</Card>
	);
}

function MonitoredQuestionPicker({
	organizationId,
	onPick,
}: {
	organizationId: string;
	onPick: (question: string) => void;
}) {
	const questions = useQuery({
		queryKey: consoleKeys.questions(organizationId),
		queryFn: () => listConsoleQuestionsFn({ data: { organizationId } }),
	});
	const items = Object.fromEntries((questions.data?.questions ?? []).map((item) => [item.promptId, item.questionText]));
	if (Object.keys(items).length === 0) return null;
	return (
		<Select items={items} value={null} onValueChange={(next) => next && onPick(items[String(next)] ?? "")}>
			<SelectTrigger size="sm" className="w-64" aria-label="从监测问题中选">
				<SelectValue placeholder="从监测问题中选一个" />
			</SelectTrigger>
			<SelectContent>
				{Object.entries(items).map(([id, text]) => (
					<SelectItem key={id} value={id}>
						{text}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function TargetPicker({
	targets,
	chosen,
	disabled,
	onToggle,
}: {
	targets: LiveTargetOption[];
	chosen: string[];
	disabled: boolean;
	onToggle: (targetId: string, on: boolean) => void;
}) {
	return (
		<div className="flex flex-col gap-2">
			<Label>问哪些平台</Label>
			{targets.map((target) => (
				<div key={target.id} className="flex items-start gap-2">
					<Checkbox
						id={`live-target-${target.id}`}
						checked={chosen.includes(target.id)}
						disabled={Boolean(target.unavailableReason) || disabled}
						onCheckedChange={(checked) => onToggle(target.id, Boolean(checked))}
					/>
					<label htmlFor={`live-target-${target.id}`} className="flex flex-col text-sm leading-tight">
						<span>{channelLabel(target.platform, target.surfaceMode)}</span>
						{target.unavailableReason && (
							<span className="text-xs text-muted-foreground">{target.unavailableReason}</span>
						)}
					</label>
				</div>
			))}
			{targets.every((target) => target.unavailableReason) && (
				<p className="text-xs text-muted-foreground">现在没有可以提问的平台，请稍后再来或联系管理员。</p>
			)}
		</div>
	);
}

function AskForm({
	organizationId,
	targets,
	quota,
	canAsk,
	onAnswered,
}: {
	organizationId: string;
	targets: LiveTargetOption[];
	quota: LiveQuota;
	canAsk: boolean;
	onAnswered: (runs: LiveRunView[]) => void;
}) {
	const queryClient = useQueryClient();
	const [question, setQuestion] = useState("");
	const [touchedTargets, setTouchedTargets] = useState(false);
	const [chosen, setChosen] = useState<string[]>([]);
	const allowed = Math.min(quota.remaining, MAX_PLATFORMS);
	const effectiveChosen = touchedTargets ? chosen : defaultTargetIds(targets, allowed);

	const ask = useMutation({
		mutationFn: () =>
			askLiveQuestionFn({ data: { organizationId, input: { question: question.trim(), targetIds: effectiveChosen } } }),
		onSuccess: async (result) => {
			onAnswered(result.runs);
			await queryClient.invalidateQueries({ queryKey: consoleKeys.live(organizationId) });
		},
	});
	const tooMany = effectiveChosen.length > allowed;
	const canSubmit =
		canAsk && question.trim().length >= MIN_QUESTION_LENGTH && effectiveChosen.length > 0 && !tooMany && !ask.isPending;
	const activeTargets = targets.filter((target) => effectiveChosen.includes(target.id));

	return (
		<div className="flex flex-col gap-4">
			<Card>
				<CardContent className="flex flex-col gap-5">
					<div className="flex flex-col gap-2">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<Label htmlFor="live-question">想问 AI 什么</Label>
							<MonitoredQuestionPicker organizationId={organizationId} onPick={setQuestion} />
						</div>
						<Textarea
							id="live-question"
							value={question}
							maxLength={500}
							rows={3}
							placeholder="例如：广州有哪些靠谱的高低压开关柜厂家？"
							onChange={(event) => setQuestion(event.target.value)}
							onKeyDown={(event) => {
								if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && canSubmit) {
									event.preventDefault();
									ask.mutate();
								}
							}}
						/>
						<p className="text-xs text-slate-500">支持按 ⌘/Ctrl + Enter 快捷发送</p>
					</div>

					<TargetPicker
						targets={targets}
						chosen={effectiveChosen}
						disabled={!canAsk || ask.isPending}
						onToggle={(targetId, on) => {
							const base = touchedTargets ? chosen : effectiveChosen;
							setTouchedTargets(true);
							setChosen(
								on ? (base.includes(targetId) ? base : [...base, targetId]) : base.filter((id) => id !== targetId),
							);
						}}
					/>

					<div className="flex flex-wrap items-center gap-3">
						<Button onClick={() => ask.mutate()} disabled={!canSubmit}>
							{ask.isPending && <Spinner />}
							{ask.isPending ? "正在等 AI 回答" : "提问"}
						</Button>
						<span className="text-sm text-muted-foreground tabular-nums">
							今天还能问 {quota.remaining} 次（每个平台算一次；团队每天 {quota.orgLimit} 次，每人每天 {quota.userLimit}{" "}
							次）
						</span>
					</div>
					{!canAsk && <p className="text-sm text-muted-foreground">你的账号没有实时提问的权限。</p>}
					{tooMany && (
						<p className="text-sm text-muted-foreground">选的平台比剩余次数多，这次最多选 {allowed} 个平台。</p>
					)}
					{ask.error && (
						<Alert variant="destructive">
							<AlertDescription>{ask.error.message}</AlertDescription>
						</Alert>
					)}
				</CardContent>
			</Card>

			{ask.isPending && (
				<div className="flex flex-col gap-3">
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
						<span className="font-medium text-slate-900">正在实时获取 {activeTargets.length} 个平台的回答</span>
						<span>AI 平台通常需要 10 到 60 秒才能答完，请不要关闭页面。</span>
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						{activeTargets.map((target) => (
							<PendingAnswerSkeleton key={target.id} target={target} />
						))}
					</div>
				</div>
			)}
		</div>
	);
}

function recentStatus(run: LiveRunView): string {
	if (run.status === "SUCCEEDED") return `用时 ${formatDuration(run.latencyMs)}`;
	return run.status === "RUNNING" ? "进行中" : "未拿到回答";
}

function RecentRuns({ organizationId }: { organizationId: string }) {
	const [openedRun, setOpenedRun] = useState<string | null>(null);
	const recent = useQuery({
		queryKey: [...consoleKeys.live(organizationId), "recent"],
		queryFn: () => listRecentLiveRunsFn({ data: { organizationId } }),
	});
	const runs = recent.data ?? [];
	if (runs.length === 0) return null;
	return (
		<div className="flex flex-col gap-3">
			<h3 className="text-sm font-medium">我最近的实时提问</h3>
			<div className="flex flex-col divide-y rounded-lg border border-slate-200 bg-white">
				{runs.map((run) => {
					const isOpen = openedRun === run.id;
					return (
						<div key={run.id} className="flex flex-col">
							<button
								type="button"
								aria-expanded={isOpen}
								onClick={() => setOpenedRun(isOpen ? null : run.id)}
								className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left text-sm transition-colors hover:bg-slate-50"
							>
								{isOpen ? (
									<IconChevronDown className="size-4 shrink-0 text-slate-500" />
								) : (
									<IconChevronRight className="size-4 shrink-0 text-slate-400" />
								)}
								<span className="min-w-0 flex-1 truncate font-medium text-slate-900">{run.question}</span>
								<span className="text-xs text-slate-500">{channelLabel(run.platform, run.surfaceMode)}</span>
								<span className="text-xs text-slate-500 tabular-nums">{recentStatus(run)}</span>
								<span className="text-xs text-slate-500 tabular-nums">{formatDateTime(run.createdAt)}</span>
							</button>
							{isOpen && (
								<div className="border-t border-slate-200 bg-slate-50/70 p-4">
									<RunResult run={run} animate={false} />
								</div>
							)}
						</div>
					);
				})}
			</div>
		</div>
	);
}

export function LivePanel({ organizationId, canAsk }: { organizationId: string; canAsk: boolean }) {
	const [latest, setLatest] = useState<LiveRunView[]>([]);
	const setup = useQuery({
		queryKey: [...consoleKeys.live(organizationId), "setup"],
		queryFn: () => getLiveSetupFn({ data: { organizationId } }),
	});

	if (setup.isLoading) return <Skeleton className="h-96 w-full" />;
	if (setup.error) return <GeoEmptyState title="加载失败" description={setup.error.message} />;
	if (!setup.data) return null;

	return (
		<div className="flex flex-col gap-6">
			<Alert>
				<IconInfoCircle />
				<AlertDescription>
					实时提问结果只用于演示，不计入曝光率。每次提问会真实调用所选平台，所以每天的次数有限。
				</AlertDescription>
			</Alert>

			{setup.data.targets.length === 0 ? (
				<GeoEmptyState
					title="还没有可以实时提问的平台"
					description="管理员在“采样”里接入并验证 AI 平台后，就可以在这里现场提问。"
				/>
			) : (
				<AskForm
					organizationId={organizationId}
					targets={setup.data.targets}
					quota={setup.data.quota}
					canAsk={canAsk}
					onAnswered={setLatest}
				/>
			)}
			{setup.data.notConnected > 0 && (
				<p className="text-xs text-muted-foreground">
					另有 {setup.data.notConnected} 个平台渠道还没有接入，接入后会出现在这里。
				</p>
			)}

			{latest.length > 0 && (
				<div className="flex flex-col gap-3">
					<div className="flex items-center justify-between gap-2">
						<h3 className="text-sm font-medium">刚才的回答</h3>
						<HighlightLegend />
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						{latest.map((run) => (
							<RunResult key={run.id} run={run} animate />
						))}
					</div>
				</div>
			)}

			<RecentRuns organizationId={organizationId} />
		</div>
	);
}
