import { IconBrandGithub, IconScale, IconWorld } from "@tabler/icons-react";
import { useRouteContext } from "@tanstack/react-router";
import { DEFAULT_APP_NAME } from "@workspace/config/constants";
import { isElmoHosted, LEGAL_DOCUMENTS, legalUrl, showsLegalLinks } from "@workspace/config/legal";
import type { ClientConfig } from "@workspace/config/types";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { openCookiePreferences } from "@workspace/ui/lib/cookie-consent";
import { useGeoCustomerBranding } from "@/components/auth/geo-branding";
import { GEO_DEFAULT_APP_NAME } from "@/lib/route-head";

export function NavAppInfo() {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const mode = context.clientConfig?.mode;
	const geoCustomer = useGeoCustomerBranding();

	// Whitelabel deployments hide the version/website/github links.
	if (mode === "whitelabel") return null;

	if (geoCustomer) {
		const brandingName = context.clientConfig?.branding?.name;
		const displayName = brandingName && brandingName !== DEFAULT_APP_NAME ? brandingName : GEO_DEFAULT_APP_NAME;
		return (
			<div className="mx-2 mt-1 flex items-center border-t border-sidebar-border/60 px-1 pt-2 group-data-[collapsible=icon]:hidden">
				<span className="text-[11px] text-muted-foreground/80">
					{displayName} · v{__APP_VERSION__}
				</span>
			</div>
		);
	}

	const linkClass =
		"text-muted-foreground hover:text-foreground inline-flex size-7 items-center justify-center rounded-md transition-colors";

	return (
		<div className="mx-2 mt-1 flex items-center gap-2 border-t border-sidebar-border/60 px-1 pt-2">
			<a
				href={`https://github.com/elmohq/elmo/releases/tag/v${__APP_VERSION__}`}
				target="_blank"
				rel="noreferrer"
				className="flex-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
			>
				v{__APP_VERSION__}
			</a>
			<div className="flex items-center gap-1">
				<Tooltip>
					<TooltipTrigger
						render={<a href="https://www.elmohq.com/" target="_blank" className={linkClass} rel="noopener" />}
					>
						<IconWorld className="size-4" />
					</TooltipTrigger>
					<TooltipContent>elmohq.com</TooltipContent>
				</Tooltip>
				{showsLegalLinks(mode) && (
					<DropdownMenu>
						<DropdownMenuTrigger className={linkClass} aria-label="Legal" title="Legal">
							<IconScale className="size-4" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" side="top" className="w-48">
							{LEGAL_DOCUMENTS.map((document) => (
								<DropdownMenuItem
									key={document.slug}
									render={<a href={legalUrl(document.slug)} target="_blank" rel="noreferrer" />}
								>
									{document.title}
								</DropdownMenuItem>
							))}
							{/* Only Elmo-hosted deployments gate anything on consent, so only they have a choice to revisit. */}
							{isElmoHosted(mode) && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem onClick={openCookiePreferences}>Cookie preferences</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				<Tooltip>
					<TooltipTrigger
						render={<a href="https://github.com/elmohq/elmo" target="_blank" rel="noreferrer" className={linkClass} />}
					>
						<IconBrandGithub className="size-4" />
					</TooltipTrigger>
					<TooltipContent>View on GitHub</TooltipContent>
				</Tooltip>
			</div>
		</div>
	);
}
