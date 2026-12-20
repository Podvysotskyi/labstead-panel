import { Head, Link } from '@inertiajs/react';
import { Activity, ArrowUpRight, Box, Cpu, Plus, Server, Terminal } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import { Sparkline } from '@/components/workspace/Sparkline';
import AppLayout from '@/layouts/AppLayout';
import { useFleetLiveUpdates } from '@/lib/echo';
import { type FleetOverviewMetrics, type ServerSummary, formatBytes, formatUptime } from '@/types/labstead';

interface DashboardProps {
    servers: ServerSummary[];
    overview: FleetOverviewMetrics;
}

export default function Dashboard({ servers: initialServers, overview: initialOverview }: DashboardProps) {
    const [servers, setServers] = useState<ServerSummary[]>(initialServers);
    const [cpuHistory, setCpuHistory] = useState<Record<string, number[]>>(() => {
        const init: Record<string, number[]> = {};
        for (const s of initialServers) {
            const pct = s.latest_metrics?.cpu_usage_percent ?? 0;
            init[s.id] = [pct];
        }
        return init;
    });

    useFleetLiveUpdates({
        onStatusChanged: (event) => {
            setServers((prev) =>
                prev.map((server) =>
                    server.id === event.server_id
                        ? {
                              ...server,
                              status: event.status,
                              hostname: event.hostname ?? server.hostname,
                              agent_version: event.agent_version ?? server.agent_version,
                              os_name: event.os_name ?? server.os_name,
                              arch: event.arch ?? server.arch,
                              cpu_cores: event.cpu_cores ?? server.cpu_cores,
                              total_memory_bytes: event.total_memory_bytes ?? server.total_memory_bytes,
                              docker_version: event.docker_version ?? server.docker_version,
                              last_seen_at: event.last_seen_at ?? server.last_seen_at,
                          }
                        : server,
                ),
            );
        },
        onMetricsUpdated: (event) => {
            setServers((prev) =>
                prev.map((server) =>
                    server.id === event.server_id
                        ? {
                              ...server,
                              status: 'online',
                              last_seen_at: event.last_seen_at,
                              latest_metrics: event.metrics,
                          }
                        : server,
                ),
            );
            setCpuHistory((prev) => ({
                ...prev,
                [event.server_id]: [...(prev[event.server_id] ?? []), event.metrics.cpu_usage_percent].slice(-12),
            }));
        },
    });

    const onlineServers = servers.filter((s) => s.status === 'online');
    const totalContainers = servers.reduce((sum, s) => sum + (s.latest_metrics?.containers.total ?? 0), 0);
    const runningContainers = servers.reduce((sum, s) => sum + (s.latest_metrics?.containers.running ?? 0), 0);
    const avgCpu =
        onlineServers.length > 0
            ? Math.round(
                  (onlineServers.reduce((sum, s) => sum + (s.latest_metrics?.cpu_usage_percent ?? 0), 0) /
                      onlineServers.length) *
                      10,
              ) / 10
            : initialOverview.avg_cpu_percent;
    const memUsed = onlineServers.reduce((sum, s) => sum + (s.latest_metrics?.memory_used_bytes ?? 0), 0);
    const memTotal = onlineServers.reduce((sum, s) => sum + (s.latest_metrics?.memory_total_bytes ?? 0), 0);
    const memPct = memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0;

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center' }]}>
            <Head title="Command Center · Labstead" />

            <PageHeader
                title="Command Center"
                description="Live fleet telemetry, enrolled servers, and homelab operational health."
                actions={
                    <>
                        <Button variant="outline" size="sm" asChild>
                            <Link href="/playbooks">
                                <Terminal data-icon="inline-start" />
                                Automation
                            </Link>
                        </Button>
                        <Button size="sm" asChild>
                            <Link href="/servers">
                                <Plus data-icon="inline-start" />
                                Manage Servers
                            </Link>
                        </Button>
                    </>
                }
            />

            <div className="bg-card grid divide-y overflow-hidden rounded-lg border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                <Link
                    href="/servers"
                    className="hover:bg-accent/40 flex items-end justify-between gap-3 px-4 py-3.5 transition-colors"
                >
                    <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                            <Server className="size-3.5" />
                            Fleet Health
                        </span>
                        <span className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                            {onlineServers.length} / {servers.length}
                            <span className="text-status-success ml-1.5 text-xs font-medium">online</span>
                        </span>
                        <span className="text-muted-foreground text-[11px]">
                            {servers.filter((s) => s.status === 'pending').length} pending enrollment
                        </span>
                    </div>
                </Link>

                <div className="flex items-end justify-between gap-3 px-4 py-3.5">
                    <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                            <Cpu className="size-3.5" />
                            Fleet CPU
                        </span>
                        <span className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                            {avgCpu.toFixed(1)}%
                        </span>
                        <span className="text-muted-foreground text-[11px]">
                            Avg across {onlineServers.length} online node{onlineServers.length === 1 ? '' : 's'}
                        </span>
                    </div>
                </div>

                <div className="flex items-end justify-between gap-3 px-4 py-3.5">
                    <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                            <Activity className="size-3.5" />
                            Fleet Memory
                        </span>
                        <span className="font-mono text-xl font-semibold tracking-tight tabular-nums">{memPct}%</span>
                        <span className="text-muted-foreground text-[11px]">
                            {formatBytes(memUsed)} / {formatBytes(memTotal)}
                        </span>
                    </div>
                </div>

                <Link
                    href="/containers"
                    className="hover:bg-accent/40 flex items-end justify-between gap-3 px-4 py-3.5 transition-colors"
                >
                    <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                            <Box className="size-3.5" />
                            Containers
                        </span>
                        <span className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                            {runningContainers}
                            <span className="text-muted-foreground ml-1 text-xs font-normal">/ {totalContainers}</span>
                        </span>
                        <span className="text-muted-foreground text-[11px]">Reported by connected agents</span>
                    </div>
                </Link>
            </div>

            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-sm font-semibold">Server Pulse</h2>
                        <p className="text-muted-foreground text-xs">
                            Live telemetry streamed over Reverb <code className="font-mono">private-fleet</code>.
                        </p>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/servers">
                            View All Servers
                            <ArrowUpRight data-icon="inline-end" />
                        </Link>
                    </Button>
                </div>

                {servers.length > 0 ? (
                    <div className="bg-card overflow-hidden rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="pl-4">Server</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>CPU</TableHead>
                                    <TableHead>Memory</TableHead>
                                    <TableHead>Docker</TableHead>
                                    <TableHead>Uptime</TableHead>
                                    <TableHead className="pr-4 text-right">Drill Down</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {servers.map((server) => {
                                    const metrics = server.latest_metrics;
                                    const cpuPct = metrics?.cpu_usage_percent ?? 0;
                                    const serverMemPct =
                                        metrics && metrics.memory_total_bytes > 0
                                            ? Math.round((metrics.memory_used_bytes / metrics.memory_total_bytes) * 100)
                                            : 0;
                                    const trend = cpuHistory[server.id] ?? [cpuPct];

                                    return (
                                        <TableRow key={server.id}>
                                            <TableCell className="pl-4">
                                                <div className="flex flex-col gap-0.5">
                                                    <Link
                                                        href={`/servers/${server.id}`}
                                                        className="font-mono text-xs font-semibold hover:underline"
                                                    >
                                                        {server.name}
                                                    </Link>
                                                    <span className="text-muted-foreground font-mono text-[11px]">
                                                        {server.ip_address ?? server.hostname ?? 'Awaiting host info'}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={server.status} />
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <span className="w-11 font-mono text-xs tabular-nums">
                                                        {server.status === 'online' ? `${cpuPct.toFixed(1)}%` : '—'}
                                                    </span>
                                                    {trend.length > 1 ? <Sparkline data={trend} tone="info" /> : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="min-w-[140px]">
                                                {metrics && server.status === 'online' ? (
                                                    <div className="flex flex-col gap-1">
                                                        <Progress value={serverMemPct} className="h-1.5" />
                                                        <span className="text-muted-foreground font-mono text-[10px] tabular-nums">
                                                            {formatBytes(metrics.memory_used_bytes)} /{' '}
                                                            {formatBytes(metrics.memory_total_bytes)}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-muted-foreground font-mono text-xs">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {server.docker_version ? (
                                                    <Badge
                                                        variant="outline"
                                                        className="font-mono text-[10px] font-normal"
                                                    >
                                                        v{server.docker_version}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-muted-foreground font-mono text-xs">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground font-mono text-xs tabular-nums">
                                                {server.status === 'online' ? formatUptime(metrics?.uptime_secs) : '—'}
                                            </TableCell>
                                            <TableCell className="pr-4 text-right">
                                                <Button variant="ghost" size="sm" className="h-7 text-xs" asChild>
                                                    <Link href={`/servers/${server.id}`}>
                                                        Inspect
                                                        <ArrowUpRight data-icon="inline-end" />
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState
                        icon={<Server className="size-4" />}
                        title="No servers enrolled yet"
                        description="Add your first homelab server and connect labstead-agent to begin streaming live metrics and opening host shells."
                        action={
                            <Button size="sm" asChild>
                                <Link href="/servers">
                                    <Plus data-icon="inline-start" />
                                    Add Server
                                </Link>
                            </Button>
                        }
                    />
                )}
            </div>
        </AppLayout>
    );
}
