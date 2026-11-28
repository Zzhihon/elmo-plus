import { DEFAULT_APP_NAME } from "@workspace/config/constants";
import { routeSubjects } from "@/lib/route-subject";

export const GEO_DEFAULT_APP_NAME = "GEOnautix";

interface RouteMatchContext {
	context?: {
		clientConfig?: {
			mode?: string;
			geoWorkspaceEnabled?: boolean;
			branding?: { name?: string; url?: string; icon?: string };
		};
	};
}

export function isGeoCustomerConfig(clientConfig?: { mode?: string; geoWorkspaceEnabled?: boolean }): boolean {
	return clientConfig?.mode === "local" && clientConfig?.geoWorkspaceEnabled === true;
}

export function getAppName(match: RouteMatchContext): string {
	const clientConfig = match.context?.clientConfig;
	const name = clientConfig?.branding?.name;
	if (isGeoCustomerConfig(clientConfig)) {
		return name && name !== DEFAULT_APP_NAME ? name : GEO_DEFAULT_APP_NAME;
	}
	return name || DEFAULT_APP_NAME;
}

export function buildTitle(pageName: string, opts: { appName: string; subject?: string }): string {
	if (opts.subject) {
		return `${pageName} | ${opts.subject} · ${opts.appName}`;
	}
	return `${pageName} · ${opts.appName}`;
}

interface HeadArgs {
	match: RouteMatchContext & { staticData?: { crumb?: string } };
	matches: Array<{ routeId: string; context?: unknown; loaderData?: unknown }>;
}

export function pageHead(page: { title?: string; description?: string }) {
	return ({ match, matches }: HeadArgs) => {
		const { organization, brand } = routeSubjects(matches);
		const name = page.title ?? match.staticData?.crumb;
		const appName = getAppName(match);
		return {
			meta: [
				{ title: name ? buildTitle(name, { appName, subject: brand?.name ?? organization?.name }) : appName },
				...(page.description ? [{ name: "description", content: page.description }] : []),
			],
		};
	};
}
