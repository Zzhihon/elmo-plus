/// <reference types="vite/client" />

// Preloaded so the wordmark font downloads in parallel with the CSS rather than
// after it. Must resolve to the same emitted asset as the @font-face src.
import titanOneFont from "@fontsource/titan-one/files/titan-one-latin-400-normal.woff2?url";
import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useLocation } from "@tanstack/react-router";
import { DEFAULT_APP_ICON, ELMO_THEME_COLOR } from "@workspace/config/constants";
import type { MissingEnvVar } from "@workspace/config/env";
import { isElmoHosted, legalUrl } from "@workspace/config/legal";
import type { DeploymentMode } from "@workspace/config/types";
import { CookieConsentBanner } from "@workspace/ui/consent/cookie-consent-banner";
import { initAdTags, trackAdPageView } from "@workspace/ui/lib/ad-tags";
import { isConsentRequired } from "@workspace/ui/lib/cookie-consent";
import { useEffect, useState } from "react";
import { usesWordmarkFont } from "@/components/logo";
import MissingEnvPage from "@/components/missing-env-page";
import { NotFoundPage } from "@/components/not-found-page";
import queryDevtools from "@/integrations/tanstack-query/devtools";
import { initClarity } from "@/lib/clarity";
import { rootConfigQuery } from "@/lib/config/queries";
import { initCrisp } from "@/lib/crisp";
import { initAnalytics } from "@/lib/posthog";
import { getAppName, isGeoCustomerConfig } from "@/lib/route-head";
import type { PublicClientConfig } from "@/server/config";
import appCss from "../styles.css?url";

// clientConfig and envValidation are optional because the router renders against
// its base context — which has neither — until this route's beforeLoad resolves.
interface RouterContext {
	queryClient: QueryClient;
	clientConfig?: PublicClientConfig;
	envValidation?: {
		mode: DeploymentMode;
		missing: MissingEnvVar[];
		isValid: boolean;
	};
	/** Whether the request came from a country that requires prior cookie consent. */
	consentRegion?: boolean | null;
}

// Inside Elmo Cloud only the signup funnel counts as a page view for ads: the
// rest of the app's URLs name customers' organizations and brands.
const CLOUD_AD_PAGE_VIEW_PATHS = new Set(["/auth/register", "/choose-plan"]);

const GEO_FAVICON = "/brand/geonautix-mark.png";
const GEO_THEME_COLOR = "#0183e4";

function resolveIconLinks(hasCustomIcon: boolean, customIcon: string | undefined, geoCustomer: boolean) {
	if (hasCustomIcon && customIcon) {
		return [
			{ rel: "icon", type: "image/png", href: customIcon },
			{ rel: "apple-touch-icon", href: customIcon },
		];
	}
	if (geoCustomer) {
		return [
			{ rel: "icon", type: "image/png", href: GEO_FAVICON },
			{ rel: "apple-touch-icon", href: GEO_FAVICON },
		];
	}
	// Icons live under /icons/ (not the root) so browsers' default
	// probes for /favicon.ico and /apple-touch-icon.png 404 on
	// whitelabel deployments instead of picking up Elmo assets.
	return [
		{ rel: "icon", type: "image/svg+xml", href: "/icons/elmo-icon.svg" },
		{ rel: "icon", type: "image/png", sizes: "96x96", href: "/icons/elmo-icon-96.png" },
		{ rel: "icon", type: "image/x-icon", href: "/icons/favicon.ico" },
		{ rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
	];
}

function resolveOgLogo(icon: string | undefined, appUrl: string | undefined): string | undefined {
	if (!icon) return undefined;
	if (icon.startsWith("http")) return icon;
	return appUrl ? `${appUrl}${icon}` : undefined;
}

function resolveHeadCopy(appName: string, geoCustomer: boolean) {
	if (geoCustomer) {
		return {
			title: `${appName} · AI 品牌可见度工作台`,
			description: "面向企业的 AI 时代品牌可见度监测与可信知识运营平台。",
			locale: "zh_CN",
		};
	}
	return {
		title: `${appName} - AI Search Optimization`,
		description: "Track and optimize your brand's visibility across AI models.",
		locale: "en_US",
	};
}

function resolveThemeColor(hasCustomIcon: boolean, geoCustomer: boolean): string {
	if (hasCustomIcon) return "#000000";
	return geoCustomer ? GEO_THEME_COLOR : ELMO_THEME_COLOR;
}

export const Route = createRootRouteWithContext<RouterContext>()({
	notFoundComponent: NotFoundPage,
	beforeLoad: ({ context }) => context.queryClient.ensureQueryData(rootConfigQuery),
	head: ({ match }) => {
		const clientConfig = match.context?.clientConfig;
		const branding = clientConfig?.branding;
		const analytics = clientConfig?.analytics;
		const geoCustomer = isGeoCustomerConfig(clientConfig);
		const scripts = analytics?.plausibleDomain
			? [
					{
						src: "/api/plausible/js/script",
						defer: true,
						"data-domain": analytics.plausibleDomain,
						"data-api": "/api/plausible/event",
					},
				]
			: [];

		const hasCustomIcon = Boolean(branding?.icon && branding.icon !== DEFAULT_APP_ICON);
		const appName = getAppName(match);
		const themeColor = resolveThemeColor(hasCustomIcon, geoCustomer);
		const appUrl = branding?.url?.replace(/\/$/, "");
		const { title, description, locale } = resolveHeadCopy(appName, geoCustomer);

		// Don't pass `title` to /api/og — the renderer already shows the brand
		// (Elmo logo or whitelabel icon + name), so a "Brand - AI Search Optimization"
		// title would render redundantly.
		const ogImagePath = `/api/og?${new URLSearchParams({ description }).toString()}`;
		const ogImage = appUrl ? `${appUrl}${ogImagePath}` : ogImagePath;
		const iconForOg = hasCustomIcon ? branding?.icon : geoCustomer ? GEO_FAVICON : branding?.icon;
		const ogLogo = resolveOgLogo(iconForOg, appUrl);

		return {
			meta: [
				{ title },
				{ name: "description", content: description },
				{ charSet: "utf-8" },
				{ name: "viewport", content: "width=device-width, initial-scale=1" },
				{ name: "theme-color", content: themeColor },
				{ name: "apple-mobile-web-app-title", content: appName },
				{ property: "og:site_name", content: appName },
				{ property: "og:locale", content: locale },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:image", content: ogImage },
				{ property: "og:image:width", content: "1200" },
				{ property: "og:image:height", content: "630" },
				{ property: "og:type", content: "website" },
				...(appUrl ? [{ property: "og:url", content: appUrl }] : []),
				...(ogLogo ? [{ property: "og:logo", content: ogLogo }] : []),
				{ name: "twitter:card", content: "summary_large_image" },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: ogImage },
			],
			links: [
				// Whitelabel and customer GEO deployments render an icon + system-font name
				// instead, so the wordmark font is never used there.
				...(!geoCustomer && usesWordmarkFont(branding)
					? [
							{
								rel: "preload",
								as: "font",
								type: "font/woff2",
								href: titanOneFont,
								// Inside a conditional spread the literal widens to `string`,
								// which doesn't satisfy React's `CrossOrigin` union.
								crossOrigin: "anonymous" as const,
							},
						]
					: []),
				{ rel: "stylesheet", href: appCss },
				{ rel: "manifest", href: "/api/manifest" },
				...resolveIconLinks(hasCustomIcon, branding?.icon, geoCustomer),
			],
			scripts,
		};
	},
	component: RootComponent,
});

function RootComponent() {
	const { envValidation, clientConfig, consentRegion } = Route.useRouteContext();
	const clarityProjectId = clientConfig?.analytics?.clarityProjectId;
	const posthogKey = clientConfig?.analytics?.posthogKey;
	const mode = clientConfig?.mode;
	const asksForConsent = isElmoHosted(mode);
	// Null until the browser resolves it — the time-zone fallback would read the
	// server's own zone during SSR.
	const [consentRequired, setConsentRequired] = useState<boolean | null>(null);

	useEffect(() => {
		const required = asksForConsent ? isConsentRequired(consentRegion ?? null) : false;
		if (asksForConsent) setConsentRequired(required);

		const stops = [
			posthogKey ? initAnalytics(posthogKey, required) : undefined,
			clarityProjectId ? initClarity(clarityProjectId, required) : undefined,
			asksForConsent ? initAdTags(required) : undefined,
		];
		return () => {
			for (const stop of stops) stop?.();
		};
	}, [posthogKey, clarityProjectId, asksForConsent, consentRegion]);

	const pathname = useLocation({ select: (location) => location.pathname });
	useEffect(() => {
		if (mode === "demo" || (mode === "cloud" && CLOUD_AD_PAGE_VIEW_PATHS.has(pathname))) trackAdPageView(pathname);
	}, [mode, pathname]);

	useEffect(() => {
		if (!clientConfig) return;
		initCrisp(clientConfig.analytics?.crispWebsiteId, clientConfig.mode);
	}, [clientConfig]);

	const htmlLang = isGeoCustomerConfig(clientConfig) ? "zh-CN" : "en";

	// Only swap in the missing-env page once we actually know env is invalid —
	// envValidation is absent while a navigation's root beforeLoad is in flight.
	if (envValidation && !envValidation.isValid) {
		return (
			<html lang={htmlLang}>
				<head>
					<HeadContent />
				</head>
				<body className="font-sans antialiased">
					<MissingEnvPage mode={envValidation.mode} missing={envValidation.missing} />
					<Scripts />
				</body>
			</html>
		);
	}

	return (
		<html lang={htmlLang}>
			<head>
				<HeadContent />
			</head>
			<body className="font-sans antialiased">
				<Outlet />
				{asksForConsent && consentRequired !== null && (
					<CookieConsentBanner consentRequired={consentRequired} policyHref={legalUrl("cookies")} />
				)}
				<TanStackDevtools plugins={[queryDevtools]} />
				<Scripts />
			</body>
		</html>
	);
}
