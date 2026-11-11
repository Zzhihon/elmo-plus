/**
 * Two-column shell for the sign-in and sign-up pages: the form on the left, the
 * pitch on the right.
 *
 * Both columns fill the same vertical band, tall enough for the longest form
 * either page renders, and centred in the viewport. Within it the logo and the
 * headline start at the top edge and the footer and the offer card finish at
 * the bottom, so the two columns agree on where the page begins and ends —
 * and moving between sign-in and sign-up leaves everything but the form itself
 * where it was.
 *
 * The pitch stacks under the form on a narrow screen rather than being dropped,
 * so a phone still gets the argument — just after the thing it came to do.
 */

import { useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { useGeoCustomerBranding } from "@/components/auth/geo-branding";
import { GeoWelcomePanel } from "@/components/auth/geo-welcome-panel";
import { Logo } from "@/components/logo";

interface AuthSplitLayoutProps {
	title: string;
	subtitle?: string;
	children: ReactNode;
	/** The sales panel. Rendered beside the form on wide screens, beneath it otherwise. */
	pitch: ReactNode;
	/** Small print under the form. */
	footer?: ReactNode;
}

const COLUMN = "flex items-center justify-center px-6 py-12 sm:px-10 lg:px-12";

/**
 * Cloud sign-up is the longest thing either column holds, so it sets the band.
 * A field-level error can still outgrow it; the columns drift by half that and
 * settle back once it clears.
 */
const BAND = "flex w-full flex-col lg:min-h-[39rem]";

export function AuthSplitLayout({ title, subtitle, children, pitch, footer }: AuthSplitLayoutProps) {
	const geo = useGeoCustomerBranding();
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const appName = context.clientConfig?.branding?.name;

	return (
		<div className={cn("grid min-h-svh grid-cols-1 lg:grid-cols-2", geo && "auth-geo")}>
			<div className={COLUMN}>
				<div className={`${BAND} max-w-sm`}>
					{geo ? <GeoLogo name={appName} /> : <Logo />}
					<div className="flex flex-1 items-center py-10">
						<div className="w-full">
							<h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
							{subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
							<div className="mt-8">{children}</div>
						</div>
					</div>
					{geo ? <GeoFooter name={appName} /> : footer}
				</div>
			</div>

			<aside className={`relative border-t bg-muted/40 lg:border-l lg:border-t-0 ${COLUMN}`}>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] [background-size:48px_48px] opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent_90%)]"
				/>
				{geo && (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#DA3704] via-[#DA3704]/60 to-[#0183E4]"
					/>
				)}
				<div className={`relative mx-auto ${BAND} max-w-lg`}>{geo ? <GeoWelcomePanel /> : pitch}</div>
			</aside>
		</div>
	);
}

function GeoLogo({ name }: { name?: string }) {
	return (
		<div className="flex items-center gap-3">
			<img src="/brand/geonautix-mark.png" alt="" className="size-12 shrink-0" />
			<div className="leading-tight">
				<p className="text-xl font-semibold tracking-tight">{name || "GEO 工作台"}</p>
				<p className="mt-0.5 text-[11px] tracking-wide text-muted-foreground">AI 品牌曝光分析平台</p>
			</div>
		</div>
	);
}

function GeoFooter({ name }: { name?: string }) {
	return (
		<div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
			<p>{name || "GEO 工作台"}</p>
			<p>仅限授权账号登录</p>
		</div>
	);
}
