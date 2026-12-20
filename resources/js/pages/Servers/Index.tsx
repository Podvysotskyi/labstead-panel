import { Head, Link, useForm } from '@inertiajs/react';
import { Activity, ArrowUpRight, Copy, Cpu, HardDrive, KeyRound, Plus, Search, Server, Terminal } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import { Sparkline } from '@/components/workspace/Sparkline';
import AppLayout from '@/layouts/AppLayout';
import { useFleetLiveUpdates } from '@/lib/echo';
import { cn } from '@/lib/utils';
import {
    type EnrollmentSecretFlash,
    type InventoryGroupSummary,
    type ServerSummary,
    type SshKeySummary,
    formatBytes,
    formatUptime,
} from '@/types/labstead';

interface ServersIndexProps {
    servers: ServerSummary[];
    inventory_groups: InventoryGroupSummary[];
    ssh_keys: SshKeySummary[];
    public_url: string;
    enrollment?: EnrollmentSecretFlash | null;
}

export default function ServersIndex({
    servers: initialServers,
    inventory_groups,
    ssh_keys,
    public_url,
    enrollment = null,
}: ServersIndexProps) {
    const [servers, setServers] = useState<ServerSummary[]>(initialServers);
    const [selectedServerId, setSelectedServerId] = useState<string>(
        enrollment?.server_id ?? initialServers[0]?.id ?? '',
    );
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [search, setSearch] = useState('');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [cpuHistory, setCpuHistory] = useState<Record<string, number[]>>({});

    useEffect(() => {
        setServers(initialServers);
        if (enrollment?.server_id) {
            setSelectedServerId(enrollment.server_id);
        }
    }, [initialServers, enrollment]);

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

    const createForm = useForm({
        name: '',
        description: '',
        ip_address: '',
        ssh_port: 22,
        ssh_user: 'root',
        ssh_key_id: '' as string,
        inventory_group_ids: [] as string[],
    });

    const filteredServers = useMemo(() => {
        return servers.filter((server) => {
            const matchesStatus = statusFilter === 'all' || server.status === statusFilter;
            const query = search.trim().toLowerCase();
            const matchesSearch =
                !query ||
                server.name.toLowerCase().includes(query) ||
                (server.ip_address ?? '').toLowerCase().includes(query) ||
                (server.os_name ?? '').toLowerCase().includes(query) ||
                server.group_names.some((g) => g.toLowerCase().includes(query));
            return matchesStatus && matchesSearch;
        });
    }, [servers, statusFilter, search]);

    const selectedServer =
        filteredServers.find((s) => s.id === selectedServerId) ?? filteredServers[0] ?? servers[0] ?? null;

    const handleCreateServer = (e: FormEvent) => {
        e.preventDefault();
        createForm.transform((data) => ({
            ...data,
            ssh_key_id: data.ssh_key_id && data.ssh_key_id !== 'none' ? data.ssh_key_id : null,
        }));
        createForm.post('/servers', {
            preserveScroll: true,
            onSuccess: () => {
                createForm.reset();
                setDialogOpen(false);
            },
        });
    };

    const wsUrl = public_url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/ws/agent';
    const enrolledServer = enrollment ? servers.find((s) => s.id === enrollment.server_id) : null;

    const installSnippet = enrollment
        ? `curl -fsSL ${public_url}/install-agent.sh | sudo LABSTEAD_CONTROL_PLANE_URL="${wsUrl}" LABSTEAD_SERVER_TOKEN="${enrollment.token}" sh`
        : '';
    const localRunSnippet = enrollment
        ? `labstead-agent --control-plane-url "${wsUrl}" --token "${enrollment.token}"`
        : '';

    const copySnippet = (value: string, label: string) => {
        void navigator.clipboard?.writeText(value);
        toast.success(`Copied ${label}`);
    };

    const toggleGroupSelection = (groupId: string) => {
        const current = createForm.data.inventory_group_ids;
        createForm.setData(
            'inventory_group_ids',
            current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId],
        );
    };

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Servers' }]}>
            <Head title="Servers · Labstead" />

            <PageHeader
                title="Servers"
                description="Enrolled homelab servers running native labstead-agent with outbound WebSocket telemetry and host control."
                actions={
                    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm">
                                <Plus data-icon="inline-start" />
                                Add Server
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-lg">
                            <DialogHeader>
                                <DialogTitle>Enroll Homelab Server</DialogTitle>
                                <DialogDescription>
                                    Generates a 256-bit bearer token (stored as SHA-256 hash only) and displays the raw
                                    token once for <code className="font-mono">labstead-agent</code>.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateServer} className="flex flex-col gap-4">
                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="srv-name">Server Name</FieldLabel>
                                        <Input
                                            id="srv-name"
                                            placeholder="pve-docker-01"
                                            value={createForm.data.name}
                                            onChange={(e) => createForm.setData('name', e.target.value)}
                                            required
                                        />
                                        {createForm.errors.name ? (
                                            <FieldError>{createForm.errors.name}</FieldError>
                                        ) : null}
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="srv-desc">Description (optional)</FieldLabel>
                                        <Input
                                            id="srv-desc"
                                            placeholder="Primary Proxmox Docker host"
                                            value={createForm.data.description}
                                            onChange={(e) => createForm.setData('description', e.target.value)}
                                        />
                                    </Field>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <Field className="sm:col-span-2">
                                            <FieldLabel htmlFor="srv-ip">LAN IP / FQDN</FieldLabel>
                                            <Input
                                                id="srv-ip"
                                                placeholder="192.168.10.20"
                                                value={createForm.data.ip_address}
                                                onChange={(e) => createForm.setData('ip_address', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="srv-port">SSH Port</FieldLabel>
                                            <Input
                                                id="srv-port"
                                                type="number"
                                                value={createForm.data.ssh_port}
                                                onChange={(e) =>
                                                    createForm.setData('ssh_port', Number(e.target.value) || 22)
                                                }
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="srv-user">SSH User</FieldLabel>
                                            <Input
                                                id="srv-user"
                                                value={createForm.data.ssh_user}
                                                onChange={(e) => createForm.setData('ssh_user', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel>SSH Key (optional)</FieldLabel>
                                            <Select
                                                value={createForm.data.ssh_key_id || 'none'}
                                                onValueChange={(val) => createForm.setData('ssh_key_id', val)}
                                            >
                                                <SelectTrigger className="text-xs">
                                                    <SelectValue placeholder="None" />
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
                                                    const selected = createForm.data.inventory_group_ids.includes(
                                                        group.id,
                                                    );
                                                    return (
                                                        <Button
                                                            key={group.id}
                                                            type="button"
                                                            size="sm"
                                                            variant={selected ? 'default' : 'outline'}
                                                            className="h-7 font-mono text-[11px]"
                                                            onClick={() => toggleGroupSelection(group.id)}
                                                        >
                                                            {group.name}
                                                        </Button>
                                                    );
                                                })}
                                            </div>
                                            <FieldDescription>
                                                Assign optional Ansible inventory groups.
                                            </FieldDescription>
                                        </Field>
                                    ) : null}
                                </FieldGroup>

                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button type="submit" disabled={createForm.processing}>
                                        {createForm.processing ? 'Creating…' : 'Create & Mint Token'}
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                }
            />

            {enrollment ? (
                <Alert className="border-status-info/40 bg-card">
                    <KeyRound className="size-4" />
                    <AlertTitle className="text-xs font-semibold">
                        One-Time Agent Token for {enrolledServer?.name ?? 'Server'}
                    </AlertTitle>
                    <AlertDescription className="mt-2 flex flex-col gap-3 text-xs">
                        <p className="text-muted-foreground">
                            Copy this bearer token now. Labstead stores only its SHA-256 hash and will not show the raw
                            token again.
                        </p>
                        <div className="flex flex-col gap-2">
                            <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-[11px]">
                                <span className="truncate">{enrollment.token}</span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 shrink-0 text-[11px]"
                                    onClick={() => copySnippet(enrollment.token, 'agent bearer token')}
                                >
                                    <Copy data-icon="inline-start" />
                                    Token
                                </Button>
                            </div>
                            <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-[11px]">
                                <span className="truncate">{installSnippet}</span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 shrink-0 text-[11px]"
                                    onClick={() => copySnippet(installSnippet, 'systemd install command')}
                                >
                                    <Copy data-icon="inline-start" />
                                    systemd Install
                                </Button>
                            </div>
                            <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-mono text-[11px]">
                                <span className="truncate">{localRunSnippet}</span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 shrink-0 text-[11px]"
                                    onClick={() => copySnippet(localRunSnippet, 'local agent run command')}
                                >
                                    <Copy data-icon="inline-start" />
                                    Local Dev CLI
                                </Button>
                            </div>
                        </div>
                    </AlertDescription>
                </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-xs">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter servers by name, IP, OS, group…"
                        className="h-8 pl-8 text-xs"
                    />
                </div>

                <ToggleGroup
                    type="single"
                    value={statusFilter}
                    onValueChange={(val) => val && setStatusFilter(val)}
                    variant="outline"
                    size="sm"
                >
                    <ToggleGroupItem value="all" className="text-xs">
                        All ({servers.length})
                    </ToggleGroupItem>
                    <ToggleGroupItem value="online" className="text-xs">
                        Online ({servers.filter((s) => s.status === 'online').length})
                    </ToggleGroupItem>
                    <ToggleGroupItem value="offline" className="text-xs">
                        Offline ({servers.filter((s) => s.status === 'offline').length})
                    </ToggleGroupItem>
                    <ToggleGroupItem value="pending" className="text-xs">
                        Pending ({servers.filter((s) => s.status === 'pending').length})
                    </ToggleGroupItem>
                </ToggleGroup>
            </div>

            {servers.length > 0 ? (
                <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
                    <ScrollArea className="bg-card h-[560px] rounded-lg border">
                        <div className="flex flex-col divide-y">
                            {filteredServers.map((server) => {
                                const active = selectedServer?.id === server.id;
                                const cpu = server.latest_metrics?.cpu_usage_percent ?? 0;
                                return (
                                    <button
                                        key={server.id}
                                        type="button"
                                        onClick={() => setSelectedServerId(server.id)}
                                        className={cn(
                                            'flex flex-col gap-2 px-4 py-3 text-left transition-colors',
                                            active ? 'bg-accent/70' : 'hover:bg-accent/35',
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="truncate font-mono text-xs font-semibold">
                                                {server.name}
                                            </span>
                                            <StatusBadge status={server.status} />
                                        </div>
                                        <div className="text-muted-foreground flex items-center justify-between font-mono text-[11px]">
                                            <span className="truncate">
                                                {server.ip_address ?? server.hostname ?? 'Unenrolled'}
                                            </span>
                                            <span className="tabular-nums">
                                                {server.status === 'online'
                                                    ? `CPU ${cpu.toFixed(1)}%`
                                                    : server.token_prefix}
                                            </span>
                                        </div>
                                        {server.group_names.length > 0 ? (
                                            <div className="flex flex-wrap gap-1">
                                                {server.group_names.map((group) => (
                                                    <Badge
                                                        key={group}
                                                        variant="outline"
                                                        className="px-1.5 py-0 font-mono text-[10px] font-normal"
                                                    >
                                                        {group}
                                                    </Badge>
                                                ))}
                                            </div>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    </ScrollArea>

                    {selectedServer ? (
                        <div className="bg-card flex flex-col gap-5 rounded-lg border p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                                <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-2">
                                        <h2 className="font-mono text-base font-semibold">{selectedServer.name}</h2>
                                        <StatusBadge status={selectedServer.status} />
                                        {selectedServer.arch ? (
                                            <Badge variant="outline" className="font-mono text-[10px]">
                                                {selectedServer.arch}
                                            </Badge>
                                        ) : null}
                                    </div>
                                    <p className="text-muted-foreground text-xs">
                                        {selectedServer.description ||
                                            selectedServer.os_name ||
                                            'Awaiting initial labstead-agent handshake'}
                                    </p>
                                </div>

                                <Button size="sm" asChild>
                                    <Link href={`/servers/${selectedServer.id}`}>
                                        Open Server Cockpit
                                        <ArrowUpRight data-icon="inline-end" />
                                    </Link>
                                </Button>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="text-muted-foreground flex items-center justify-between text-[11px]">
                                        <span className="flex items-center gap-1">
                                            <Cpu className="size-3" /> CPU
                                        </span>
                                        <span className="font-mono tabular-nums">
                                            {selectedServer.cpu_cores ? `${selectedServer.cpu_cores} cores` : '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-end justify-between">
                                        <span className="font-mono text-lg font-semibold tabular-nums">
                                            {selectedServer.status === 'online' && selectedServer.latest_metrics
                                                ? `${selectedServer.latest_metrics.cpu_usage_percent.toFixed(1)}%`
                                                : '—'}
                                        </span>
                                        {(cpuHistory[selectedServer.id]?.length ?? 0) > 1 ? (
                                            <Sparkline data={cpuHistory[selectedServer.id]} tone="info" />
                                        ) : null}
                                    </div>
                                </div>

                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="text-muted-foreground flex items-center justify-between text-[11px]">
                                        <span className="flex items-center gap-1">
                                            <Activity className="size-3" /> Memory
                                        </span>
                                        <span className="font-mono tabular-nums">
                                            {selectedServer.latest_metrics
                                                ? formatBytes(selectedServer.latest_metrics.memory_total_bytes)
                                                : formatBytes(selectedServer.total_memory_bytes)}
                                        </span>
                                    </div>
                                    {selectedServer.latest_metrics && selectedServer.status === 'online' ? (
                                        <>
                                            <span className="font-mono text-lg font-semibold tabular-nums">
                                                {selectedServer.latest_metrics.memory_total_bytes > 0
                                                    ? `${Math.round((selectedServer.latest_metrics.memory_used_bytes / selectedServer.latest_metrics.memory_total_bytes) * 100)}%`
                                                    : '0%'}
                                            </span>
                                            <Progress
                                                value={
                                                    selectedServer.latest_metrics.memory_total_bytes > 0
                                                        ? (selectedServer.latest_metrics.memory_used_bytes /
                                                              selectedServer.latest_metrics.memory_total_bytes) *
                                                          100
                                                        : 0
                                                }
                                                className="h-1.5"
                                            />
                                        </>
                                    ) : (
                                        <span className="text-muted-foreground font-mono text-lg">—</span>
                                    )}
                                </div>

                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="text-muted-foreground flex items-center justify-between text-[11px]">
                                        <span className="flex items-center gap-1">
                                            <HardDrive className="size-3" /> Uptime &amp; Docker
                                        </span>
                                        <span className="font-mono">
                                            {selectedServer.docker_version
                                                ? `v${selectedServer.docker_version}`
                                                : 'No Docker'}
                                        </span>
                                    </div>
                                    <span className="font-mono text-lg font-semibold tabular-nums">
                                        {selectedServer.status === 'online'
                                            ? formatUptime(selectedServer.latest_metrics?.uptime_secs)
                                            : '—'}
                                    </span>
                                    <span className="text-muted-foreground font-mono text-[10px]">
                                        Agent {selectedServer.agent_version ?? 'not connected'}
                                    </span>
                                </div>
                            </div>

                            <div className="grid gap-2 rounded-md border p-3 text-xs sm:grid-cols-2">
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">Server UUID</span>
                                    <span className="truncate font-mono text-[11px]">{selectedServer.id}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">Token Prefix</span>
                                    <span className="font-mono text-[11px]">{selectedServer.token_prefix}…</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">SSH Target</span>
                                    <span className="font-mono text-[11px]">
                                        {selectedServer.ssh_user}@{selectedServer.ip_address ?? 'unset'}:
                                        {selectedServer.ssh_port}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">OS / Kernel</span>
                                    <span className="truncate font-mono text-[11px]">
                                        {selectedServer.os_name ?? '—'}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Button variant="outline" size="sm" asChild>
                                    <Link href={`/servers/${selectedServer.id}`}>
                                        <Terminal data-icon="inline-start" />
                                        Host Terminal &amp; Systemd
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    ) : null}
                </div>
            ) : (
                <EmptyState
                    icon={<Server className="size-4" />}
                    title="No servers registered"
                    description="Create your first server to mint a 256-bit bearer token and connect labstead-agent over WebSocket."
                    action={
                        <Button size="sm" onClick={() => setDialogOpen(true)}>
                            <Plus data-icon="inline-start" />
                            Add Server
                        </Button>
                    }
                />
            )}
        </AppLayout>
    );
}
