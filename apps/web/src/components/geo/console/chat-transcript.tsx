import {
	IconExternalLink,
	IconFileText,
	IconInfoCircle,
	IconPhoto,
	IconPlayerPlay,
	IconRobot,
	IconUser,
} from "@tabler/icons-react";
import { GEO_PLATFORM_LABELS } from "@workspace/geo-domain";
import type { AnswerSegment } from "@workspace/geo-reports/evaluation";
import { Badge } from "@workspace/ui/components/badge";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { formatDateTime } from "@/components/geo/sampling/format";
import { ResponseMarkdown } from "@/components/response-markdown";
import type { ConsoleAnswer, ConsoleCitation } from "@/server/geo/console-core";
import { EvidenceLightbox } from "./evidence-lightbox";
import { outcomeParts, SURFACE_MODE_BADGE_CLASS, SURFACE_MODE_LABELS } from "./labels";
import { useTypewriter } from "./use-typewriter";

const MARK_CLASS = {
	OWN: "rounded-sm bg-[#DBEAFE] px-0.5 font-medium text-[#03538E]",
	COMPETITOR:
		"rounded-sm bg-amber-100/90 px-0.5 font-medium text-amber-900 underline decoration-amber-500/80 decoration-dashed underline-offset-2",
} as const;

function markTitle(segment: AnswerSegment, ownBrandName: string): string | undefined {
	if (segment.kind === "OWN") {
		return `我方品牌：${segment.entityName ?? ownBrandName}`;
	}
	if (segment.kind === "COMPETITOR") {
		return segment.entityName ? `竞品：${segment.entityName}` : "已监控竞品";
	}
	return undefined;
}

function AnswerText({
	text,
	segments,
	shown,
	ownBrandName,
}: {
	text: string;
	segments: AnswerSegment[];
	shown: number;
	ownBrandName: string;
}) {
	const markRanges = segments.flatMap((segment) =>
		segment.kind && segment.start < shown
			? [
					{
						start: segment.start,
						end: Math.min(segment.end, shown),
						className: MARK_CLASS[segment.kind],
						title: markTitle(segment, ownBrandName),
					},
				]
			: [],
	);
	return <ResponseMarkdown markRanges={markRanges}>{text.slice(0, shown)}</ResponseMarkdown>;
}

function TypedAnswerBubble({
	answerText,
	segments,
	ownBrandName,
	animate,
	compact,
}: {
	answerText: string;
	segments: AnswerSegment[];
	ownBrandName: string | null;
	animate: boolean;
	compact: boolean;
}) {
	const { shown, done, showAll } = useTypewriter(answerText.length, animate);
	const hasHighlights = segments.some((segment) => segment.kind !== null);
	return (
		<div
			className={cn(
				"min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 shadow-2xs",
				compact && "max-h-[28rem] overflow-y-auto",
			)}
			aria-busy={!done}
		>
			<div
				className={cn(
					"mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2",
					compact && "sticky top-0 z-10 -mx-4 -mt-3 bg-white/95 px-4 pt-2.5 backdrop-blur-xs",
				)}
			>
				<HighlightLegend ownBrandName={ownBrandName} />
				{hasHighlights && <span className="text-[11px] text-slate-400">悬停高亮查看品牌归属</span>}
			</div>
			<AnswerText text={answerText} segments={segments} shown={shown} ownBrandName={ownBrandName ?? "我方品牌"} />
			{!done && (
				<Button variant="link" size="sm" className="mt-1 h-auto px-0" onClick={showAll}>
					显示全部
				</Button>
			)}
		</div>
	);
}

export function HighlightLegend({ ownBrandName, className }: { ownBrandName?: string | null; className?: string }) {
	return (
		<div className={cn("flex flex-wrap items-center gap-2 text-xs text-slate-600", className)}>
			<span className="inline-flex items-center gap-1">
				<span className={cn(MARK_CLASS.OWN, "px-1.5 py-0.5 text-[11px] leading-none")}>
					{ownBrandName ? `${ownBrandName}（我方）` : "我方品牌"}
				</span>
			</span>
			<span className="inline-flex items-center gap-1">
				<span className={cn(MARK_CLASS.COMPETITOR, "px-1.5 py-0.5 text-[11px] leading-none")}>已监控竞品</span>
			</span>
		</div>
	);
}

function outcomeTone(answer: ConsoleAnswer): string {
	const { brandMentioned, recommendation, competitorsMentioned } = answer.outcome;
	if (!brandMentioned) {
		return competitorsMentioned.length > 0
			? "border-amber-200 border-l-amber-500 bg-amber-50/70 text-amber-900"
			: "border-slate-200 border-l-slate-400 bg-slate-50 text-slate-700";
	}
	if (recommendation === "NEGATIVE") {
		return "border-rose-200 border-l-rose-600 bg-rose-50/70 text-rose-900";
	}
	if (recommendation === "RECOMMENDED") {
		return "border-emerald-200 border-l-emerald-600 bg-emerald-50/70 text-emerald-900";
	}
	return "border-[#B9DDFB] border-l-[#0183E4] bg-[#EBF5FF]/70 text-[#03538E]";
}

function OutcomeStrip({
	answer,
	evidenceImageUrl,
	evidenceFileUrl,
	onOpenEvidence,
}: {
	answer: ConsoleAnswer;
	evidenceImageUrl: string | null;
	evidenceFileUrl: string | null;
	onOpenEvidence: () => void;
}) {
	const brandName = answer.ownBrandName ?? "你的品牌";
	const parts = outcomeParts(answer.outcome, brandName);
	const citedOwn = answer.citations.some((citation) => citation.owner === "OWN");
	const competitors = answer.outcome.competitorsMentioned;

	return (
		<div
			className={cn(
				"flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-4 px-3.5 py-2.5",
				outcomeTone(answer),
			)}
		>
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="text-sm font-medium">
					{parts.join(" · ")}
					{citedOwn && " · 引用了你的官网"}
				</p>
				{answer.outcome.brandMentioned && competitors.length > 0 && (
					<p className="text-xs opacity-80">同时提到竞品：{competitors.join("、")}</p>
				)}
			</div>

			{evidenceImageUrl ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onOpenEvidence}
					className="shrink-0 border-[#B9DDFB] bg-white text-[#03538E] hover:bg-[#EBF5FF] hover:text-[#03538E]"
				>
					<IconPhoto className="size-4" />
					查看实测截图
				</Button>
			) : evidenceFileUrl ? (
				<a
					href={evidenceFileUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 bg-white")}
				>
					<IconFileText className="size-4" />
					下载留证文件
				</a>
			) : answer.evidence.kind === "url" && answer.evidence.externalUrl ? (
				<a
					href={answer.evidence.externalUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 bg-white")}
				>
					<IconExternalLink className="size-4" />
					查看外部留证
				</a>
			) : answer.surfaceMode === "MODEL_API" && answer.evidence.kind === "none" ? (
				<span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-normal text-amber-800">
					<IconInfoCircle className="size-3.5" />
					模型接口采样（无产品端截图）
				</span>
			) : null}
		</div>
	);
}

const CITATIONS_SHOWN = 8;

/** Our own and competitors' pages first: those are what a reader looks for in a long source list. */
function citationRank(citation: ConsoleCitation): number {
	return citation.owner === "OWN" ? 0 : citation.owner === "COMPETITOR" ? 1 : 2;
}

function CitationList({ citations }: { citations: ConsoleCitation[] }) {
	const [expanded, setExpanded] = useState(false);
	if (citations.length === 0) {
		return <p className="text-xs text-muted-foreground">这次回答没有列出引用来源。</p>;
	}
	const ordered = [...citations].sort((a, b) => citationRank(a) - citationRank(b) || a.ordinal - b.ordinal);
	const shown = expanded ? ordered : ordered.slice(0, CITATIONS_SHOWN);
	return (
		<ol className="flex flex-col gap-1.5">
			{shown.map((citation) => (
				<li key={citation.ordinal} className="flex items-start gap-2 text-sm">
					<span className="w-5 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
						{citation.ordinal}.
					</span>
					<div className="min-w-0 flex-1">
						<a
							href={citation.url}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex max-w-full items-center gap-1 text-slate-900 hover:text-[#0183E4] hover:underline"
						>
							<span className="truncate">{citation.title || citation.host || citation.url}</span>
							<IconExternalLink className="size-3 shrink-0 text-muted-foreground" />
						</a>
						{citation.title && citation.host && (
							<span className="block truncate text-xs text-muted-foreground">{citation.host}</span>
						)}
					</div>
					{citation.owner === "OWN" && (
						<Badge variant="outline" className="shrink-0 border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]">
							引用了你的官网
						</Badge>
					)}
					{citation.owner === "COMPETITOR" && (
						<Badge variant="outline" className="shrink-0 border-amber-200 bg-amber-50 text-amber-900">
							竞品网站{citation.ownerName ? `：${citation.ownerName}` : ""}
						</Badge>
					)}
				</li>
			))}
			{ordered.length > CITATIONS_SHOWN && (
				<li>
					<Button variant="link" size="sm" className="h-auto px-0" onClick={() => setExpanded(!expanded)}>
						{expanded ? "收起" : `展开全部 ${ordered.length} 个来源`}
					</Button>
				</li>
			)}
		</ol>
	);
}

function EvidenceThumbnailCard({
	imageUrl,
	answer,
	onOpen,
}: {
	imageUrl: string;
	answer: ConsoleAnswer;
	onOpen: () => void;
}) {
	const [thumbError, setThumbError] = useState(false);
	return (
		<button
			type="button"
			onClick={onOpen}
			className="group flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-[#93C5FD] hover:bg-[#EBF5FF]/40"
		>
			<span className="flex items-center gap-1.5 text-xs font-medium text-[#03538E]">
				<IconPhoto className="size-3.5 shrink-0" />
				原始产品端截图留证 · 点击放大
			</span>
			<div className="relative h-28 w-full overflow-hidden rounded border border-slate-200 bg-white">
				{thumbError ? (
					<div className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-500">
						缩略图暂不可用，点击打开查看
					</div>
				) : (
					<img
						src={imageUrl}
						alt={`${GEO_PLATFORM_LABELS[answer.platform]}产品端实测截图`}
						loading="lazy"
						onError={() => setThumbError(true)}
						className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
					/>
				)}
			</div>
			<span className="truncate text-[11px] text-slate-500 tabular-nums">
				{GEO_PLATFORM_LABELS[answer.platform]} · {formatDateTime(answer.sampledAt)}
			</span>
		</button>
	);
}

/**
 * The buyer's question and the AI's answer as a chat, with the verdict strip pinned
 * above the dialogue so a reader sees the outcome immediately without waiting on typing.
 */
export function ChatTranscript({
	answer,
	animate,
	compact = false,
	orgSlug,
}: {
	answer: ConsoleAnswer;
	animate?: boolean;
	compact?: boolean;
	orgSlug?: string;
}) {
	const initialAnimate = animate ?? answer.source === "live";
	const [typingEnabled, setTypingEnabled] = useState(initialAnimate);
	const [replayNonce, setReplayNonce] = useState(0);
	const [lightboxOpen, setLightboxOpen] = useState(false);

	const observationEvidenceUrl =
		answer.source === "replay" && orgSlug
			? `/api/geo/${encodeURIComponent(orgSlug)}/observations/${encodeURIComponent(answer.id)}/evidence`
			: null;
	const evidenceImageUrl = answer.evidence.kind === "image" ? observationEvidenceUrl : null;
	const evidenceFileUrl = answer.evidence.kind === "file" ? observationEvidenceUrl : null;

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
				<div className="flex flex-wrap items-center gap-2">
					<span className="font-semibold text-slate-900">{GEO_PLATFORM_LABELS[answer.platform]}</span>
					<Badge variant="outline" className={SURFACE_MODE_BADGE_CLASS[answer.surfaceMode]}>
						{SURFACE_MODE_LABELS[answer.surfaceMode]}
					</Badge>
				</div>
				<div className="flex items-center gap-2">
					<span className="tabular-nums">
						{answer.source === "live" ? "实时提问于" : "采样于"} {formatDateTime(answer.sampledAt)}
					</span>
					{answer.source === "replay" && !compact && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-6 px-2 text-xs text-slate-500 hover:text-slate-900"
							onClick={() => {
								setTypingEnabled(true);
								setReplayNonce((count) => count + 1);
							}}
						>
							<IconPlayerPlay className="size-3.5" />
							重播打字效果
						</Button>
					)}
				</div>
			</div>

			<OutcomeStrip
				answer={answer}
				evidenceImageUrl={evidenceImageUrl}
				evidenceFileUrl={evidenceFileUrl}
				onOpenEvidence={() => setLightboxOpen(true)}
			/>

			<div className="flex items-start justify-end gap-2">
				<div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0183E4] px-4 py-2.5 text-sm text-white">
					{answer.buyerRoleTitle && <p className="mb-1 text-xs opacity-85">{answer.buyerRoleTitle}提问</p>}
					<p className="whitespace-pre-wrap">{answer.questionText}</p>
				</div>
				<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
					<IconUser className="size-4" />
				</span>
			</div>

			<div className="flex items-start gap-2">
				<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
					<IconRobot className="size-4" />
				</span>
				<TypedAnswerBubble
					key={replayNonce}
					answerText={answer.answerText}
					segments={answer.segments}
					ownBrandName={answer.ownBrandName}
					animate={typingEnabled}
					compact={compact}
				/>
			</div>

			<div className={cn("grid gap-4", evidenceImageUrl && !compact && "md:grid-cols-[1fr_14.5rem] md:items-start")}>
				<div className="flex min-w-0 flex-col gap-2">
					<p className="text-xs font-medium text-slate-500">
						引用来源{answer.citations.length > 0 ? `（${answer.citations.length} 条）` : ""}
					</p>
					<CitationList citations={answer.citations} />
				</div>

				{evidenceImageUrl && !compact && (
					<EvidenceThumbnailCard imageUrl={evidenceImageUrl} answer={answer} onOpen={() => setLightboxOpen(true)} />
				)}
			</div>

			{evidenceImageUrl && (
				<EvidenceLightbox
					open={lightboxOpen}
					onOpenChange={setLightboxOpen}
					imageUrl={evidenceImageUrl}
					platform={answer.platform}
					surfaceMode={answer.surfaceMode}
					sampledAt={answer.sampledAt}
					questionText={answer.questionText}
				/>
			)}
		</div>
	);
}
