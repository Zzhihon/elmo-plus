import { IconArrowRight, IconBriefcase } from "@tabler/icons-react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useGeoCustomerBranding } from "@/components/auth/geo-branding";
import FullPageCard from "@/components/full-page-card";
import { OrganizationDirectory } from "@/components/organization-directory";
import { defaultGeoWorkspaceOrg } from "@/lib/entry-route";
import { invalidateOrganizations, organizationsQuery } from "@/lib/organizations/queries";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { isGeoCustomerConfig, pageHead } from "@/lib/route-head";
import { syncOrganizationMembershipsFn } from "@/server/organizations";

function OrganizationPickerSkeleton() {
	return (
		<FullPageCard title="" subtitle="">
			<div className="flex min-w-[200px] flex-col space-y-3">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		</FullPageCard>
	);
}

export const Route = createFileRoute("/_authed/app/")({
	pendingComponent: OrganizationPickerSkeleton,
	beforeLoad: async ({ context }) => {
		if (!isGeoCustomerConfig(context.clientConfig)) return;
		const { organizations } = await context.queryClient.ensureQueryData(organizationsQuery);
		const geoOrg = defaultGeoWorkspaceOrg(context.clientConfig, organizations);
		if (geoOrg) {
			throw redirect({
				to: "/app/org/$org/geo/dashboard",
				params: { org: geoOrg.slug },
				replace: true,
			});
		}
	},
	loader: async ({ context }): Promise<OrganizationSummary[]> => {
		// Only whitelabel keeps memberships anywhere else, and asking elsewhere is
		// a round trip that returns false in front of this page's only real read.
		if (context.clientConfig?.mode === "whitelabel" && (await syncOrganizationMembershipsFn())) {
			await invalidateOrganizations(context.queryClient);
		}
		return (await context.queryClient.ensureQueryData(organizationsQuery)).organizations;
	},
	head: pageHead({ title: "Organizations and Brands", description: "Modify organizations or navigate to brands." }),
	component: OrganizationPickerPage,
});

function OrganizationPickerPage() {
	const organizations = Route.useLoaderData();
	const geo = useGeoCustomerBranding();

	if (organizations.length === 0) {
		return (
			<FullPageCard
				title={geo ? "尚未加入任何企业空间" : "No organizations"}
				subtitle={geo ? "当前账号还没有分配所属组织。" : "Your account isn't a member of an organization yet."}
			>
				<p className="text-center text-muted-foreground">
					{geo ? "请联系管理员为你分配组织权限后刷新页面。" : "Ask an admin to invite you, then reload this page."}
				</p>
			</FullPageCard>
		);
	}

	if (geo) {
		return (
			<FullPageCard title="选择工作台" subtitle="选择要进入的企业空间，直接查看 AI 曝光看板。">
				<div className="flex w-full flex-col gap-2">
					{organizations.map((organization) => (
						<Link
							key={organization.id}
							to="/app/org/$org/geo/dashboard"
							params={{ org: organization.slug }}
							className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium transition-colors hover:border-[#0183E4]/50 hover:bg-[#EBF5FF]/50"
						>
							<span className="flex items-center gap-2.5">
								<IconBriefcase className="size-4 text-[#0183E4]" />
								<span>{organization.name}</span>
							</span>
							<IconArrowRight className="size-4 text-muted-foreground" />
						</Link>
					))}
				</div>
			</FullPageCard>
		);
	}

	return (
		<FullPageCard title="Organizations and Brands" subtitle="Modify organizations or navigate to brands.">
			<OrganizationDirectory organizations={organizations} />
		</FullPageCard>
	);
}
