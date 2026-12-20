import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    Box,
    Copy,
    Cpu,
    HardDrive,
    KeyRound,
    Network,
    Play,
    Power,
    RefreshCw,
    RotateCw,
    Search,
    Settings,
    Square,
    Terminal,
    Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ServerDockerExplorer } from '@/components/docker/ServerDockerExplorer';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { XTermConsole } from '@/components/terminal/XTermConsole';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/workspace/PageHeader';
import { Sparkline } from '@/components/workspace/Sparkline';
import AppLayout from '@/layouts/AppLayout';
import { useFleetLiveUpdates } from '@/lib/echo';
import {
    type EnrollmentSecretFlash,
    type InventoryGroupSummary,
    type ServerSummary,
    type SshKeySummary,
    type SystemdUnit,
    formatBytes,
    formatUptime,
    getCsrfToken,
} from '@/types/labstead';

interface ServerShowProps {
    server: ServerSummary;
    inventory_groups: InventoryGroupSummary[];
    ssh_keys: SshKeySummary[];
    public_url: string;
    enrollment?: EnrollmentSecretFlash | null;
}

export default function ServerShow({
    server: initialServer,
    inventory_groups,
    ssh_keys,
    public_url,
    enrollment = null,
}: ServerShowProps) {
    const [server, setServer] = useState<ServerSummary>(initialServer);
    const [cpuHistory, setCpuHistory] = useState<number[]>(() =>
        initialServer.latest_metrics ? [initialServer.latest_metrics.cpu_usage_percent] : [],
    );

    const [units, setUnits] = useState<SystemdUnit[]>([]);
    const [unitsLoading, setUnitsLoading] = useState(false);
    const [unitsError, setUnitsError] = useState<string | null>(null);
    const [unitSearch, setUnitSearch] = useState('');
    const [busyUnit, setBusyUnit] = useState<string | null>(null);
    const [rebooting, setRebooting] = useState(false);

    useEffect(() => {
        setServer(initialServer);
    }, [initialServer]);

    useFleetLiveUpdates({
        onStatusChanged: (event) => {
            if (event.server_id !== server.id) return;
            setServer((prev) => ({
                ...prev,
                status: event.status,
                hostname: event.hostname ?? prev.hostname,
                agent_version: event.agent_version ?? prev.agent_version,
                os_name: event.os_name ?? prev.os_name,
                arch: event.arch ?? prev.arch,
                cpu_cores: event.cpu_cores ?? prev.cpu_cores,
                total_memory_bytes: event.total_memory_bytes ?? prev.total_memory_bytes,
                docker_version: event.docker_version ?? prev.docker_version,
                last_seen_at: event.last_seen_at ?? prev.last_seen_at,
            }));
        },
        onMetricsUpdated: (event) => {
            if (event.server_id !== server.id) return;
            setServer((prev) => ({
                ...prev,
                status: 'online',
                last_seen_at: event.last_seen_at,
                latest_metrics: event.metrics,
            }));
            setCpuHistory((prev) => [...prev, event.metrics.cpu_usage_percent].slice(-20));
        },
    });

    const editForm = useForm({
        name: server.name,
        description: server.description ?? '',
        ip_address: server.ip_address ?? '',
        ssh_port: server.ssh_port,
        ssh_user: server.ssh_user,
        ssh_key_id: server.ssh_key_id ?? 'none',
        inventory_group_ids: server.group_ids,
    });

    const loadSystemdUnits = useCallback(async () => {
        setUnitsLoading(true);
        setUnitsError(null);
        try {
            const response = await fetch(`/servers/${server.id}/systemd`, {
                headers: { Accept: 'application/json' },
            });
            const data = (await response.json()) as { units?: SystemdUnit[]; message?: string };
            if (!response.ok) {
                setUnitsError(data.message ?? 'Unable to load systemd units.');
                setUnits([]);
            } else {
                setUnits(data.units ?? []);
            }
        } catch (error) {
            setUnitsError(error instanceof Error ? error.message : 'Network error loading systemd units.');
        } finally {
            setUnitsLoading(false);
        }
    }, [server.id]);

    const runSystemdAction = async (unitName: string, op: 'start' | 'stop' | 'restart' | 'reload') => {
        setBusyUnit(unitName);
        try {
            const response = await fetch(`/servers/${server.id}/systemd/${encodeURIComponent(unitName)}/actions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({ op }),
            });
            const data = (await response.json()) as { ok?: boolean; message?: string };
            if (!response.ok || !data.ok) {
                toast.error(data.message ?? `Failed to ${op} ${unitName}`);
            } else {
                toast.success(`Executed ${op} on ${unitName}`);
                void loadSystemdUnits();
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to execute systemd action');
        } finally {
            setBusyUnit(null);
        }
    };

    const handleReboot = async () => {
        setRebooting(true);
        try {
            const response = await fetch(`/servers/${server.id}/reboots`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({ confirm: true }),
            });
            const data = (await response.json()) as { ok?: boolean; message?: string };
            if (!response.ok || !data.ok) {
                toast.error(data.message ?? 'Reboot request failed.');
            } else {
                toast.success(data.message ?? `Reboot triggered on ${server.name}`);
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Network error triggering reboot');
        } finally {
            setRebooting(false);
        }
    };

    const handleSaveSettings = (e: FormEvent) => {
        e.preventDefault();
        editForm.transform((data) => ({
            ...data,
            description: data.description.trim() || null,
            ip_address: data.ip_address.trim() || null,
            ssh_key_id: data.ssh_key_id && data.ssh_key_id !== 'none' ? data.ssh_key_id : null,
        }));
        editForm.patch(`/servers/${server.id}`, { preserveScroll: true });
    };

    const handleRotateToken = () => {
        router.post(`/servers/${server.id}/token`, {}, { preserveScroll: true });
    };

    const handleDeleteServer = () => {
        router.delete(`/servers/${server.id}`);
    };

    const filteredUnits = units.filter((u) => {
        const q = unitSearch.trim().toLowerCase();
        if (!q) return true;
        return u.name.toLowerCase().includes(q) || u.description.toLowerCase().includes(q);
    });

    const metrics = server.latest_metrics;
    const isOnline = server.status === 'online';
    const memPct =
        metrics && metrics.memory_total_bytes > 0
            ? Math.round((metrics.memory_used_bytes / metrics.memory_total_bytes) * 100)
            : 0;
    const wsUrl = public_url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/ws/agent';

    const copyText = (value: string, label: string) => {
        void navigator.clipboard?.writeText(value);
        toast.success(`Copied ${label}`);
    };

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Command Center', href: '/' },
                { label: 'Servers', href: '/servers' },
                { label: server.name },
            ]}
        >
            <Head title={`${server.name} · Servers · Labstead`} />

            <PageHeader
                title={server.name}
                description={
                    server.hostname
                        ? `${server.hostname} · ${server.os_name ?? 'Linux'} (${server.arch ?? 'unknown'})`
                        : server.description || 'Awaiting labstead-agent handshake'
                }
                actions={
                    <div className="flex items-center gap-2">
                        <StatusBadge status={server.status} />
                        <Button variant="outline" size="sm" asChild>
                            <Link href="/servers">
                                <ArrowLeft data-icon="inline-start" />
                                All Servers
                            </Link>
                        </Button>
                    </div>
                }
            />

            {enrollment ? (
                <Alert className="border-status-info/40 bg-card">
                    <KeyRound className="size-4" />
                    <AlertTitle className="text-xs font-semibold">New Rotated Agent Token (Shown Once)</AlertTitle>
                    <AlertDescription className="mt-2 flex flex-col gap-2 text-xs">
                        <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-[11px]">
                            <span className="truncate">{enrollment.token}</span>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-6 shrink-0 text-[11px]"
                                onClick={() => copyText(enrollment.token, 'rotated agent token')}
                            >
                                <Copy data-icon="inline-start" />
                                Copy Token
                            </Button>
                        </div>
                        <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-[11px]">
                            <span className="truncate">
                                labstead-agent --control-plane-url &quot;{wsUrl}&quot; --token &quot;
                                {enrollment.token}&quot;
                            </span>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-6 shrink-0 text-[11px]"
                                onClick={() =>
                                    copyText(
                                        `labstead-agent --control-plane-url "${wsUrl}" --token "${enrollment.token}"`,
                                        'agent CLI command',
                                    )
                                }
                            >
                                <Copy data-icon="inline-start" />
                                Copy CLI
                            </Button>
                        </div>
                    </AlertDescription>
                </Alert>
            ) : null}

            <Tabs
                defaultValue="overview"
                onValueChange={(tab) => {
                    if (tab === 'systemd' && units.length === 0 && !unitsLoading && isOnline) {
                        void loadSystemdUnits();
                    }
                }}
                className="flex flex-col gap-5"
            >
                <TabsList className="w-fit">
                    <TabsTrigger value="overview" className="text-xs">
                        <Activity className="mr-1.5 size-3.5" />
                        Overview
                    </TabsTrigger>
                    <TabsTrigger value="docker" className="text-xs">
                        <Box className="mr-1.5 size-3.5" />
                        Docker Explorer
                    </TabsTrigger>
                    <TabsTrigger value="terminal" className="text-xs">
                        <Terminal className="mr-1.5 size-3.5" />
                        Host Terminal
                    </TabsTrigger>
                    <TabsTrigger value="systemd" className="text-xs">
                        <RefreshCw className="mr-1.5 size-3.5" />
                        Systemd
                    </TabsTrigger>
                    <TabsTrigger value="settings" className="text-xs">
                        <Settings className="mr-1.5 size-3.5" />
                        Settings
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="mt-0 flex flex-col gap-5">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5 text-xs">
                                    <Cpu className="size-3.5" /> CPU Usage
                                </CardDescription>
                                <CardTitle className="flex items-end justify-between font-mono text-2xl tabular-nums">
                                    <span>
                                        {isOnline && metrics ? `${metrics.cpu_usage_percent.toFixed(1)}%` : '—'}
                                    </span>
                                    {cpuHistory.length > 1 ? <Sparkline data={cpuHistory} tone="info" /> : null}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-muted-foreground font-mono text-[11px]">
                                {isOnline && metrics
                                    ? `Load ${metrics.load_avg_1m.toFixed(2)} · ${metrics.load_avg_5m.toFixed(2)} · ${metrics.load_avg_15m.toFixed(2)}`
                                    : `${server.cpu_cores ?? 0} cores`}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5 text-xs">
                                    <Activity className="size-3.5" /> Memory
                                </CardDescription>
                                <CardTitle className="font-mono text-2xl tabular-nums">
                                    {isOnline && metrics ? `${memPct}%` : '—'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex flex-col gap-1.5">
                                <Progress value={isOnline ? memPct : 0} className="h-1.5" />
                                <span className="text-muted-foreground font-mono text-[11px]">
                                    {isOnline && metrics
                                        ? `${formatBytes(metrics.memory_used_bytes)} / ${formatBytes(metrics.memory_total_bytes)}`
                                        : formatBytes(server.total_memory_bytes)}
                                </span>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5 text-xs">
                                    <Network className="size-3.5" /> Network I/O
                                </CardDescription>
                                <CardTitle className="font-mono text-lg tabular-nums">
                                    {isOnline && metrics ? `↓ ${formatBytes(metrics.network.rx_bytes)}` : '—'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-muted-foreground font-mono text-[11px]">
                                {isOnline && metrics ? `↑ ${formatBytes(metrics.network.tx_bytes)} total` : 'Offline'}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5 text-xs">
                                    <HardDrive className="size-3.5" /> Runtime &amp; Uptime
                                </CardDescription>
                                <CardTitle className="font-mono text-2xl tabular-nums">
                                    {isOnline && metrics ? formatUptime(metrics.uptime_secs) : '—'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-muted-foreground font-mono text-[11px]">
                                Docker {server.docker_version ?? 'not detected'} · {metrics?.containers.running ?? 0}{' '}
                                running
                            </CardContent>
                        </Card>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm">Host Identity</CardTitle>
                                <CardDescription className="text-xs">
                                    Reported by <code className="font-mono">labstead-agent</code> on connect.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-2 text-xs">
                                {[
                                    ['Server UUID', server.id],
                                    ['Hostname', server.hostname ?? '—'],
                                    ['IP Address', server.ip_address ?? '—'],
                                    ['Operating System', server.os_name ?? '—'],
                                    ['Kernel', server.kernel_version ?? '—'],
                                    ['Architecture', server.arch ?? '—'],
                                    ['Agent Version', server.agent_version ?? '—'],
                                    ['Token Prefix', `${server.token_prefix}…`],
                                ].map(([label, value]) => (
                                    <div
                                        key={label}
                                        className="flex items-center justify-between gap-4 border-b py-1.5 last:border-b-0"
                                    >
                                        <span className="text-muted-foreground">{label}</span>
                                        <span className="truncate font-mono text-[11px]">{value}</span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm">Mounted Filesystems</CardTitle>
                                <CardDescription className="text-xs">
                                    Live disk usage reported in the latest heartbeat.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-col gap-3">
                                {metrics && metrics.disks.length > 0 ? (
                                    metrics.disks.map((disk) => {
                                        const pct =
                                            disk.total_bytes > 0
                                                ? Math.round((disk.used_bytes / disk.total_bytes) * 100)
                                                : 0;
                                        return (
                                            <div key={disk.mount_point} className="flex flex-col gap-1">
                                                <div className="flex items-center justify-between font-mono text-xs">
                                                    <span className="truncate">{disk.mount_point}</span>
                                                    <span className="text-muted-foreground text-[11px] tabular-nums">
                                                        {formatBytes(disk.used_bytes)} / {formatBytes(disk.total_bytes)}{' '}
                                                        ({pct}%)
                                                    </span>
                                                </div>
                                                <Progress value={pct} className="h-1.5" />
                                            </div>
                                        );
                                    })
                                ) : (
                                    <p className="text-muted-foreground text-xs">
                                        Connect <code className="font-mono">labstead-agent</code> to stream disk
                                        metrics.
                                    </p>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="docker" className="mt-0">
                    <ServerDockerExplorer serverId={server.id} serverName={server.name} online={isOnline} />
                </TabsContent>

                <TabsContent value="terminal" className="mt-0">
                    <XTermConsole serverId={server.id} serverName={server.name} online={isOnline} />
                </TabsContent>

                <TabsContent value="systemd" className="mt-0 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="relative w-full max-w-xs">
                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                            <Input
                                value={unitSearch}
                                onChange={(e) => setUnitSearch(e.target.value)}
                                placeholder="Filter systemd services…"
                                className="h-8 pl-8 text-xs"
                            />
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={!isOnline || unitsLoading}
                            onClick={() => void loadSystemdUnits()}
                        >
                            <RefreshCw className={unitsLoading ? 'animate-spin' : ''} data-icon="inline-start" />
                            Refresh Units
                        </Button>
                    </div>

                    {unitsError ? (
                        <Alert variant="destructive">
                            <AlertTitle className="text-xs font-semibold">Systemd Error</AlertTitle>
                            <AlertDescription className="text-xs">{unitsError}</AlertDescription>
                        </Alert>
                    ) : null}

                    <div className="bg-card overflow-hidden rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="pl-4">Unit</TableHead>
                                    <TableHead>State</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="pr-4 text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredUnits.length > 0 ? (
                                    filteredUnits.map((unit) => {
                                        const busy = busyUnit === unit.name;
                                        return (
                                            <TableRow key={unit.name}>
                                                <TableCell className="pl-4 font-mono text-xs font-medium">
                                                    {unit.name}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="font-mono text-[10px]">
                                                        {unit.active_state}/{unit.sub_state}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-muted-foreground max-w-[360px] truncate text-xs">
                                                    {unit.description}
                                                </TableCell>
                                                <TableCell className="pr-4 text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="size-7"
                                                            title="Start"
                                                            disabled={busy || !isOnline}
                                                            onClick={() => void runSystemdAction(unit.name, 'start')}
                                                        >
                                                            <Play className="size-3.5" />
                                                        </Button>
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="size-7"
                                                            title="Restart"
                                                            disabled={busy || !isOnline}
                                                            onClick={() => void runSystemdAction(unit.name, 'restart')}
                                                        >
                                                            <RotateCw className="size-3.5" />
                                                        </Button>
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="size-7"
                                                            title="Stop"
                                                            disabled={busy || !isOnline}
                                                            onClick={() => void runSystemdAction(unit.name, 'stop')}
                                                        >
                                                            <Square className="size-3.5" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell
                                            colSpan={4}
                                            className="text-muted-foreground py-8 text-center text-xs"
                                        >
                                            {!isOnline
                                                ? 'Server agent is offline.'
                                                : unitsLoading
                                                  ? 'Querying systemd units…'
                                                  : 'No systemd units loaded. Click Refresh Units.'}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </TabsContent>

                <TabsContent value="settings" className="mt-0 flex max-w-2xl flex-col gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm">Server Configuration</CardTitle>
                            <CardDescription className="text-xs">
                                Update display name, SSH connection parameters, and Ansible inventory groups.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveSettings} className="flex flex-col gap-4">
                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="edit-srv-name">Name</FieldLabel>
                                        <Input
                                            id="edit-srv-name"
                                            value={editForm.data.name}
                                            onChange={(e) => editForm.setData('name', e.target.value)}
                                            required
                                        />
                                        {editForm.errors.name ? <FieldError>{editForm.errors.name}</FieldError> : null}
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="edit-srv-desc">Description</FieldLabel>
                                        <Input
                                            id="edit-srv-desc"
                                            value={editForm.data.description}
                                            onChange={(e) => editForm.setData('description', e.target.value)}
                                        />
                                    </Field>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <Field className="sm:col-span-2">
                                            <FieldLabel htmlFor="edit-srv-ip">LAN IP / FQDN</FieldLabel>
                                            <Input
                                                id="edit-srv-ip"
                                                value={editForm.data.ip_address}
                                                onChange={(e) => editForm.setData('ip_address', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="edit-srv-port">SSH Port</FieldLabel>
                                            <Input
                                                id="edit-srv-port"
                                                type="number"
                                                value={editForm.data.ssh_port}
                                                onChange={(e) =>
                                                    editForm.setData('ssh_port', Number(e.target.value) || 22)
                                                }
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="edit-srv-user">SSH User</FieldLabel>
                                            <Input
                                                id="edit-srv-user"
                                                value={editForm.data.ssh_user}
                                                onChange={(e) => editForm.setData('ssh_user', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel>SSH Key</FieldLabel>
                                            <Select
                                                value={editForm.data.ssh_key_id}
                                                onValueChange={(val) => editForm.setData('ssh_key_id', val)}
                                            >
                                                <SelectTrigger className="text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectGroup>
                                                        <SelectItem value="none">None</SelectItem>
                                                        {ssh_keys.map((key) => (
                                                            <SelectItem key={key.id} value={key.id}>
                                                                {key.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectGroup>
                                                </SelectContent>
                                            </Select>
                                        </Field>
                                    </div>
                                    {inventory_groups.length > 0 ? (
                                        <Field>
                                            <FieldLabel>Inventory Groups</FieldLabel>
                                            <div className="flex flex-wrap gap-1.5">
                                                {inventory_groups.map((group) => {
                                                    const selected = editForm.data.inventory_group_ids.includes(
                                                        group.id,
                                                    );
                                                    return (
                                                        <Button
                                                            key={group.id}
                                                            type="button"
                                                            size="sm"
                                                            variant={selected ? 'default' : 'outline'}
                                                            className="h-7 font-mono text-[11px]"
                                                            onClick={() =>
                                                                editForm.setData(
                                                                    'inventory_group_ids',
                                                                    selected
                                                                        ? editForm.data.inventory_group_ids.filter(
                                                                              (id) => id !== group.id,
                                                                          )
                                                                        : [
                                                                              ...editForm.data.inventory_group_ids,
                                                                              group.id,
                                                                          ],
                                                                )
                                                            }
                                                        >
                                                            {group.name}
                                                        </Button>
                                                    );
                                                })}
                                            </div>
                                        </Field>
                                    ) : null}
                                </FieldGroup>

                                <div>
                                    <Button type="submit" size="sm" disabled={editForm.processing}>
                                        {editForm.processing ? 'Saving…' : 'Save Changes'}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm">Agent Token &amp; Host Power</CardTitle>
                            <CardDescription className="text-xs">
                                Rotate credentials immediately or initiate a controlled host reboot.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-2">
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm">
                                        <KeyRound data-icon="inline-start" />
                                        Rotate Agent Token
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Rotate agent token for {server.name}?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            The current agent session will be disconnected immediately and the old token
                                            invalidated. Update the server&apos;s config with the new token.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleRotateToken}>Rotate Token</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>

                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" disabled={!isOnline || rebooting}>
                                        <Power data-icon="inline-start" />
                                        Reboot Host
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Reboot {server.name}?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            Sends <code className="font-mono">systemctl reboot</code> via{' '}
                                            <code className="font-mono">labstead-agent</code>. Running workloads will
                                            restart when the host returns.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => void handleReboot()}>
                                            Confirm Reboot
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>

                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm">
                                        <Trash2 data-icon="inline-start" />
                                        Remove Server
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Remove server "{server.name}"?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            Disconnects the agent and removes this server record from Labstead.
                                            Workloads on the host continue running uninterrupted.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction
                                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                            onClick={handleDeleteServer}
                                        >
                                            Remove Server
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
