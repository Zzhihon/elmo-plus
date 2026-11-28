import { useRouteContext } from "@tanstack/react-router";
import { DEFAULT_APP_ICON, DEFAULT_APP_NAME } from "@workspace/config/constants";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";
import type { ComponentPropsWithoutRef } from "react";
import { useGeoCustomerBranding } from "@/components/auth/geo-branding";
import { GEO_DEFAULT_APP_NAME } from "@/lib/route-head";

const GEO_BRAND_MARK = "/brand/geonautix-mark.png";

interface LogoProps extends ComponentPropsWithoutRef<"div"> {
	iconClassName?: string;
	textClassName?: string;
	geo?: boolean;
	showSubtitle?: boolean;
}

/** Whether the Titan One wordmark renders — drives the font preload in `__root.tsx`. */
export function usesWordmarkFont(branding: { icon?: string; name?: string } | undefined) {
	const hasCustomBranding =
		Boolean(branding?.icon && branding?.name) &&
		(branding?.icon !== DEFAULT_APP_ICON || branding?.name !== DEFAULT_APP_NAME);
	return !hasCustomBranding;
}

export function Logo({
	className,
	iconClassName,
	textClassName,
	geo = false,
	showSubtitle = false,
	...props
}: LogoProps) {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const branding = context.clientConfig?.branding;
	const geoCustomer = useGeoCustomerBranding();

	if (geo || geoCustomer) {
		const displayName = branding?.name && branding.name !== DEFAULT_APP_NAME ? branding.name : GEO_DEFAULT_APP_NAME;
		const iconSrc = branding?.icon && branding.icon !== DEFAULT_APP_ICON ? branding.icon : GEO_BRAND_MARK;
		return (
			<div {...props} className={cn("flex min-w-0 items-center gap-2.5", className)}>
				<img
					src={iconSrc}
					alt={`${displayName} logo`}
					className={cn("size-7 shrink-0 rounded-md object-contain", iconClassName)}
					fetchPriority="low"
				/>
				<div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
					<span className={cn("truncate text-sm font-semibold tracking-tight text-slate-900", textClassName)}>
						{displayName}
					</span>
					{showSubtitle && <span className="truncate text-[11px] text-muted-foreground">AI 品牌可见度工作台</span>}
				</div>
			</div>
		);
	}

	if (usesWordmarkFont(branding)) {
		return (
			<div {...props} className={cn("flex items-center gap-2", className)}>
				<span className={cn("font-titan-one text-3xl font-normal lowercase text-blue-600", textClassName)}>elmo</span>
			</div>
		);
	}

	return (
		<div {...props} className={cn("flex items-center gap-2", className)}>
			{branding?.icon && (
				<img
					src={branding.icon}
					alt={`${branding.name} logo`}
					className={cn("size-5", iconClassName)}
					fetchPriority="low"
				/>
			)}
			<span className={cn("text-base font-semibold", textClassName)}>{branding?.name}</span>
		</div>
	);
}
