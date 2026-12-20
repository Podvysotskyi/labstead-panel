import { router } from '@inertiajs/react';
import {
    AppWindow,
    Box,
    Cloud,
    CornerDownLeft,
    GitBranch,
    Globe,
    KeyRound,
    Layers,
    LayoutDashboard,
    Moon,
    Package,
    Search,
    Server,
    Settings,
    Sun,
    Terminal,
    User,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MOCK_APPS, MOCK_CONTAINERS, MOCK_PLAYBOOKS, MOCK_SERVERS, MOCK_SITES } from '@/data/mock-prototype';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';

interface CommandItem {
    id: string;
    group: string;
    label: string;
    hint?: string;
    keywords?: string;
    icon: ReactNode;
    onSelect: () => void;
}

interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
    const { theme, toggleTheme } = useTheme();
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const navigate = (href: string) => {
        onOpenChange(false);
        setQuery('');
        router.visit(href);
    };

    const items = useMemo<CommandItem[]>(() => {
        const navItems: CommandItem[] = [
            {
                id: 'nav-dashboard',
                group: 'Workspaces',
                label: 'Command Center',
                hint: '/',
                icon: <LayoutDashboard className="size-3.5" />,
                onSelect: () => navigate('/'),
            },
            {
                id: 'nav-apps',
                group: 'Workspaces',
                label: 'Apps (Docker Compose)',
                hint: '/apps',
                keywords: 'compose stacks yaml',
                icon: <AppWindow className="size-3.5" />,
                onSelect: () => navigate('/apps'),
            },
            {
                id: 'nav-sites',
                group: 'Workspaces',
                label: 'Sites (Git Repositories)',
                hint: '/sites',
                keywords: 'laravel php rust nextjs vite static git',
                icon: <Globe className="size-3.5" />,
                onSelect: () => navigate('/sites'),
            },
            {
                id: 'nav-containers',
                group: 'Workspaces',
                label: 'Containers (Fleet Portainer)',
                hint: '/containers',
                keywords: 'docker portainer external containers',
                icon: <Box className="size-3.5" />,
                onSelect: () => navigate('/containers'),
            },
            {
                id: 'nav-servers',
                group: 'Workspaces',
                label: 'Servers',
                hint: '/servers',
                icon: <Server className="size-3.5" />,
                onSelect: () => navigate('/servers'),
            },
            {
                id: 'nav-registries',
                group: 'Workspaces',
                label: 'Container Registries (Project Zot)',
                hint: '/registries',
                icon: <Package className="size-3.5" />,
                onSelect: () => navigate('/registries'),
            },
            {
                id: 'nav-playbooks',
                group: 'Workspaces',
                label: 'Automation · Playbooks',
                hint: '/playbooks',
                keywords: 'ansible yaml',
                icon: <Terminal className="size-3.5" />,
                onSelect: () => navigate('/playbooks'),
            },
            {
                id: 'nav-groups',
                group: 'Workspaces',
                label: 'Automation · Inventory Groups',
                hint: '/inventory-groups',
                keywords: 'ansible inventory vars',
                icon: <Layers className="size-3.5" />,
                onSelect: () => navigate('/inventory-groups'),
            },
        ];

        const serverItems: CommandItem[] = MOCK_SERVERS.map((srv) => ({
            id: `srv-${srv.id}`,
            group: 'Servers',
            label: srv.name,
            hint: `${srv.ipAddress} · ${srv.status}`,
            keywords: `${srv.hostname} ${srv.groups.join(' ')}`,
            icon: <Server className="size-3.5" />,
            onSelect: () => navigate(`/servers/${srv.id}`),
        }));

        const appItems: CommandItem[] = MOCK_APPS.map((app) => ({
            id: `app-${app.id}`,
            group: 'Apps',
            label: app.name,
            hint: `${app.serverName} · ${app.services.length} svc`,
            keywords: `${app.tags.join(' ')} ${app.description}`,
            icon: <AppWindow className="size-3.5" />,
            onSelect: () => navigate(`/apps/${app.id}`),
        }));

        const siteItems: CommandItem[] = MOCK_SITES.map((site) => ({
            id: `site-${site.id}`,
            group: 'Sites',
            label: site.name,
            hint: `${site.serverName} · ${site.framework.replace('_', ' ')}`,
            keywords: `${site.repoFullName} ${site.tags.join(' ')} ${site.description}`,
            icon: <Globe className="size-3.5" />,
            onSelect: () => navigate(`/sites/${site.id}`),
        }));

        const containerItems: CommandItem[] = MOCK_CONTAINERS.map((c) => ({
            id: `cnt-${c.id}`,
            group: 'Containers',
            label: c.name,
            hint: `${c.serverId} · ${c.managedByPaas ? 'PaaS' : 'External'} · ${c.state}`,
            keywords: `${c.image} ${c.network}`,
            icon: <Box className="size-3.5" />,
            onSelect: () => navigate('/containers'),
        }));

        const playbookItems: CommandItem[] = MOCK_PLAYBOOKS.map((pb) => ({
            id: `pb-${pb.id}`,
            group: 'Playbooks',
            label: pb.name,
            hint: pb.lastRunAt,
            keywords: pb.description,
            icon: <Terminal className="size-3.5" />,
            onSelect: () => navigate('/playbooks'),
        }));

        const settingsItems: CommandItem[] = [
            {
                id: 'acct-settings',
                group: 'Account & Service Settings',
                label: 'Account Settings · Profile, Password & Appearance',
                hint: '/account',
                keywords: 'user profile password theme social linked accounts',
                icon: <User className="size-3.5" />,
                onSelect: () => navigate('/account'),
            },
            {
                id: 'set-general',
                group: 'Account & Service Settings',
                label: 'Service Settings · Control Plane & OAuth Providers',
                hint: '/settings',
                keywords: 'instance endpoint oauth backups updates',
                icon: <Settings className="size-3.5" />,
                onSelect: () => navigate('/settings'),
            },
            {
                id: 'set-github',
                group: 'Account & Service Settings',
                label: 'GitHub App & Webhooks',
                hint: '/github',
                icon: <GitBranch className="size-3.5" />,
                onSelect: () => navigate('/github'),
            },
            {
                id: 'set-cloudflare',
                group: 'Account & Service Settings',
                label: 'Cloudflare Domains & Tunnels',
                hint: '/cloudflare',
                icon: <Cloud className="size-3.5" />,
                onSelect: () => navigate('/cloudflare'),
            },
            {
                id: 'set-ssh',
                group: 'Account & Service Settings',
                label: 'SSH Keys',
                hint: '/ssh-keys',
                icon: <KeyRound className="size-3.5" />,
                onSelect: () => navigate('/ssh-keys'),
            },
            {
                id: 'act-theme',
                group: 'Quick Actions',
                label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
                hint: 'Appearance',
                icon: theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />,
                onSelect: () => {
                    toggleTheme();
                    onOpenChange(false);
                },
            },
            {
                id: 'act-login',
                group: 'Quick Actions',
                label: 'Preview Sign-In Screen',
                hint: '/login',
                icon: <KeyRound className="size-3.5" />,
                onSelect: () => navigate('/login'),
            },
        ];

        return [
            ...navItems,
            ...serverItems,
            ...appItems,
            ...siteItems,
            ...containerItems,
            ...playbookItems,
            ...settingsItems,
        ];
    }, [theme, toggleTheme]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) {
            return items.slice(0, 14);
        }
        return items.filter(
            (item) =>
                item.label.toLowerCase().includes(q) ||
                item.group.toLowerCase().includes(q) ||
                (item.hint ?? '').toLowerCase().includes(q) ||
                (item.keywords ?? '').toLowerCase().includes(q),
        );
    }, [items, query]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, open]);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                onOpenChange(!open);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onOpenChange]);

    const grouped = useMemo(() => {
        const map = new Map<string, Array<{ item: CommandItem; flatIndex: number }>>();
        filtered.forEach((item, flatIndex) => {
            const list = map.get(item.group) ?? [];
            list.push({ item, flatIndex });
            map.set(item.group, list);
        });
        return Array.from(map.entries());
    }, [filtered]);

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                onOpenChange(next);
                if (!next) {
                    setQuery('');
                }
            }}
        >
            <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
                <DialogHeader className="sr-only">
                    <DialogTitle>Command Palette</DialogTitle>
                    <DialogDescription>Jump to any server, app, container, playbook, or setting.</DialogDescription>
                </DialogHeader>

                <div className="flex items-center gap-2 border-b px-3 py-2.5">
                    <Search className="text-muted-foreground size-4 shrink-0" />
                    <Input
                        autoFocus
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
                            } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setActiveIndex((prev) =>
                                    filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
                                );
                            } else if (e.key === 'Enter' && filtered[activeIndex]) {
                                e.preventDefault();
                                filtered[activeIndex].onSelect();
                            }
                        }}
                        placeholder="Jump to server, app, container, playbook, or setting..."
                        className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                    />
                    <kbd className="bg-muted text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px]">
                        ESC
                    </kbd>
                </div>

                <ScrollArea className="max-h-80">
                    <div className="flex flex-col gap-2 p-2">
                        {grouped.length > 0 ? (
                            grouped.map(([groupName, entries]) => (
                                <div key={groupName} className="flex flex-col gap-0.5">
                                    <span className="text-muted-foreground px-2 py-1 text-[10px] font-medium tracking-wider uppercase">
                                        {groupName}
                                    </span>
                                    {entries.map(({ item, flatIndex }) => {
                                        const isActive = flatIndex === activeIndex;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onMouseEnter={() => setActiveIndex(flatIndex)}
                                                onClick={item.onSelect}
                                                className={cn(
                                                    'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                                                    isActive
                                                        ? 'bg-accent text-accent-foreground'
                                                        : 'text-foreground/85 hover:bg-accent/50',
                                                )}
                                            >
                                                <span className="flex min-w-0 items-center gap-2">
                                                    <span className="text-muted-foreground">{item.icon}</span>
                                                    <span className="truncate font-medium">{item.label}</span>
                                                </span>
                                                <span className="flex shrink-0 items-center gap-2">
                                                    {item.hint ? (
                                                        <span className="text-muted-foreground font-mono text-[11px]">
                                                            {item.hint}
                                                        </span>
                                                    ) : null}
                                                    {isActive ? (
                                                        <CornerDownLeft className="text-muted-foreground size-3" />
                                                    ) : null}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            ))
                        ) : (
                            <div className="text-muted-foreground py-8 text-center text-xs">
                                No matches for &ldquo;{query}&rdquo;.
                            </div>
                        )}
                    </div>
                </ScrollArea>

                <div className="text-muted-foreground bg-muted/30 flex items-center justify-between border-t px-3 py-2 text-[11px]">
                    <span className="flex items-center gap-2">
                        <span>↑↓ Navigate</span>
                        <span>·</span>
                        <span>↵ Open</span>
                    </span>
                    <span className="font-mono">⌘K</span>
                </div>
            </DialogContent>
        </Dialog>
    );
}
