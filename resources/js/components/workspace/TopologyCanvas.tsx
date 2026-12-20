import { Link } from '@inertiajs/react';
import { AppWindow, ArrowRight, Box, Cloud, Globe, Package, Server } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { MOCK_APPS, MOCK_CLOUDFLARE_ACCOUNTS, MOCK_CONTAINERS, MOCK_SERVERS, MOCK_SITES } from '@/data/mock-prototype';
import { cn } from '@/lib/utils';

export function TopologyCanvas() {
    const [focusedServerId, setFocusedServerId] = useState<string | null>(MOCK_SERVERS[0]?.id ?? null);

    const enabledZones = MOCK_CLOUDFLARE_ACCOUNTS.flatMap((acc) => acc.zones.filter((z) => z.enabled));
    const focusedApps = focusedServerId ? MOCK_APPS.filter((a) => a.serverId === focusedServerId) : MOCK_APPS;
    const focusedSites = focusedServerId ? MOCK_SITES.filter((s) => s.serverId === focusedServerId) : MOCK_SITES;
    const focusedExternals = (
        focusedServerId ? MOCK_CONTAINERS.filter((c) => c.serverId === focusedServerId) : MOCK_CONTAINERS
    ).filter((c) => !c.managedByPaas);

    return (
        <div className="bg-card overflow-hidden rounded-lg border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                <div className="flex items-center gap-2">
                    <span className="bg-status-success size-1.5 rounded-full" />
                    <span className="text-xs font-semibold tracking-tight">Live Infrastructure Topology</span>
                    <span className="text-muted-foreground hidden text-[11px] sm:inline">
                        Click a server to trace its ingress, Compose apps, isolated Git sites, external containers, and
                        registry
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    {focusedServerId ? (
                        <button
                            type="button"
                            onClick={() => setFocusedServerId(null)}
                            className="text-muted-foreground hover:text-foreground font-mono text-[11px] underline-offset-4 hover:underline"
                        >
                            Show all servers
                        </button>
                    ) : null}
                </div>
            </div>

            <div className="bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:18px_18px] p-4 sm:p-5">
                <div className="grid items-start gap-4 lg:grid-cols-[240px_1fr_1.15fr]">
                    {/* Column 1: Edge & Ingress */}
                    <div className="flex flex-col gap-2.5">
                        <span className="text-muted-foreground px-1 font-mono text-[10px] font-medium tracking-wider uppercase">
                            01 · Edge &amp; Ingress
                        </span>

                        <Link
                            href="/cloudflare"
                            className="bg-card/95 hover:border-foreground/25 flex flex-col gap-2 rounded-md border p-3 transition-colors"
                        >
                            <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-xs font-medium">
                                    <Cloud className="text-status-info size-3.5" />
                                    Cloudflare Edge
                                </span>
                                <span className="bg-status-success size-1.5 rounded-full" />
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {enabledZones.map((zone) => (
                                    <Badge
                                        key={zone.id}
                                        variant="secondary"
                                        className="font-mono text-[10px] font-normal"
                                    >
                                        {zone.name}
                                    </Badge>
                                ))}
                            </div>
                            <span className="text-muted-foreground font-mono text-[10px]">
                                2 active tunnels · DNS-01 ACME
                            </span>
                        </Link>

                        <div className="bg-card/95 flex flex-col gap-1.5 rounded-md border p-3">
                            <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-xs font-medium">
                                    <Globe className="text-muted-foreground size-3.5" />
                                    Traefik v3 · paas-proxy
                                </span>
                                <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                    LAN TLS
                                </Badge>
                            </div>
                            <span className="text-muted-foreground font-mono text-[10px]">
                                Auto-routes labeled containers on :80 / :443
                            </span>
                        </div>
                    </div>

                    {/* Column 2: Homelab Servers */}
                    <div className="flex flex-col gap-2.5">
                        <span className="text-muted-foreground px-1 font-mono text-[10px] font-medium tracking-wider uppercase">
                            02 · Managed Servers ({MOCK_SERVERS.length})
                        </span>

                        <div className="flex flex-col gap-2">
                            {MOCK_SERVERS.map((server) => {
                                const isFocused = focusedServerId === server.id;
                                return (
                                    <div
                                        key={server.id}
                                        onClick={() => setFocusedServerId(server.id)}
                                        className={cn(
                                            'bg-card/95 cursor-pointer rounded-md border p-3 transition-all',
                                            isFocused
                                                ? 'border-status-info ring-status-info/20 ring-2'
                                                : 'hover:border-foreground/25',
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={
                                                        server.status === 'online'
                                                            ? 'bg-status-success size-2 rounded-full'
                                                            : 'bg-muted-foreground/50 size-2 rounded-full'
                                                    }
                                                />
                                                <span className="font-mono text-xs font-semibold">{server.name}</span>
                                                {server.id === 'pve-docker-01' ? (
                                                    <Badge
                                                        variant="secondary"
                                                        className="font-mono text-[9px] font-normal"
                                                    >
                                                        Host 0
                                                    </Badge>
                                                ) : null}
                                            </div>
                                            <Link
                                                href={`/servers/${server.id}`}
                                                onClick={(e) => e.stopPropagation()}
                                                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px]"
                                            >
                                                Inspect
                                                <ArrowRight className="size-3" />
                                            </Link>
                                        </div>

                                        <div className="text-muted-foreground mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                                            <span>{server.ipAddress}</span>
                                            <span>
                                                CPU {server.metrics.cpuPercent}% · RAM {server.metrics.memPercent}% ·{' '}
                                                {server.metrics.containersRunning} up
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Column 3: Hosted Workloads, External Containers & Zot */}
                    <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between px-1">
                            <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                03 · Workloads {focusedServerId ? `on ${focusedServerId}` : '(All)'}
                            </span>
                            <Link
                                href="/containers"
                                className="text-muted-foreground hover:text-foreground font-mono text-[10px] hover:underline"
                            >
                                All containers →
                            </Link>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                            {focusedApps.map((app) => (
                                <Link
                                    key={app.id}
                                    href={`/apps/${app.id}`}
                                    className="bg-card/95 hover:border-foreground/25 flex flex-col gap-1.5 rounded-md border p-2.5 transition-colors"
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                                            <AppWindow className="text-status-info size-3 shrink-0" />
                                            <span className="truncate">{app.name}</span>
                                        </span>
                                        <span className="bg-status-success size-1.5 shrink-0 rounded-full" />
                                    </div>
                                    <span className="text-muted-foreground truncate font-mono text-[10px]">
                                        Compose · {app.domains[0]?.fqdn ?? `${app.services.length} internal svc`}
                                    </span>
                                </Link>
                            ))}

                            {focusedSites.map((site) => (
                                <Link
                                    key={site.id}
                                    href={`/sites/${site.id}`}
                                    className="bg-card/95 hover:border-foreground/25 flex flex-col gap-1.5 rounded-md border p-2.5 transition-colors"
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                                            <Globe className="text-status-success size-3 shrink-0" />
                                            <span className="truncate">{site.name}</span>
                                        </span>
                                        <span
                                            className={
                                                site.isPaused
                                                    ? 'bg-status-warning size-1.5 shrink-0 rounded-full'
                                                    : 'bg-status-success size-1.5 shrink-0 rounded-full'
                                            }
                                        />
                                    </div>
                                    <span className="text-muted-foreground truncate font-mono text-[10px]">
                                        {site.domains[0]?.fqdn ?? site.repoFullName}
                                    </span>
                                </Link>
                            ))}

                            {focusedExternals.map((c) => (
                                <Link
                                    key={c.id}
                                    href="/containers"
                                    className="bg-card/95 hover:border-foreground/25 flex flex-col gap-1.5 rounded-md border border-dashed p-2.5 transition-colors"
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs font-medium">
                                            <Box className="text-muted-foreground size-3 shrink-0" />
                                            <span className="truncate">{c.name}</span>
                                        </span>
                                        <span
                                            className={
                                                c.state === 'running'
                                                    ? 'bg-status-success size-1.5 shrink-0 rounded-full'
                                                    : 'bg-muted-foreground/50 size-1.5 shrink-0 rounded-full'
                                            }
                                        />
                                    </div>
                                    <span className="text-muted-foreground truncate font-mono text-[10px]">
                                        External · {c.network}
                                    </span>
                                </Link>
                            ))}

                            {!focusedServerId || focusedServerId === 'pve-docker-01' ? (
                                <Link
                                    href="/registries"
                                    className="bg-card/95 hover:border-foreground/25 flex flex-col gap-1.5 rounded-md border p-2.5 transition-colors"
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                                            <Package className="text-status-success size-3 shrink-0" />
                                            <span className="truncate">Project Zot</span>
                                        </span>
                                        <Badge variant="secondary" className="font-mono text-[9px] font-normal">
                                            OCI
                                        </Badge>
                                    </div>
                                    <span className="text-muted-foreground truncate font-mono text-[10px]">
                                        registry.serglab.io · 5 tags
                                    </span>
                                </Link>
                            ) : null}

                            {focusedApps.length === 0 && focusedSites.length === 0 && focusedExternals.length === 0 ? (
                                <div className="bg-card/80 text-muted-foreground col-span-2 flex items-center gap-2 rounded-md border border-dashed p-3 text-xs">
                                    <Server className="size-3.5" />
                                    No running workloads detected on {focusedServerId}.
                                </div>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
