import { useMatches } from "@tanstack/react-router";
import { BRAND_ROUTE_ID, ORG_ROUTE_ID, type RouteSubjects, routeSubjects } from "@/lib/route-subject";

declare module "@tanstack/react-router" {
	interface StaticDataRouteOption {
		crumb?: string;
	}
}

export interface Crumb {
	label: string;
	href: string;
	kind?: "Organization" | "Brand" | "企业" | "品牌";
}

function isGeoMatch(match: { routeId: string; staticData: { shell?: string } }): boolean {
	return match.staticData.shell === "geo" || match.routeId === "/_authed/app/org/$org/geo";
}

function matchToCrumb(
	match: { routeId: string; pathname: string; staticData: { crumb?: string } },
	subjects: RouteSubjects,
	isGeo: boolean,
): Crumb | null {
	if (match.routeId === ORG_ROUTE_ID) {
		const label = subjects.organization?.name;
		return label ? { label, href: match.pathname, kind: isGeo ? "企业" : "Organization" } : null;
	}
	if (match.routeId === BRAND_ROUTE_ID) {
		const label = subjects.brand?.name;
		return label ? { label, href: match.pathname, kind: isGeo ? "品牌" : "Brand" } : null;
	}
	return match.staticData.crumb ? { label: match.staticData.crumb, href: match.pathname } : null;
}

export function useIsGeoRoute(): boolean {
	return useMatches().some(isGeoMatch);
}

export function useBreadcrumbs(): Crumb[] {
	const matches = useMatches();
	const subjects = routeSubjects(matches);
	const isGeo = matches.some(isGeoMatch);

	return matches.flatMap((match): Crumb[] => {
		const crumb = matchToCrumb(match, subjects, isGeo);
		return crumb ? [crumb] : [];
	});
}
