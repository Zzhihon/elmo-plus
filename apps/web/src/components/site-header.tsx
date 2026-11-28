import { Link } from "@tanstack/react-router";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb";
import { Separator } from "@workspace/ui/components/separator";
import { SidebarTrigger } from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import { Fragment } from "react";
import { SupportChatButton } from "@/components/support-chat-button";
import { type Crumb, useBreadcrumbs, useIsGeoRoute } from "@/lib/breadcrumbs";

// `transition-none` overrides the link's own `transition-colors`: the rail and
// the menu take their hover at once, and a crumb easing into one reads as lag.
const CRUMB = "block rounded-md px-2 py-1 leading-tight transition-none";
const COMPACT_CRUMB = "inline-flex items-center rounded-md px-2 py-1 text-sm leading-none transition-none";

function CrumbLabel({ crumb, compact }: { crumb: Crumb; compact: boolean }) {
	if (!crumb.kind) return <>{crumb.label}</>;

	if (compact) {
		return (
			<span className="inline-flex items-center gap-1.5">
				<span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium leading-none text-muted-foreground">
					{crumb.kind}
				</span>
				<span>{crumb.label}</span>
			</span>
		);
	}

	return (
		<>
			<span className="mb-0.5 block text-[10px] font-medium uppercase leading-none tracking-wider text-muted-foreground/70">
				{crumb.kind}
			</span>
			{crumb.label}
		</>
	);
}

export function SiteHeader() {
	const crumbs = useBreadcrumbs();
	const isGeo = useIsGeoRoute();
	const crumbClass = isGeo ? COMPACT_CRUMB : CRUMB;

	return (
		<header
			className={cn(
				"sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12",
				isGeo ? "h-14 bg-card/95 backdrop-blur-xs" : "h-16 bg-background",
			)}
		>
			{isGeo && (
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#DA3704] via-[#0183E4] to-[#0183E4]"
				/>
			)}
			<div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
				<SidebarTrigger className="-ml-1 cursor-pointer" />
				<Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
				<Breadcrumb className="-ml-2">
					<BreadcrumbList className="gap-0.5 sm:gap-1">
						{crumbs.map((crumb, index) => {
							const isLast = index === crumbs.length - 1;
							return (
								<Fragment key={crumb.href}>
									{index > 0 && <BreadcrumbSeparator className="hidden md:block" />}
									<BreadcrumbItem className={isLast ? undefined : "hidden md:block"}>
										{isLast ? (
											<BreadcrumbPage className={crumbClass}>
												<CrumbLabel crumb={crumb} compact={isGeo} />
											</BreadcrumbPage>
										) : (
											<BreadcrumbLink
												className={cn(crumbClass, "hover:bg-accent hover:text-accent-foreground")}
												render={<Link to={crumb.href} />}
											>
												<CrumbLabel crumb={crumb} compact={isGeo} />
											</BreadcrumbLink>
										)}
									</BreadcrumbItem>
								</Fragment>
							);
						})}
					</BreadcrumbList>
				</Breadcrumb>
				<div className="ml-auto flex items-center">
					<SupportChatButton />
				</div>
			</div>
		</header>
	);
}
