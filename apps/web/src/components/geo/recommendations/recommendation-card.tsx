import { IconChevronDown, IconExternalLink, IconMessages } from "@tabler/icons-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GEO_PLATFORM_LABELS, GEO_SURFACE_MODE_LABELS } from "@workspace/geo-domain";
import { GEO_CITED_CONTENT_TYPE_LABELS } from "@workspace/geo-reports/recommendations/labels";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@workspace/ui/components/collapsible";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import { errorMessage } from "@/components/geo/site-pages/site-labels";
import {
	convertRecommendationFn,
	dismissRecommendationFn,
	restoreRecommendationFn,
} from "@/server/geo/recommendations";
import type { RecommendationItem } from "@/server/geo/recommendations-core";
import {
	PRIORITY_ACCENT_BORDER,
	RECOMMENDATION_TAB_LABELS,
	RecommendationPriorityBadge,
	recommendationKeys,
} from "./labels";

const SAMPLE_LINKS = 6;

function truncate(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

function evidenceCountsLabel(item: RecommendationItem): string {
	const { evidence } = item;
	const parts: string[] = [];
	if (evidence.lostQuestions && evidence.lostQuestions.length > 0) {
		parts.push(`${evidence.lostQuestions.length} 个失分问题`);
	}
	if (evidence.citedPages && evidence.citedPages.length > 0) {
		parts.push(`${evidence.citedPages.length} 个引用网页`);
	}
	if (evidence.pages && evidence.pages.length > 0) {
		parts.push(`${evidence.pages.length} 个涉及页面`);
	}
	if (evidence.claims && evidence.claims.length > 0) {
		parts.push(`${evidence.claims.length} 条原话`);
	}
	if (parts.length === 0 && evidence.observationIds && evidence.observationIds.length > 0) {
		parts.push(`${evidence.observationIds.length} 条回答证据`);
	}
	return parts.length > 0 ? `查看依据 · ${parts.join(" · ")}` : "查看依据";
}

function ExternalLink({ url, label }: { url: string; label?: string | null }) {
	return (
		<a
			href={url}
			target="_blank"
			rel="noopener noreferrer"
			className="inline-flex max-w-full items-center gap-1 truncate text-[#0183E4] underline-offset-2 hover:text-[#03538E] hover:underline"
		>
			<span className="truncate">{label || url}</span>
			<IconExternalLink className="size-3 shrink-0" />
		</a>
	);
}

function EvidenceBlock({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="flex flex-col gap-1.5">
			<p className="text-xs font-medium text-slate-500">{title}</p>
			{children}
		</div>
	);
}

function buildObservationHints(evidence: RecommendationItem["evidence"]): Map<string, string> {
	const map = new Map<string, string>();
	for (const question of evidence.lostQuestions ?? []) {
		const hint = `${GEO_PLATFORM_LABELS[question.platform]} · ${truncate(question.questionText, 18)}`;
		for (const obsId of question.observationIds) {
			if (!map.has(obsId)) map.set(obsId, hint);
		}
	}
	for (const claim of evidence.claims ?? []) {
		if (!map.has(claim.observationId)) {
			map.set(claim.observationId, `原话 · ${truncate(claim.claimText, 16)}`);
		}
	}
	return map;
}

function Evidence({ item, orgSlug }: { item: RecommendationItem; orgSlug: string }) {
	const evidence = item.evidence;
	const competitorName = new Map((evidence.competitors ?? []).map((entry) => [entry.entityId, entry.name]));
	const sampleIds = (evidence.observationIds ?? []).slice(0, SAMPLE_LINKS);
	const observationHints = useMemo(() => buildObservationHints(evidence), [evidence]);

	return (
		<div className="flex flex-col gap-4 rounded-md border border-slate-200/80 bg-slate-50/80 p-4 text-sm">
			{evidence.lostQuestions && evidence.lostQuestions.length > 0 && (
				<EvidenceBlock title={`没有提到我们的问题（${evidence.lostQuestions.length}）`}>
					<ul className="flex flex-col gap-1.5">
						{evidence.lostQuestions.slice(0, 20).map((question) => (
							<li key={`${question.promptId}-${question.platform}-${question.surfaceMode}`} className="leading-relaxed">
								<span className="text-slate-900">{question.questionText}</span>
								<span className="text-slate-500">
									{" · "}
									{GEO_PLATFORM_LABELS[question.platform]}（{GEO_SURFACE_MODE_LABELS[question.surfaceMode]}）
									{question.buyerRole ? ` · ${question.buyerRole}` : ""}
								</span>
								{question.competitorIds.length > 0 && (
									<span className="ml-1.5 inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs text-amber-900">
										提到了{question.competitorIds.map((id) => competitorName.get(id) ?? "竞品").join("、")}
									</span>
								)}
							</li>
						))}
					</ul>
				</EvidenceBlock>
			)}
			{evidence.citedPages && evidence.citedPages.length > 0 && (
				<EvidenceBlock title={`AI 引用的网页（${evidence.citedPages.length}）`}>
					<ul className="flex flex-col gap-1.5">
						{evidence.citedPages.map((page) => (
							<li key={page.url} className="flex min-w-0 items-center gap-2">
								<span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-600">
									{GEO_CITED_CONTENT_TYPE_LABELS[page.contentType]}
								</span>
								<ExternalLink url={page.url} label={page.title} />
							</li>
						))}
					</ul>
				</EvidenceBlock>
			)}
			{evidence.siteHas && (
				<EvidenceBlock title="官网现有内容">
					{evidence.siteHas.count === 0 ? (
						<p className="text-slate-500">没有找到相关页面。</p>
					) : (
						<ul className="flex flex-col gap-1">
							{evidence.siteHas.examples.map((example) => (
								<li key={`${example.title}-${example.url}`}>
									{example.url ? <ExternalLink url={example.url} label={example.title} /> : example.title}
								</li>
							))}
						</ul>
					)}
				</EvidenceBlock>
			)}
			{evidence.pages && evidence.pages.length > 0 && (
				<EvidenceBlock title={`涉及的页面（${evidence.pages.length}）`}>
					<ul className="flex flex-col gap-1">
						{evidence.pages.map((page) =>
							page.url ? (
								<li key={page.url}>
									<ExternalLink url={page.url} />
								</li>
							) : (
								<li key="site" className="text-slate-500">
									整个网站
								</li>
							),
						)}
					</ul>
				</EvidenceBlock>
			)}
			{evidence.claims && evidence.claims.length > 0 && (
				<EvidenceBlock title={`AI 的原话（${evidence.claims.length}）`}>
					<ul className="flex flex-col gap-1.5">
						{evidence.claims.map((claim) => (
							<li
								key={claim.id}
								className="rounded border border-rose-200/80 bg-rose-50/50 px-2.5 py-1.5 text-slate-800"
							>
								“{claim.claimText}”
							</li>
						))}
					</ul>
				</EvidenceBlock>
			)}
			{sampleIds.length > 0 && (
				<EvidenceBlock title="查看 AI 回答原文">
					<div className="flex flex-wrap gap-2">
						{sampleIds.map((observationId, index) => {
							const label = observationHints.get(observationId) ?? `原文证据 #${index + 1}`;
							return (
								<Link
									key={observationId}
									to="/app/org/$org/geo/console"
									params={{ org: orgSlug }}
									search={{ observationId }}
									className="inline-flex max-w-xs items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#B9DDFB] hover:bg-[#EBF5FF] hover:text-[#03538E]"
								>
									<IconMessages className="size-3.5 shrink-0 text-[#0183E4]" />
									<span className="truncate">{label}</span>
								</Link>
							);
						})}
					</div>
				</EvidenceBlock>
			)}
		</div>
	);
}

function Actions({
	item,
	organizationId,
	orgSlug,
}: {
	item: RecommendationItem;
	organizationId: string;
	orgSlug: string;
}) {
	const viewer = useGeoViewer();
	const queryClient = useQueryClient();
	const invalidate = () => queryClient.invalidateQueries({ queryKey: recommendationKeys.all(organizationId) });
	const input = { organizationId, input: { recommendationId: item.id } };
	const convert = useMutation({ mutationFn: () => convertRecommendationFn({ data: input }), onSuccess: invalidate });
	const dismiss = useMutation({ mutationFn: () => dismissRecommendationFn({ data: input }), onSuccess: invalidate });
	const restore = useMutation({ mutationFn: () => restoreRecommendationFn({ data: input }), onSuccess: invalidate });
	const error = convert.error ?? dismiss.error ?? restore.error;
	const busy = convert.isPending || dismiss.isPending || restore.isPending;

	if (item.status === "CONVERTED" && item.taskId) {
		return (
			<Link
				to="/app/org/$org/geo/tasks/$id"
				params={{ org: orgSlug, id: item.taskId }}
				className="inline-flex max-w-xs items-center gap-1 truncate rounded-md border border-[#B9DDFB] bg-[#EBF5FF] px-2.5 py-1 text-xs font-medium text-[#03538E] transition-colors hover:bg-[#DBEAFE]"
			>
				<span className="truncate">已转工单{item.taskTitle ? `：${item.taskTitle}` : ""}</span>
			</Link>
		);
	}
	if (!viewer.can("recommendation.triage")) return null;
	return (
		<div className="flex flex-wrap items-center gap-2">
			{item.status === "OPEN" && viewer.can("task.create") && (
				<Button
					size="sm"
					className="bg-[#0183E4] text-white hover:bg-[#0170C4]"
					onClick={() => convert.mutate()}
					disabled={busy}
				>
					转为工单
				</Button>
			)}
			{item.status === "OPEN" && (
				<Button size="sm" variant="ghost" onClick={() => dismiss.mutate()} disabled={busy}>
					忽略
				</Button>
			)}
			{item.status === "DISMISSED" && (
				<Button size="sm" variant="outline" onClick={() => restore.mutate()} disabled={busy}>
					恢复
				</Button>
			)}
			{error && <span className="text-xs text-rose-700">{errorMessage(error)}</span>}
		</div>
	);
}

export function RecommendationCard({
	item,
	organizationId,
	orgSlug,
	highlighted = false,
	showCategory = false,
}: {
	item: RecommendationItem;
	organizationId: string;
	orgSlug: string;
	highlighted?: boolean;
	showCategory?: boolean;
}) {
	const cardRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(highlighted);

	useEffect(() => {
		if (!highlighted) return;
		setOpen(true);
		cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
	}, [highlighted]);

	return (
		<div
			ref={cardRef}
			className={cn(
				"flex flex-col gap-3 rounded-lg border border-slate-200 border-l-[3px] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow",
				PRIORITY_ACCENT_BORDER[item.priority],
				highlighted && "bg-[#EBF5FF]/20 ring-2 ring-[#0183E4]/60",
				item.status === "DISMISSED" && "opacity-75",
			)}
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<div className="flex flex-wrap items-center gap-2">
						<RecommendationPriorityBadge priority={item.priority} />
						{showCategory && (
							<Badge variant="outline" className="border-slate-200 bg-slate-50 font-normal text-slate-600">
								{RECOMMENDATION_TAB_LABELS[item.kind]}
							</Badge>
						)}
						{item.status === "DISMISSED" && (
							<Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-500">
								已忽略
							</Badge>
						)}
						<p className="font-semibold text-slate-900">{item.title}</p>
					</div>
					<p className="text-sm leading-relaxed text-slate-600">{item.summary}</p>
				</div>
				<Actions item={item} organizationId={organizationId} orgSlug={orgSlug} />
			</div>

			{item.evidence.action && (
				<div className="flex items-start gap-2 rounded-md border border-[#B9DDFB] bg-[#EBF5FF]/60 px-3 py-2 text-sm text-slate-900">
					<span className="mt-0.5 shrink-0 rounded bg-[#0183E4] px-1.5 py-0.5 text-[11px] leading-none font-medium text-white">
						建议动作
					</span>
					<p className="leading-relaxed">{item.evidence.action}</p>
				</div>
			)}

			<Collapsible open={open} onOpenChange={setOpen}>
				<CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[#03538E]">
					<IconChevronDown className="size-4 transition-transform group-data-[panel-open]:rotate-180" />
					<span className="tabular-nums">{evidenceCountsLabel(item)}</span>
				</CollapsibleTrigger>
				<CollapsibleContent className="pt-3">
					<Evidence item={item} orgSlug={orgSlug} />
				</CollapsibleContent>
			</Collapsible>
		</div>
	);
}
