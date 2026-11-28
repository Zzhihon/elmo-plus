import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

export function AppShell({
	sidebar,
	header,
	children,
	className,
	isGeo = false,
}: {
	sidebar: ReactNode;
	header: ReactNode;
	children: ReactNode;
	className?: string;
	isGeo?: boolean;
}) {
	return (
		<SidebarProvider className={cn(isGeo && "geo-workspace", className)}>
			{sidebar}
			{/* `overflow-clip`, not `overflow-hidden`: both clip to the rounded corners,
			    but `hidden` makes this a scroll container, which stops descendants from
			    sticking to the viewport (the site header included). */}
			<SidebarInset
				className={cn(
					"md:border md:rounded-xl overflow-clip",
					isGeo ? "bg-background md:border-border" : "md:border-border/60",
				)}
			>
				{header}
				{children}
			</SidebarInset>
		</SidebarProvider>
	);
}

export function PageContent({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-1 flex-col">
			<div className="@container/main flex flex-1 flex-col gap-2">
				<div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6">{children}</div>
			</div>
		</div>
	);
}
