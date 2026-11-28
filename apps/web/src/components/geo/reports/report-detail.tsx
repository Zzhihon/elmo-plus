import {
	IconAlertTriangle,
	IconArrowLeft,
	IconChevronDown,
	IconDownload,
	IconExternalLink,
	IconHistory,
	IconShieldCheck,
} from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cellLabel, type ReportSnapshot } from "@workspace/geo-reports";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@workspace/ui/components/collapsible";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { GeoCellMetricsCard } from "@/components/geo/insights/cell-metrics";
import { GeoTrendChart } from "@/components/geo/insights/trend-chart";
import { formatDateTime } from "@/components/geo/sampling/format";
import { useGeoOrganization } from "@/components/geo/sampling/use-geo-organization";
import { GeoNoDataNotice } from "@/components/geo/shell/notices";
import { GeoTaskStateBadge } from "@/components/geo/shell/status-badge";
import { useGeoViewer } from "@/components/geo/shell/use-geo-viewer";
import { errorMessage } from "@/components/geo/tasks/labels";
import { getReportFn, retryReportFn, reviewReportFn } from "@/server/geo/reports";
import { GeoReportStatusBadges, reportKeys } from "./report-list";

type ReportData = Awaited<ReturnType<typeof getReportFn>>;

function Bullets({ items, emptyText = "暂无内容。" }: { items: readonly string[]; emptyText?: string }) {
	if (items.length === 0) return <p className="text-sm text-slate-500">{emptyText}</p>;
	return (
		<ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-slate-700">
			{items.map((item) => (
				<li key={item}>{item}</li>
			))}
		</ul>
	);
}

function CollapsibleAppendix({
	title,
	summary,
	icon,
	children,
}: {
	title: string;
	summary?: string;
	icon?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Collapsible
			defaultOpen={false}
			className="rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
		>
			<CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50/70">
				<div className="flex min-w-0 flex-wrap items-center gap-2">
					{icon}
					<span className="text-sm font-semibold text-slate-900">{title}</span>
					{summary && <span className="text-xs text-slate-500 tabular-nums">{summary}</span>}
				</div>
				<IconChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-data-[panel-open]:rotate-180" />
			</CollapsibleTrigger>
			<CollapsibleContent className="border-t border-slate-100 px-5 py-4">{children}</CollapsibleContent>
		</Collapsible>
	);
}

function ReviewDialog({
	reportId,
	decision,
	onClose,
}: {
	reportId: string;
	decision: "APPROVE" | "REJECT";
	onClose: () => void;
}) {
	const organization = useGeoOrganization();
	const queryClient = useQueryClient();
	const [note, setNote] = useState("");
	const review = useMutation({
		mutationFn: () =>
			reviewReportFn({
				data: { organizationId: organization.id, reportId, input: { decision, note: note.trim() || undefined } },
			}),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: reportKeys.all(organization.id) });
			onClose();
		},
	});
	const rejecting = decision === "REJECT";
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{rejecting ? "驳回报告" : "审核通过报告"}</DialogTitle>
					<DialogDescription>审核结论写入审计日志；报告内容是生成时的快照，不会因此改变。</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="report-review-note">{rejecting ? "驳回意见（必填）" : "审核意见（可选）"}</Label>
					<Textarea id="report-review-note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
				</div>
				{review.error && (
					<Alert variant="destructive">
						<AlertDescription>{errorMessage(review.error)}</AlertDescription>
					</Alert>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						取消
					</Button>
					<Button
						variant={rejecting ? "destructive" : "default"}
						disabled={review.isPending || (rejecting && note.trim().length < 2)}
						onClick={() => review.mutate()}
					>
						{rejecting ? "驳回" : "通过"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function SnapshotBody({ snapshot }: { snapshot: ReportSnapshot }) {
	const organization = useGeoOrganization();
	const promptSet = snapshot.conditions.promptSet;
	const from = snapshot.period.start;
	const filterOf = (path: string) => {
		const params = new URLSearchParams(path.split("?")[1] ?? "");
		return { promptSetId: params.get("promptSetId"), from: params.get("from") ?? "", to: params.get("to") ?? "" };
	};
	const linkFilter = snapshot.evidenceLinks[0]
		? filterOf(snapshot.evidenceLinks[0].path)
		: { promptSetId: null, from, to: from };
	const inputs = snapshot.businessInputs;
	const totals = snapshot.insights.totals;
	const outcomeItems = [...snapshot.intermediateResults, ...snapshot.businessOutcomes];

	return (
		<div className="flex flex-col gap-5">
			<div className="grid gap-4 lg:grid-cols-2">
				<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<CardHeader className="pb-3">
						<CardTitle className="text-base text-slate-900">本期核心发现</CardTitle>
						<CardDescription>基于本期已评估有效样本自动汇总的关键结论。</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-4">
						{snapshot.findings.length === 0 ? (
							<p className="text-sm text-slate-500">本期暂无核心发现。</p>
						) : (
							<ol className="flex flex-col gap-2.5">
								{snapshot.findings.map((finding, index) => (
									<li key={finding} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800">
										<span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#EBF5FF] text-xs font-semibold text-[#03538E] tabular-nums">
											{index + 1}
										</span>
										<span>{finding}</span>
									</li>
								))}
							</ol>
						)}

						{snapshot.risks.length > 0 && (
							<div className="rounded-md border border-amber-200 bg-amber-50/70 p-3.5">
								<div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-900">
									<IconAlertTriangle className="size-4 shrink-0 text-amber-600" />
									<span>未完成风险</span>
								</div>
								<ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-amber-950">
									{snapshot.risks.map((risk) => (
										<li key={risk}>{risk}</li>
									))}
								</ul>
							</div>
						)}
					</CardContent>
				</Card>

				<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<CardHeader className="pb-3">
						<CardTitle className="text-base text-slate-900">下期重点计划与本期进展</CardTitle>
						<CardDescription>下周期推进重点以及本期已落地的资料核验与内容发布。</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-4">
						<div className="flex flex-col gap-2">
							<p className="text-xs font-semibold tracking-wide text-slate-500">下期重点计划</p>
							<Bullets items={snapshot.nextPlan} emptyText="暂无下期计划。" />
							{snapshot.notes && (
								<div className="mt-1 rounded-md border border-[#B9DDFB] bg-[#EBF5FF]/50 px-3 py-2 text-sm text-slate-800">
									<span className="font-medium text-[#03538E]">补充说明：</span>
									<span className="whitespace-pre-wrap">{snapshot.notes}</span>
								</div>
							)}
						</div>

						<div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5">
							<p className="text-xs font-semibold tracking-wide text-slate-500">本期投入与进展</p>
							<div className="flex flex-wrap gap-2">
								<span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 tabular-nums">
									已审核事实 {inputs.approvedAssertions} 条
									{inputs.approvedInPeriod > 0 && (
										<span className="text-emerald-700">（本期 +{inputs.approvedInPeriod}）</span>
									)}
								</span>
								<span className="inline-flex items-center gap-1 rounded-md border border-[#B9DDFB] bg-[#EBF5FF] px-2.5 py-1 text-xs font-medium text-[#03538E] tabular-nums">
									本期发布内容 {inputs.publishedContentInPeriod} 篇
								</span>
								<span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
									本期发布工单 {inputs.tasksPublishedInPeriod} 个
								</span>
							</div>
							{outcomeItems.length > 0 && <Bullets items={outcomeItems} />}
						</div>
					</CardContent>
				</Card>
			</div>

			<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
				<CardHeader className="pb-3">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<CardTitle className="text-base text-slate-900">各平台表现与趋势</CardTitle>
							<CardDescription>严格按平台与采集方式分别计算，不跨采集方式混算。</CardDescription>
						</div>
						<div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
							<span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
								计划 <strong className="text-slate-900">{totals.planned}</strong>
							</span>
							<span className="rounded-md border border-[#B9DDFB] bg-[#EBF5FF] px-2.5 py-1 text-[#03538E]">
								有效 <strong>{totals.valid}</strong>
							</span>
							<span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
								已评估 <strong>{totals.evaluated}</strong>
							</span>
							{totals.pendingEvaluation > 0 && (
								<span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
									待评估 <strong>{totals.pendingEvaluation}</strong>
								</span>
							)}
						</div>
					</div>
				</CardHeader>
				<CardContent className="flex flex-col gap-5">
					{snapshot.insights.noData && <GeoNoDataNotice />}
					<div className="grid gap-4 lg:grid-cols-2">
						{snapshot.insights.cells.map((cell) => (
							<GeoCellMetricsCard
								key={`${cell.platform}-${cell.surfaceMode}`}
								cell={cell}
								trend={snapshot.insights.trends.find(
									(trend) => trend.platform === cell.platform && trend.surfaceMode === cell.surfaceMode,
								)}
								filter={linkFilter}
							/>
						))}
					</div>

					{snapshot.insights.trends.length > 0 && (
						<div className="flex flex-col gap-3 border-t border-slate-100 pt-4">
							<div>
								<p className="text-sm font-semibold text-slate-900">轮次趋势</p>
								<p className="text-xs text-slate-500">按轮次展示；虚线为比较条件断点，断点前后不能直接比较。</p>
							</div>
							<div className="grid gap-4 lg:grid-cols-2">
								{snapshot.insights.trends.map((trend) => (
									<GeoTrendChart key={`${trend.platform}-${trend.surfaceMode}`} trend={trend} />
								))}
							</div>
						</div>
					)}

					<p className="text-xs text-slate-500 tabular-nums">
						点击指标比率会打开证据库中对应条件的样本；报告数字以生成时的评估快照为准（共引用{" "}
						{snapshot.evaluationRefs.length} 个评估版本）。
					</p>
				</CardContent>
			</Card>

			{snapshot.tasks.executed.length === 0 ? (
				<div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<span>已执行优化工单：本期没有登记发布的优化工单。</span>
				</div>
			) : (
				<Card className="border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
					<CardHeader className="pb-3">
						<CardTitle className="text-base text-slate-900 tabular-nums">
							已执行优化工单（{snapshot.tasks.executed.length}）
						</CardTitle>
						<CardDescription>本期登记发布或已验证的优化工单。</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="overflow-hidden rounded-lg border border-slate-200">
							<Table>
								<TableHeader className="bg-slate-50/80">
									<TableRow>
										<TableHead>工单</TableHead>
										<TableHead>状态</TableHead>
										<TableHead>发布地址</TableHead>
										<TableHead>发布时间</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{snapshot.tasks.executed.map((task) => (
										<TableRow key={task.id}>
											<TableCell className="font-medium">
												<Link
													to="/app/org/$org/geo/tasks/$id"
													params={{ org: organization.slug, id: task.id }}
													className="text-slate-900 hover:text-[#0183E4] hover:underline"
												>
													{task.title}
												</Link>
											</TableCell>
											<TableCell>
												<GeoTaskStateBadge state={task.state} />
											</TableCell>
											<TableCell className="max-w-64 truncate text-xs text-slate-600">
												{task.publishedUrl ?? "—"}
											</TableCell>
											<TableCell className="text-xs text-slate-500 tabular-nums">
												{formatDateTime(task.publishedAt)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					</CardContent>
				</Card>
			)}

			<CollapsibleAppendix
				title="方法、统计口径与证据链接"
				summary={`口径 ${snapshot.metricVersion} · ${promptSet ? `${promptSet.name} v${promptSet.version}` : "未限定问法集"}`}
				icon={<IconShieldCheck className="size-4 shrink-0 text-slate-500" />}
			>
				<div className="flex flex-col gap-4">
					<div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
						<div className="flex flex-col gap-0.5">
							<span className="text-xs text-slate-500">统计周期</span>
							<span className="font-medium text-slate-900 tabular-nums">{snapshot.period.label}（北京时间）</span>
						</div>
						<div className="flex flex-col gap-0.5">
							<span className="text-xs text-slate-500">指标口径</span>
							<span className="font-medium text-slate-900">{snapshot.metricVersion}</span>
						</div>
						<div className="flex flex-col gap-0.5">
							<span className="text-xs text-slate-500">问法集</span>
							<span className="font-medium text-slate-900">
								{promptSet ? `${promptSet.name} v${promptSet.version}` : "未限定"}
							</span>
						</div>
						<div className="flex flex-col gap-0.5">
							<span className="text-xs text-slate-500">评估规则版本</span>
							<span className="font-medium text-slate-900">
								{snapshot.conditions.evaluatorVersions.join("、") || "—"}
							</span>
						</div>
					</div>

					<div className="flex flex-col gap-1.5">
						<p className="text-xs font-semibold text-slate-500">统计方法说明</p>
						<Bullets items={snapshot.methodology} />
					</div>

					{snapshot.evidenceLinks.length > 0 && (
						<div className="flex flex-col gap-2">
							<p className="text-xs font-semibold text-slate-500">证据样本直达</p>
							<div className="flex flex-wrap gap-2">
								{snapshot.evidenceLinks.map((link) => (
									<a
										key={link.path}
										href={link.path}
										className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#03538E] transition-colors hover:border-[#B9DDFB] hover:bg-[#EBF5FF]"
									>
										<span>{cellLabel(link.platform, link.surfaceMode)}</span>
										<IconExternalLink className="size-3 shrink-0" />
									</a>
								))}
							</div>
						</div>
					)}
				</div>
			</CollapsibleAppendix>
		</div>
	);
}

function ReportActions({
	data,
	onReview,
	onRetry,
	retrying,
}: {
	data: ReportData;
	onReview: (decision: "APPROVE" | "REJECT") => void;
	onRetry: () => void;
	retrying: boolean;
}) {
	const organization = useGeoOrganization();
	const viewer = useGeoViewer();
	const download = (format: "pdf" | "csv") =>
		`/api/geo/${encodeURIComponent(organization.slug)}/reports/${data.id}/${format}`;
	const ready = data.status === "SUCCEEDED";
	const reviewable = ready && data.reviewStatus === "PENDING" && viewer.can("report.review");
	const retryable = data.status === "FAILED" && viewer.can("report.generate");
	return (
		<div className="flex flex-wrap items-center gap-2">
			{ready && data.hasPdf && (
				<a
					href={download("pdf")}
					className={cn(
						buttonVariants({ variant: "default", size: "sm" }),
						"bg-[#0183E4] text-white hover:bg-[#0170C4]",
					)}
					download
				>
					<IconDownload className="size-4" />
					下载 PDF
				</a>
			)}
			{ready && data.hasCsv && (
				<a href={download("csv")} className={buttonVariants({ variant: "outline", size: "sm" })} download>
					<IconDownload className="size-4" />
					下载 CSV
				</a>
			)}
			{reviewable && (
				<>
					<Button size="sm" variant="outline" onClick={() => onReview("REJECT")}>
						驳回
					</Button>
					<Button
						size="sm"
						variant="outline"
						className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
						onClick={() => onReview("APPROVE")}
					>
						审核通过
					</Button>
				</>
			)}
			{retryable && (
				<Button size="sm" onClick={onRetry} disabled={retrying}>
					重新生成
				</Button>
			)}
		</div>
	);
}

function ReportStatusNotes({ data }: { data: ReportData }) {
	const reviewer = data.reviewedByName || data.reviewedBy;
	return (
		<>
			{data.status === "FAILED" && (
				<Alert variant="destructive">
					<AlertTitle>生成失败</AlertTitle>
					<AlertDescription>{data.errorSummary ?? "报告生成失败"}</AlertDescription>
				</Alert>
			)}
			{data.status === "SUCCEEDED" && data.pdfUnavailableReason && (
				<Alert className="border-amber-200 bg-amber-50/70 text-amber-900">
					<AlertTitle>PDF 不可用</AlertTitle>
					<AlertDescription>
						报告已生成，指标快照与 CSV 可以正常查看和下载，但没有生成 PDF：{data.pdfUnavailableReason}
					</AlertDescription>
				</Alert>
			)}
			{(data.status === "QUEUED" || data.status === "RUNNING") && (
				<Alert className="border-[#B9DDFB] bg-[#EBF5FF]/50 text-[#03538E]">
					<AlertTitle>报告生成中</AlertTitle>
					<AlertDescription>后台正在汇总指标并生成 PDF 与 CSV，页面会自动刷新。</AlertDescription>
				</Alert>
			)}
			{data.reviewStatus !== "PENDING" && data.reviewedAt && (
				<div
					className={cn(
						"rounded-md border px-3.5 py-2.5 text-sm",
						data.reviewStatus === "APPROVED"
							? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
							: "border-rose-200 bg-rose-50/60 text-rose-900",
					)}
				>
					<span className="font-medium">{data.reviewStatus === "APPROVED" ? "审核通过" : "已驳回"}</span>
					{" · "}
					<span>{reviewer ?? "未知审核人"}</span>
					{" · "}
					<span className="tabular-nums">{formatDateTime(data.reviewedAt)}</span>
					{data.reviewNote ? ` · 意见：${data.reviewNote}` : ""}
				</div>
			)}
		</>
	);
}

export function GeoReportDetail({ reportId }: { reportId: string }) {
	const organization = useGeoOrganization();
	const queryClient = useQueryClient();
	const [reviewing, setReviewing] = useState<"APPROVE" | "REJECT" | null>(null);
	const report = useQuery({
		queryKey: reportKeys.detail(organization.id, reportId),
		queryFn: () => getReportFn({ data: { organizationId: organization.id, reportId } }),
		refetchInterval: (query) =>
			query.state.data?.status === "QUEUED" || query.state.data?.status === "RUNNING" ? 5000 : false,
	});
	const retry = useMutation({
		mutationFn: () => retryReportFn({ data: { organizationId: organization.id, reportId } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.all(organization.id) }),
	});
	if (report.error) return <p className="text-sm text-destructive">{report.error.message}</p>;
	if (!report.data) return <Skeleton className="h-96 w-full" />;
	const data = report.data;

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
				<Link
					to="/app/org/$org/geo/reports"
					params={{ org: organization.slug }}
					className="inline-flex w-fit items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-[#03538E]"
				>
					<IconArrowLeft className="size-3.5" />
					返回报告列表
				</Link>
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="flex flex-col gap-2">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-xl font-semibold tracking-tight text-slate-900">{data.title}</h2>
							<Badge
								variant="outline"
								className={cn(
									data.kind === "MONTHLY"
										? "border-[#B9DDFB] bg-[#EBF5FF] text-[#03538E]"
										: "border-slate-200 bg-slate-50 text-slate-600",
								)}
							>
								{data.kind === "MONTHLY" ? "月报" : "专项报告"}
							</Badge>
						</div>
						<div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
							<span>统计周期：{data.periodLabel}</span>
							<span>生成于 {formatDateTime(data.createdAt)}</span>
						</div>
						<GeoReportStatusBadges report={data} />
					</div>
					<ReportActions
						data={data}
						onReview={setReviewing}
						onRetry={() => retry.mutate()}
						retrying={retry.isPending}
					/>
				</div>
			</div>

			<ReportStatusNotes data={data} />
			{retry.error && <p className="text-sm text-destructive">{errorMessage(retry.error)}</p>}
			{data.snapshot && <SnapshotBody snapshot={data.snapshot} />}

			<CollapsibleAppendix
				title={`导出审计记录（${data.exports.length} 条）`}
				summary="每次下载都会写入审计日志"
				icon={<IconHistory className="size-4 shrink-0 text-slate-500" />}
			>
				{data.exports.length === 0 ? (
					<p className="text-sm text-slate-500">尚未有导出记录。</p>
				) : (
					<div className="overflow-hidden rounded-lg border border-slate-200">
						<Table>
							<TableHeader className="bg-slate-50/80">
								<TableRow>
									<TableHead>格式</TableHead>
									<TableHead>操作人</TableHead>
									<TableHead>时间</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.exports.map((entry) => (
									<TableRow key={`${entry.actorId}-${entry.at}`}>
										<TableCell>
											<Badge variant="outline" className="uppercase">
												{entry.format || "—"}
											</Badge>
										</TableCell>
										<TableCell className="text-sm text-slate-800">{entry.actorName || entry.actorId}</TableCell>
										<TableCell className="text-xs text-slate-500 tabular-nums">{formatDateTime(entry.at)}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CollapsibleAppendix>

			{reviewing && <ReviewDialog reportId={data.id} decision={reviewing} onClose={() => setReviewing(null)} />}
		</div>
	);
}
