import { IconFlame, IconSparkles } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GEO_PLATFORM_LABELS } from "@workspace/geo-domain";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { geoErrorMessage } from "@/components/geo/brands/format";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import {
	acceptCompetitorCandidateFn,
	dismissCompetitorCandidateFn,
	listCompetitorsFn,
	startCompetitorDiscoveryFn,
} from "@/server/geo/competitors";
import type { GeoCompetitorCandidateView, GeoCompetitorsView } from "@/server/geo/competitors-core";

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightCandidateMentions(text: string, terms: readonly string[]): ReactNode {
	const uniqueTerms = [...new Set(terms.map((t) => t.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
	if (uniqueTerms.length === 0) return text;
	const matcher = new RegExp(`(${uniqueTerms.map(escapeRegExp).join("|")})`, "gi");
	const parts = text.split(matcher);
	if (parts.length === 1) return text;
	return parts.map((part, index) => {
		const isMatch = uniqueTerms.some((term) => term.toLowerCase() === part.toLowerCase());
		return isMatch ? (
			<mark key={`${index}-${part}`} className="rounded bg-amber-100 px-0.5 font-medium text-amber-900">
				{part}
			</mark>
		) : (
			<span key={`${index}-${part}`}>{part}</span>
		);
	});
}

function TrackedCompetitorsSection({
	competitors,
	canManageBrands,
	orgSlug,
}: {
	competitors: GeoCompetitorsView["competitors"];
	canManageBrands: boolean;
	orgSlug: string;
}) {
	return (
		<section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-sm font-semibold text-slate-900 tabular-nums">正在对比的竞品（{competitors.length} 家）</h2>
				{canManageBrands && (
					<Link
						to="/app/org/$org/geo/brands"
						params={{ org: orgSlug }}
						className="text-xs font-medium text-[#0183E4] hover:text-[#03538E] hover:underline"
					>
						去品牌词典管理 →
					</Link>
				)}
			</div>
			{competitors.length === 0 ? (
				<p className="text-sm text-slate-500">还没有竞品。可以从下方 AI 发现的公司中挑选。</p>
			) : (
				<div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
					{competitors.map((competitor) => (
						<div
							key={competitor.id}
							className="flex items-start justify-between gap-2 rounded-md border border-slate-200/90 bg-slate-50/50 px-3 py-2.5"
						>
							<div className="flex min-w-0 flex-col gap-0.5">
								<div className="flex items-center gap-2">
									<span className="size-2 shrink-0 rounded-full bg-amber-500" />
									<span className="truncate text-sm font-medium text-slate-900">{competitor.name}</span>
								</div>
								{competitor.aliases.length > 0 && (
									<span className="truncate pl-4 text-xs text-slate-500">
										别名：{competitor.aliases.slice(0, 3).join("、")}
										{competitor.aliases.length > 3 ? ` 等 ${competitor.aliases.length} 个` : ""}
									</span>
								)}
							</div>
							<span className="shrink-0 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
								对比中
							</span>
						</div>
					))}
				</div>
			)}
		</section>
	);
}

function DiscoveryControl({
	askFirst,
	llmApproved,
	pending,
	onModeChange,
	onStart,
}: {
	askFirst: boolean;
	llmApproved: boolean;
	pending: boolean;
	onModeChange: (sampleFirst: boolean) => void;
	onStart: () => void;
}) {
	return (
		<div className="flex flex-col gap-3 border-t border-slate-100 pt-3">
			<div className="grid gap-2.5 md:grid-cols-2">
				<button
					type="button"
					onClick={() => onModeChange(false)}
					className={cn(
						"flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-left transition-colors",
						!askFirst
							? "border-[#0183E4] bg-[#EBF5FF]/50"
							: "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70",
					)}
				>
					<div className="flex items-center justify-between gap-2">
						<span className={cn("text-sm font-medium", !askFirst ? "text-[#03538E]" : "text-slate-900")}>
							基于现有回答快速分析
						</span>
						<span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
							推荐 · 约 1 分钟
						</span>
					</div>
					<span className="text-xs text-slate-500">直接分析近期已采集的 AI 回答，快速找出高频出现的同行品牌。</span>
				</button>
				<button
					type="button"
					onClick={() => onModeChange(true)}
					className={cn(
						"flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-left transition-colors",
						askFirst
							? "border-amber-400 bg-amber-50/60"
							: "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70",
					)}
				>
					<div className="flex items-center justify-between gap-2">
						<span className={cn("text-sm font-medium", askFirst ? "text-amber-900" : "text-slate-900")}>
							先重新采样再分析
						</span>
						<span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
							耗时较长 · 约 30 分钟
						</span>
					</div>
					<span className="text-xs text-slate-500">先向各可用 AI 平台发一轮行业发现问题，收齐回答后再识别竞品。</span>
				</button>
			</div>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="text-xs text-slate-500">
					{askFirst
						? "将创建一轮新的发现采样任务，完成后自动汇总候选竞品。"
						: "不会额外触发采样，仅基于已有有效回答分析。"}
				</span>
				<Button
					size="sm"
					className="bg-[#0183E4] text-white hover:bg-[#0170C4]"
					onClick={onStart}
					disabled={!llmApproved || pending}
				>
					<IconSparkles className="size-4" />
					{pending ? "正在开始…" : askFirst ? "重新采样并发现竞品" : "快速发现竞品"}
				</Button>
			</div>
		</div>
	);
}

function CandidateCard({
	candidate,
	canDecide,
	busy,
	onAccept,
	onDismiss,
}: {
	candidate: GeoCompetitorCandidateView;
	canDecide: boolean;
	busy: boolean;
	onAccept: () => void;
	onDismiss: () => void;
}) {
	const platforms = candidate.platforms.map((platform) => GEO_PLATFORM_LABELS[platform]).join("、");
	const highlightTerms = [candidate.name, ...candidate.aliases];
	return (
		<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
			<CardHeader className="pb-3">
				<div className="flex items-start justify-between gap-2">
					<CardTitle className="text-base text-slate-900">{candidate.name}</CardTitle>
					<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 tabular-nums">
						<IconFlame className="size-3.5 text-amber-600" />
						被提 {candidate.mentionCount} 次
					</span>
				</div>
				<CardDescription className="tabular-nums">
					出现在 {candidate.observationCount} 条 AI 回答里{platforms && `（${platforms}）`}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				{candidate.quotes.slice(0, 2).map((quote) => (
					<figure
						key={quote.observationId}
						className="rounded-md border border-slate-200/80 bg-slate-50/70 p-3 text-sm"
					>
						<blockquote className="leading-relaxed text-slate-800">
							{highlightCandidateMentions(quote.quote, highlightTerms)}
						</blockquote>
						<figcaption className="mt-1.5 text-xs text-slate-500">
							{GEO_PLATFORM_LABELS[quote.platform]} · 问：“{quote.question}”
						</figcaption>
					</figure>
				))}
				{canDecide && (
					<div className="flex gap-2 pt-1">
						<Button size="sm" className="bg-[#0183E4] text-white hover:bg-[#0170C4]" onClick={onAccept} disabled={busy}>
							加入对比
						</Button>
						<Button size="sm" variant="outline" onClick={onDismiss} disabled={busy}>
							不是竞品
						</Button>
					</div>
				)}
			</CardContent>
		</Card>
	);
}

export function CompetitorsPanel({ organizationId }: { organizationId: string }) {
	const organization = useGeoOrganization();
	const viewer = useGeoViewer();
	const canDecide = viewer.can("competitor.decide");
	const canDiscover = viewer.can("competitor.discover");
	const canManageBrands = viewer.can("brand.manage");
	const queryClient = useQueryClient();
	const queryKey = ["geo-competitors", organizationId];
	const competitorsQuery = useQuery({ queryKey, queryFn: () => listCompetitorsFn({ data: { organizationId } }) });
	const [askFirst, setAskFirst] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);

	const refresh = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey }),
			queryClient.invalidateQueries({ queryKey: ["geo-brands", organizationId] }),
		]);

	const discover = useMutation({
		mutationFn: () => startCompetitorDiscoveryFn({ data: { organizationId, sampleFirst: askFirst } }),
		onSuccess: (result) =>
			setNotice(
				!result.queued
					? "上一次分析还在进行中，完成后会自动出现在下方。"
					: result.sampledBatchId
						? "已开始向各 AI 平台提问，回答收齐后会自动分析，通常需要几十分钟。"
						: "已开始分析最近的 AI 回答，几分钟后刷新即可看到结果。",
			),
	});
	const decide = useMutation({
		mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
			const data = { organizationId, candidateId: id };
			if (accept) await acceptCompetitorCandidateFn({ data });
			else await dismissCompetitorCandidateFn({ data });
		},
		onSuccess: refresh,
	});

	if (competitorsQuery.isPending) return <Skeleton className="h-96 w-full" />;
	if (competitorsQuery.isError || !competitorsQuery.data) {
		return (
			<Alert variant="destructive">
				<AlertDescription>{geoErrorMessage(competitorsQuery.error)}</AlertDescription>
			</Alert>
		);
	}
	const { competitors, candidates, dismissedCount, llmApproved } = competitorsQuery.data;
	const error = discover.error ?? decide.error;

	return (
		<div className="flex flex-col gap-6">
			<TrackedCompetitorsSection
				competitors={competitors}
				canManageBrands={canManageBrands}
				orgSlug={organization.slug}
			/>

			<section className="flex flex-col gap-4">
				<div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<div>
						<h2 className="text-sm font-semibold text-slate-900">
							AI 回答中提到的其他公司
							{candidates.length > 0 && (
								<span className="ml-1.5 font-normal text-slate-500 tabular-nums">
									（待确认 {candidates.length} 家）
								</span>
							)}
						</h2>
						<p className="mt-0.5 text-sm text-slate-500">
							这些公司出现在 AI 平台回答采购问题时的推荐里，确认是竞品后即可加入对比。
							{dismissedCount > 0 && ` 已排除 ${dismissedCount} 家。`}
						</p>
					</div>

					{canDiscover && (
						<DiscoveryControl
							askFirst={askFirst}
							llmApproved={llmApproved}
							pending={discover.isPending}
							onModeChange={setAskFirst}
							onStart={() => discover.mutate()}
						/>
					)}
				</div>

				{canDiscover && !llmApproved && (
					<Alert className="border-amber-200 bg-amber-50/70 text-amber-900">
						<AlertDescription>需要管理员先在设置中允许使用大模型，才能自动发现竞品。</AlertDescription>
					</Alert>
				)}
				{notice && (
					<Alert className="border-[#B9DDFB] bg-[#EBF5FF]/50 text-[#03538E]">
						<AlertDescription>{notice}</AlertDescription>
					</Alert>
				)}
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{geoErrorMessage(error)}</AlertDescription>
					</Alert>
				)}

				{candidates.length === 0 ? (
					<GeoEmptyState
						title="暂时没有新发现的公司"
						description={
							canDiscover
								? "点击上方“快速发现竞品”开始从近期回答中识别同行。"
								: "我们会定期分析 AI 回答，有新发现时会显示在这里。"
						}
					/>
				) : (
					<div className="grid gap-4 lg:grid-cols-2">
						{candidates.map((candidate) => (
							<CandidateCard
								key={candidate.id}
								candidate={candidate}
								canDecide={canDecide}
								busy={decide.isPending}
								onAccept={() => decide.mutate({ id: candidate.id, accept: true })}
								onDismiss={() => decide.mutate({ id: candidate.id, accept: false })}
							/>
						))}
					</div>
				)}
			</section>
		</div>
	);
}
