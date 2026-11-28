import { IconInbox } from "@tabler/icons-react";
import type { ReactNode } from "react";

export function GeoEmptyState({
	title = "暂无数据",
	description,
	icon,
	action,
}: {
	title?: string;
	description?: string;
	icon?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
			<div className="mb-1 flex size-10 items-center justify-center rounded-full bg-[#EBF5FF] text-[#0183E4]">
				{icon ?? <IconInbox className="size-5" />}
			</div>
			<p className="text-sm font-medium text-slate-900">{title}</p>
			{description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
			{action && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div>}
		</div>
	);
}
