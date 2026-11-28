import type { ReactNode } from "react";

export function GeoPageFrame({
	title,
	description,
	actions,
	meta,
	filters,
	children,
}: {
	title: string;
	description?: string;
	actions?: ReactNode;
	meta?: ReactNode;
	filters?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-1 flex-col gap-4">
			<div className="flex flex-col gap-2">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
						{description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
					</div>
					{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
				</div>
				{meta && <div>{meta}</div>}
			</div>
			{filters && <div className="pt-0.5">{filters}</div>}
			{children}
		</div>
	);
}
