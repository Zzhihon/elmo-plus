import type { DeploymentMode } from "@workspace/config/types";

export type EntryRoute = "/auth/login" | "/auth/register";

interface EntryConfig {
	mode: DeploymentMode;
	canRegister: boolean;
	hasUsers: boolean;
}

export function entryRouteForVisitor(config: EntryConfig | undefined): EntryRoute | null {
	if (!config || config.mode === "whitelabel") return null;
	if (config.canRegister && (config.mode === "cloud" || !config.hasUsers)) return "/auth/register";
	return "/auth/login";
}

export function defaultGeoWorkspaceOrg<T extends { slug: string }>(
	config: { mode?: DeploymentMode; geoWorkspaceEnabled?: boolean } | undefined,
	organizations: readonly T[],
): T | null {
	if (config?.mode !== "local" || config.geoWorkspaceEnabled !== true) return null;
	return organizations.length === 1 ? (organizations[0] ?? null) : null;
}
