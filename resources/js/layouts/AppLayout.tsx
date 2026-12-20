import { Link, router, usePage } from '@inertiajs/react';
import {
    AppWindow,
    Box,
    Globe,
    LayoutDashboard,
    LogOut,
    Moon,
    Package,
    Search,
    Server,
    Settings,
    Sun,
    Terminal,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarRail,
    SidebarTrigger,
} from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CommandPalette } from '@/components/workspace/CommandPalette';
import { useTheme } from '@/hooks/use-theme';
import type { SharedPageProps } from '@/types/labstead';

export interface BreadcrumbCrumb {
    label: string;
    href?: string;
}

interface AppLayoutProps {
    breadcrumbs: BreadcrumbCrumb[];
    children: ReactNode;
}

const SETTINGS_ALIASES = ['/settings', '/github', '/cloudflare', '/ssh-keys'];

export default function AppLayout({ breadcrumbs, children }: AppLayoutProps) {
    const page = usePage<SharedPageProps>();
    const { url, props } = page;
    const { theme, toggleTheme } = useTheme();
    const [paletteOpen, setPaletteOpen] = useState(false);

    const appName = props.name || 'Labstead';
    const user = props.auth?.user ?? null;
    const fleet = props.fleet ?? null;
    const onlineCount = fleet?.online_servers ?? 0;
    const totalCount = fleet?.total_servers ?? 0;
    const allOnline = totalCount > 0 && onlineCount === totalCount;

    useEffect(() => {
        if (typeof props.status === 'string' && props.status.length > 0) {
            toast.success(props.status);
        }
    }, [props.status]);

    const navGroups = [
        {
            label: 'Workspace',
            items: [
                { title: 'Command Center', href: '/', icon: LayoutDashboard },
                { title: 'Apps', href: '/apps', icon: AppWindow },
                { title: 'Sites', href: '/sites', icon: Globe },
                { title: 'Containers', href: '/containers', icon: Box },
            ],
        },
        {
            label: 'Infrastructure',
            items: [
                {
                    title: 'Servers',
                    href: '/servers',
                    icon: Server,
                    badge: totalCount > 0 ? `${onlineCount}/${totalCount}` : undefined,
                },
                { title: 'Registries', href: '/registries', icon: Package },
                {
                    title: 'Automation',
                    href: '/playbooks',
                    icon: Terminal,
                    aliases: ['/inventory-groups'],
                },
            ],
        },
    ];

    const isItemActive = (href: string, aliases?: string[]) => {
        if (href === '/') {
            return url === '/';
        }
        if (url === href || url.startsWith(`${href}/`)) {
            return true;
        }
        return Boolean(aliases?.some((a) => url === a || url.startsWith(`${a}/`)));
    };

    const isSettingsActive = SETTINGS_ALIASES.some((path) => url === path || url.startsWith(`${path}/`));
    const isAccountActive = url === '/account' || url.startsWith('/account/');

    const initials = (user?.name || 'Admin')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');

    const handleLogout = () => {
        router.delete('/logout');
    };

    return (
        <TooltipProvider>
            <SidebarProvider>
                <Sidebar collapsible="icon">
                    <SidebarHeader className="border-sidebar-border border-b py-2.5">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton size="lg" asChild className="h-9 px-2">
                                    <Link href="/">
                                        <div className="bg-primary text-primary-foreground flex aspect-square size-7 items-center justify-center rounded-md">
                                            <Box className="size-3.5" />
                                        </div>
                                        <div className="grid flex-1 text-left leading-tight">
                                            <span className="truncate text-[13px] font-semibold tracking-tight">
                                                {appName}
                                            </span>
                                            <span className="text-muted-foreground truncate font-mono text-[10px]">
                                                homelab · v0.1.0
                                            </span>
                                        </div>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarHeader>

                    <SidebarContent className="gap-2 py-2.5">
                        {navGroups.map((group) => (
                            <SidebarGroup key={group.label} className="py-1">
                                <SidebarGroupLabel className="text-[10px] font-medium tracking-wider uppercase opacity-65">
                                    {group.label}
                                </SidebarGroupLabel>
                                <SidebarGroupContent>
                                    <SidebarMenu className="gap-0.5">
                                        {group.items.map((item) => {
                                            const Icon = item.icon;
                                            return (
                                                <SidebarMenuItem key={item.href}>
                                                    <SidebarMenuButton
                                                        asChild
                                                        isActive={isItemActive(item.href, item.aliases)}
                                                        tooltip={item.title}
                                                        className="h-8 text-[13px]"
                                                    >
                                                        <Link href={item.href}>
                                                            <Icon />
                                                            <span>{item.title}</span>
                                                        </Link>
                                                    </SidebarMenuButton>
                                                    {item.badge ? (
                                                        <SidebarMenuBadge className="font-mono text-[10px] tabular-nums">
                                                            {item.badge}
                                                        </SidebarMenuBadge>
                                                    ) : null}
                                                </SidebarMenuItem>
                                            );
                                        })}
                                    </SidebarMenu>
                                </SidebarGroupContent>
                            </SidebarGroup>
                        ))}
                    </SidebarContent>

                    <SidebarFooter className="border-sidebar-border gap-1.5 border-t py-2">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={isSettingsActive}
                                    tooltip="Service Settings"
                                    className="h-8 text-[13px]"
                                >
                                    <Link href="/settings">
                                        <Settings />
                                        <span>Service Settings</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <div className="flex items-center gap-1 pt-1">
                                    <SidebarMenuButton
                                        size="lg"
                                        asChild
                                        isActive={isAccountActive}
                                        tooltip="Account Settings"
                                        className="h-8 flex-1 px-2"
                                    >
                                        <Link href="/account">
                                            <Avatar className="size-6 rounded-md">
                                                <AvatarFallback className="rounded-md font-mono text-[10px]">
                                                    {initials || 'AD'}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="grid flex-1 text-left leading-tight">
                                                <span className="truncate text-xs font-medium">
                                                    {user?.name ?? 'Homelab Admin'}
                                                </span>
                                                <span className="text-muted-foreground truncate font-mono text-[10px]">
                                                    {user?.email ?? 'Account settings'}
                                                </span>
                                            </div>
                                        </Link>
                                    </SidebarMenuButton>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        type="button"
                                        className="size-7 shrink-0 group-data-[collapsible=icon]:hidden"
                                        onClick={handleLogout}
                                        aria-label="Sign out"
                                        title="Sign out"
                                    >
                                        <LogOut className="size-3.5" />
                                    </Button>
                                </div>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarFooter>
                    <SidebarRail />
                </Sidebar>

                <SidebarInset>
                    <header className="bg-background/90 sticky top-0 z-10 flex h-11 shrink-0 items-center justify-between gap-2 border-b px-4 backdrop-blur">
                        <div className="flex min-w-0 items-center gap-2">
                            <SidebarTrigger className="-ml-1 size-7" />
                            <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-3.5" />
                            <Breadcrumb>
                                <BreadcrumbList className="text-xs">
                                    {breadcrumbs.map((crumb, idx) => {
                                        const isLast = idx === breadcrumbs.length - 1;
                                        return (
                                            <span key={crumb.label} className="inline-flex items-center gap-1.5">
                                                <BreadcrumbItem>
                                                    {isLast || !crumb.href ? (
                                                        <BreadcrumbPage className="font-medium">
                                                            {crumb.label}
                                                        </BreadcrumbPage>
                                                    ) : (
                                                        <BreadcrumbLink asChild>
                                                            <Link href={crumb.href}>{crumb.label}</Link>
                                                        </BreadcrumbLink>
                                                    )}
                                                </BreadcrumbItem>
                                                {!isLast ? <BreadcrumbSeparator /> : null}
                                            </span>
                                        );
                                    })}
                                </BreadcrumbList>
                            </Breadcrumb>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPaletteOpen(true)}
                                className="bg-muted/50 text-muted-foreground hover:bg-accent hover:text-foreground hidden h-7 items-center gap-2 rounded-md border px-2.5 text-xs transition-colors sm:inline-flex"
                            >
                                <Search className="size-3" />
                                <span className="pr-4">Search fleet...</span>
                                <kbd className="bg-background rounded border px-1 font-mono text-[10px]">⌘K</kbd>
                            </button>

                            <Link
                                href="/servers"
                                className="bg-card hover:bg-accent/60 hidden h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[11px] transition-colors md:inline-flex"
                            >
                                <span
                                    className={
                                        allOnline
                                            ? 'bg-status-success size-1.5 rounded-full'
                                            : totalCount === 0
                                              ? 'bg-muted-foreground size-1.5 rounded-full'
                                              : 'bg-status-warning size-1.5 rounded-full'
                                    }
                                />
                                <span className="tabular-nums">
                                    {onlineCount}/{totalCount} online
                                </span>
                            </Link>

                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                onClick={toggleTheme}
                                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                            >
                                {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
                            </Button>
                        </div>
                    </header>

                    <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-6 py-5">
                        {children}
                    </main>
                </SidebarInset>
            </SidebarProvider>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
            <Toaster position="bottom-right" />
        </TooltipProvider>
    );
}
