import { type Icon, IconChevronRight } from "@tabler/icons-react";
import { Link, type LinkProps, useLocation, useRouter } from "@tanstack/react-router";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@workspace/ui/components/collapsible";
import {
	SidebarGroup,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import { Fragment, useEffect, useState } from "react";
import { activeNavHref } from "@/lib/nav-active";

export interface NavItem {
	title: string;
	link: LinkProps;
	icon?: Icon;
	exact?: boolean;
}

export interface NavGroup {
	label: string;
	items: NavItem[];
	collapsible?: boolean;
	defaultOpen?: boolean;
	storageKey?: string;
	sectionHeader?: string;
}

interface ResolvedNavGroup extends Omit<NavGroup, "items"> {
	items: Array<{ item: NavItem; href: string }>;
}

function NavItems({
	items,
	activeHref,
	onNavigate,
}: {
	items: Array<{ item: NavItem; href: string }>;
	activeHref: string | null;
	onNavigate: () => void;
}) {
	return (
		<SidebarMenu>
			{items.map(({ item, href }) => (
				<SidebarMenuItem key={href}>
					<SidebarMenuButton
						render={<Link {...item.link} onClick={onNavigate} />}
						tooltip={item.title}
						isActive={href === activeHref}
					>
						{item.icon && <item.icon />}
						<span>{item.title}</span>
					</SidebarMenuButton>
				</SidebarMenuItem>
			))}
		</SidebarMenu>
	);
}

function CollapsibleNavGroup({
	group,
	activeHref,
	onNavigate,
}: {
	group: ResolvedNavGroup;
	activeHref: string | null;
	onNavigate: () => void;
}) {
	const hasActiveItem = group.items.some(({ href }) => href === activeHref);
	const [open, setOpen] = useState<boolean>(() => hasActiveItem || (group.defaultOpen ?? false));

	// Hydrate persisted open state after mount to avoid SSR hydration mismatches.
	useEffect(() => {
		if (!group.storageKey) return;
		try {
			const saved = window.localStorage.getItem(group.storageKey);
			if (saved === "true" || saved === "false") {
				setOpen(saved === "true" || hasActiveItem);
			}
		} catch {
			// Ignore storage errors in restricted browsing contexts.
		}
	}, [group.storageKey, hasActiveItem]);

	useEffect(() => {
		if (hasActiveItem) setOpen(true);
	}, [hasActiveItem]);

	const handleOpenChange = (nextOpen: boolean) => {
		setOpen(nextOpen);
		if (!group.storageKey) return;
		try {
			window.localStorage.setItem(group.storageKey, String(nextOpen));
		} catch {
			// Ignore storage errors in restricted browsing contexts.
		}
	};

	return (
		<Collapsible open={open} onOpenChange={handleOpenChange}>
			<SidebarGroup className="py-0.5">
				<CollapsibleTrigger
					className={cn(
						"text-sidebar-foreground/75 ring-sidebar-ring hover:bg-sidebar-accent/60 hover:text-sidebar-foreground flex h-8 w-full cursor-pointer items-center rounded-md px-2 text-xs font-medium outline-hidden transition-colors focus-visible:ring-2 group-data-[collapsible=icon]:hidden",
						hasActiveItem && "text-sidebar-accent-foreground",
					)}
				>
					<span className="truncate">{group.label}</span>
					<IconChevronRight
						className={cn(
							"ml-auto size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-150",
							open && "rotate-90",
						)}
					/>
				</CollapsibleTrigger>
				<CollapsibleContent className="pt-0.5">
					<NavItems items={group.items} activeHref={activeHref} onNavigate={onNavigate} />
				</CollapsibleContent>
			</SidebarGroup>
		</Collapsible>
	);
}

export function NavMain({ groups }: { groups: NavGroup[] }) {
	const router = useRouter();
	const { setOpenMobile } = useSidebar();
	const { pathname } = useLocation();
	const closeMobile = () => setOpenMobile(false);

	const resolved: ResolvedNavGroup[] = groups.map((group) => ({
		...group,
		items: group.items.map((item) => ({ item, href: router.buildLocation(item.link).pathname })),
	}));

	const activeHref = activeNavHref(
		resolved.flatMap((group) => group.items.map(({ item, href }) => ({ href, exact: item.exact }))),
		pathname,
	);

	return (
		<>
			{resolved.map((group) => (
				<Fragment key={group.storageKey ?? group.label}>
					{group.sectionHeader && (
						<div className="mx-2 mt-2 mb-0.5 border-t border-sidebar-border pt-2.5 group-data-[collapsible=icon]:hidden">
							<div className="px-2 text-[11px] font-semibold tracking-wider text-muted-foreground/80">
								{group.sectionHeader}
							</div>
						</div>
					)}
					{group.collapsible ? (
						<CollapsibleNavGroup group={group} activeHref={activeHref} onNavigate={closeMobile} />
					) : (
						<SidebarGroup>
							<SidebarGroupLabel>{group.label}</SidebarGroupLabel>
							<NavItems items={group.items} activeHref={activeHref} onNavigate={closeMobile} />
						</SidebarGroup>
					)}
				</Fragment>
			))}
		</>
	);
}
