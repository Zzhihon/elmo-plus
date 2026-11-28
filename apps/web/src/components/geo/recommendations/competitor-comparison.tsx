import { GEO_PLATFORM_LABELS, type GeoCitedContentType } from "@workspace/geo-domain";
import { GEO_CITED_CONTENT_TYPE_LABELS } from "@workspace/geo-reports/recommendations/labels";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { GeoEmptyState } from "@/components/geo/shell/empty-state";
import { GeoSurfaceModeBadge } from "@/components/geo/shell/evidence-badge";
import type { CompetitorComparison as Comparison } from "@/server/geo/recommendations-core";
import { formatRate } from "./labels";

function CitedTypes({ types, isOwn }: { types: Partial<Record<GeoCitedContentType, number>>; isOwn: boolean }) {
	const entries = Object.entries(types)
		.filter(([type]) => type !== "OTHER")
		.sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)) as [GeoCitedContentType, number][];
	if (entries.length === 0) return <span className="text-slate-400">—</span>;
	return (
		<div className="flex flex-wrap gap-1.5">
			{entries.map(([type, count]) => (
				<span
					key={type}
					className={cn(
						"inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums",
						isOwn ? "border-[#B9DDFB] bg-white text-[#03538E]" : "border-amber-200 bg-amber-50/70 text-amber-900",
					)}
				>
					<span>{GEO_CITED_CONTENT_TYPE_LABELS[type]}</span>
					<span className={cn("text-[11px]", isOwn ? "text-[#0183E4]" : "text-amber-700")}>{count}</span>
				</span>
			))}
		</div>
	);
}

export function CompetitorComparison({ comparison }: { comparison: Comparison }) {
	if (comparison.modes.length === 0) {
		return (
			<GeoEmptyState
				title="还没有可比较的回答"
				description="完成一轮采样并评估后，这里会显示我们和竞品分别被 AI 提到的比例与被引用的内容类型。"
			/>
		);
	}
	return (
		<div className="flex flex-col gap-6">
			{comparison.modes.map((mode) => {
				const rows = [...mode.rows].sort((a, b) =>
					a.entityId === null ? -1 : b.entityId === null ? 1 : (b.mentionRate ?? -1) - (a.mentionRate ?? -1),
				);
				return (
					<div key={mode.surfaceMode} className="flex flex-col gap-2.5">
						<div className="flex flex-wrap items-center gap-2">
							<GeoSurfaceModeBadge mode={mode.surfaceMode} />
							<span className="text-xs text-slate-500 tabular-nums">
								覆盖 {mode.platforms.length} 个平台 · 对比 {rows.length} 个品牌
							</span>
						</div>
						<div className="overflow-hidden rounded-lg border border-slate-200">
							<Table>
								<TableHeader className="bg-slate-50/80">
									<TableRow>
										<TableHead>品牌</TableHead>
										<TableHead>平均提及率</TableHead>
										{mode.platforms.map((platform) => (
											<TableHead key={platform}>{GEO_PLATFORM_LABELS[platform]}</TableHead>
										))}
										<TableHead>AI 引用内容类型（去重页数）</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{rows.map((row) => {
										const isOwn = row.entityId === null;
										return (
											<TableRow
												key={row.entityId ?? "own"}
												className={cn(isOwn ? "bg-[#EBF5FF]/80 hover:bg-[#EBF5FF]" : "bg-white hover:bg-slate-50/60")}
											>
												<TableCell className="font-medium text-slate-900">
													<div className="flex items-center gap-1.5">
														<span>{row.name}</span>
														{isOwn ? (
															<span className="inline-flex items-center rounded bg-[#0183E4] px-1.5 py-0.5 text-[11px] leading-none font-medium text-white">
																我方
															</span>
														) : (
															<span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] leading-none font-medium text-amber-900">
																竞品
															</span>
														)}
													</div>
												</TableCell>
												<TableCell
													className={cn("tabular-nums font-semibold", isOwn ? "text-[#03538E]" : "text-slate-900")}
												>
													{formatRate(row.mentionRate)}
												</TableCell>
												{row.byPlatform.map((entry) => (
													<TableCell
														key={entry.platform}
														className={cn("tabular-nums", isOwn ? "text-[#03538E]/90" : "text-slate-500")}
													>
														{entry.evaluated > 0 ? `${entry.mentioned}/${entry.evaluated}` : "—"}
													</TableCell>
												))}
												<TableCell>
													<CitedTypes types={row.citedTypes} isOwn={isOwn} />
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</div>
					</div>
				);
			})}
			<p className="text-xs text-slate-500">
				平均提及率是同一采集方式下各平台比例的等权平均；平台列为“提到的回答数 / 有效回答数”；右侧标签展示 AI
				提及各品牌时引用的网页类型分布（仅统计最近 4 周同一组问题的有效回答）。
			</p>
		</div>
	);
}
