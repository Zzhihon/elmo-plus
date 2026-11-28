import { describe, expect, it } from "vitest";
import { defaultGeoWorkspaceOrg, entryRouteForVisitor } from "@/lib/entry-route";

describe("entryRouteForVisitor", () => {
	it("opens cloud on sign-up, whether or not the instance has accounts", () => {
		expect(entryRouteForVisitor({ mode: "cloud", canRegister: true, hasUsers: false })).toBe("/auth/register");
		expect(entryRouteForVisitor({ mode: "cloud", canRegister: true, hasUsers: true })).toBe("/auth/register");
	});

	it("opens an unbootstrapped local instance on sign-up and a bootstrapped one on sign-in", () => {
		expect(entryRouteForVisitor({ mode: "local", canRegister: true, hasUsers: false })).toBe("/auth/register");
		expect(entryRouteForVisitor({ mode: "local", canRegister: false, hasUsers: true })).toBe("/auth/login");
	});

	it("opens demo on sign-in", () => {
		expect(entryRouteForVisitor({ mode: "demo", canRegister: false, hasUsers: true })).toBe("/auth/login");
	});

	it("leaves whitelabel on the home page rather than starting an SSO round trip", () => {
		expect(entryRouteForVisitor({ mode: "whitelabel", canRegister: false, hasUsers: true })).toBeNull();
	});

	it("leaves the home page up when the deployment config has not loaded", () => {
		expect(entryRouteForVisitor(undefined)).toBeNull();
	});
});

describe("defaultGeoWorkspaceOrg", () => {
	const single = [{ slug: "default" }];

	it("picks the sole organization in a single-tenant local GEO instance", () => {
		expect(defaultGeoWorkspaceOrg({ mode: "local", geoWorkspaceEnabled: true }, single)).toEqual({ slug: "default" });
	});

	it("stays on the picker when there are zero or multiple organizations", () => {
		expect(defaultGeoWorkspaceOrg({ mode: "local", geoWorkspaceEnabled: true }, [])).toBeNull();
		expect(
			defaultGeoWorkspaceOrg({ mode: "local", geoWorkspaceEnabled: true }, [{ slug: "a" }, { slug: "b" }]),
		).toBeNull();
	});

	it("does not redirect outside local GEO deployments", () => {
		expect(defaultGeoWorkspaceOrg({ mode: "local", geoWorkspaceEnabled: false }, single)).toBeNull();
		expect(defaultGeoWorkspaceOrg({ mode: "cloud", geoWorkspaceEnabled: true }, single)).toBeNull();
		expect(defaultGeoWorkspaceOrg(undefined, single)).toBeNull();
	});
});
