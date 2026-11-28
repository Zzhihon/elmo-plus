import { IconAlertTriangle, IconExternalLink, IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { GEO_PLATFORM_LABELS, type GeoPlatform, type GeoSurfaceMode } from "@workspace/geo-domain";
import { Badge } from "@workspace/ui/components/badge";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";
import { formatDateTime } from "@/components/geo/sampling/format";
import { SURFACE_MODE_BADGE_CLASS, SURFACE_MODE_LABELS } from "./labels";

export interface EvidenceLightboxProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	imageUrl: string;
	platform: GeoPlatform;
	surfaceMode: GeoSurfaceMode;
	sampledAt: string;
	questionText: string;
}

export function EvidenceLightbox({
	open,
	onOpenChange,
	imageUrl,
	platform,
	surfaceMode,
	sampledAt,
	questionText,
}: EvidenceLightboxProps) {
	const [zoom, setZoom] = useState<"fit" | "actual">("fit");
	const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
	const [retryCount, setRetryCount] = useState(0);

	useEffect(() => {
		if (open) {
			setZoom("fit");
			setStatus("loading");
		}
	}, [open, imageUrl]);

	const src = retryCount > 0 ? `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}retry=${retryCount}` : imageUrl;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[90vh] flex-col gap-4 sm:max-w-5xl">
				<DialogHeader className="pr-8 text-left">
					<div className="flex flex-wrap items-center gap-2">
						<DialogTitle className="text-base">{GEO_PLATFORM_LABELS[platform]} · 实测截图证据</DialogTitle>
						<Badge variant="outline" className={SURFACE_MODE_BADGE_CLASS[surfaceMode]}>
							{SURFACE_MODE_LABELS[surfaceMode]}
						</Badge>
						<span className="text-xs text-slate-500 tabular-nums">{formatDateTime(sampledAt)}</span>
					</div>
					<DialogDescription className="line-clamp-2 text-slate-600">提问：{questionText}</DialogDescription>
				</DialogHeader>

				<div className="relative min-h-[20rem] flex-1 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
					{status === "loading" && <Skeleton className="h-[24rem] w-full rounded-md" />}

					{status === "error" ? (
						<div className="flex min-h-[20rem] flex-col items-center justify-center gap-3 text-center">
							<span className="flex size-10 items-center justify-center rounded-full bg-amber-50 text-amber-700">
								<IconAlertTriangle className="size-5" />
							</span>
							<div className="space-y-1">
								<p className="text-sm font-medium text-slate-900">截图加载失败</p>
								<p className="text-xs text-slate-500">请稍后重试，或点击下方按钮在新标签页打开原图。</p>
							</div>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={() => {
									setStatus("loading");
									setRetryCount((count) => count + 1);
								}}
							>
								重新加载
							</Button>
						</div>
					) : (
						<div
							className={cn(
								"flex justify-center",
								status === "loading" && "pointer-events-none h-0 overflow-hidden opacity-0",
							)}
						>
							<img
								src={src}
								alt={`${GEO_PLATFORM_LABELS[platform]}回答实测截图`}
								onLoad={() => setStatus("loaded")}
								onError={() => setStatus("error")}
								className={cn(
									"rounded border border-slate-200 bg-white shadow-xs",
									zoom === "fit" ? "max-h-[65vh] w-auto max-w-full object-contain" : "max-w-none",
								)}
							/>
						</div>
					)}
				</div>

				<DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
					<div className="flex items-center gap-2">
						<Button
							type="button"
							size="sm"
							variant={zoom === "fit" ? "secondary" : "outline"}
							disabled={status !== "loaded"}
							onClick={() => setZoom("fit")}
						>
							<IconZoomOut className="size-4" />
							适应屏幕
						</Button>
						<Button
							type="button"
							size="sm"
							variant={zoom === "actual" ? "secondary" : "outline"}
							disabled={status !== "loaded"}
							onClick={() => setZoom("actual")}
						>
							<IconZoomIn className="size-4" />
							100% 原尺寸
						</Button>
					</div>
					<a
						href={imageUrl}
						target="_blank"
						rel="noopener noreferrer"
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						<IconExternalLink className="size-4" />
						新标签页打开原图
					</a>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
