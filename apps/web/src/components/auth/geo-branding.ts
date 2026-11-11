import { useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";

/** Only the single-tenant local instance is customer-branded; cloud and demo keep the open-source pitch. */
export function useGeoCustomerBranding() {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	return context.clientConfig?.mode === "local" && context.clientConfig?.geoWorkspaceEnabled === true;
}

export function geoText(geo: boolean, chinese: string, english: string) {
	return geo ? chinese : english;
}
