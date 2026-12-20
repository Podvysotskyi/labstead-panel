import { Head, Link, router } from '@inertiajs/react';
import {
    Box,
    MoreHorizontal,
    Pause,
    Pencil,
    Play,
    Plus,
    RefreshCw,
    RotateCw,
    Search,
    Server,
    ShieldAlert,
    Skull,
    Square,
    Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ContainerInspectorSheet } from '@/components/docker/ContainerInspectorSheet';
import { RunContainerDialog } from '@/components/docker/RunContainerDialog';
import { StatusBadge } from '@/components/prototype/StatusBadge';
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
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import AppLayout from '@/layouts/AppLayout';
import {
    type ContainerCreateSpec,
    type ContainerInspectDetail,
    type ContainerOp,
    type FleetContainerItem,
    type FleetServerOption,
    displayContainerName,
    isControlPlaneContainer,
} from '@/types/docker';
import { getCsrfToken } from '@/types/labstead';

interface ContainersIndexProps {
    servers: FleetServerOption[];
    containers: FleetContainerItem[];
}

export default function ContainersIndex({ servers, containers }: ContainersIndexProps) {
    const [search, setSearch] = useState('');
    const [serverFilter, setServerFilter] = useState('all');
    const [ownerFilter, setOwnerFilter] = useState('all');
    const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

    const [inspectTarget, setInspectTarget] = useState<{
        serverId: string;
        serverName: string;
        containerId: string;
    } | null>(null);
    const [pendingRemove, setPendingRemove] = useState<FleetContainerItem | null>(null);

    const [runDialogOpen, setRunDialogOpen] = useState(false);
    const [recreateTarget, setRecreateTarget] = useState<{
        serverId: string;
        containerId: string;
        spec: ContainerCreateSpec;
        managed: boolean;
    } | null>(null);

    const rowKey = (c: FleetContainerItem) => `${c.server_id}::${c.id}`;
    const reloadFleet = () => router.reload({ only: ['servers', 'containers'] });

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return containers.filter((c) => {
            if (serverFilter !== 'all' && c.server_id !== serverFilter) return false;
            const isCp = isControlPlaneContainer(c);
            if (ownerFilter === 'running' && c.state !== 'running') return false;
            if (ownerFilter === 'stopped' && c.state === 'running') return false;
            if (ownerFilter === 'external' && c.managed_by_paas) return false;
            if (ownerFilter === 'paas' && (!c.managed_by_paas || isCp)) return false;
            if (ownerFilter === 'control_plane' && !isCp) return false;
            if (!q) return true;
            return (
                displayContainerName(c).toLowerCase().includes(q) ||
                c.image.toLowerCase().includes(q) ||
                c.server_name.toLowerCase().includes(q) ||
                (c.compose_project ?? '').toLowerCase().includes(q)
            );
        });
    }, [containers, ownerFilter, search, serverFilter]);

    const runAction = async (c: FleetContainerItem, op: ContainerOp) => {
        if (isControlPlaneContainer(c) && ['stop', 'pause', 'kill', 'remove'].includes(op)) {
            toast.error('Control Plane containers are protected from Stop/Kill/Remove (ADR-0007).');
            return;
        }
        const res = await fetch(`/servers/${c.server_id}/containers/${encodeURIComponent(c.id)}/actions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ op, force: op === 'remove' }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? `Failed to ${op} ${displayContainerName(c)}.`);
            return;
        }
        toast.success(`Executed "${op}" on ${displayContainerName(c)} (${c.server_name})`);
        reloadFleet();
    };

    const runBulkAction = async (op: ContainerOp) => {
        if (selectedKeys.length === 0) return;
        const byServer = new Map<string, string[]>();
        for (const key of selectedKeys) {
            const [sId, cId] = key.split('::');
            if (!sId || !cId) continue;
            const list = byServer.get(sId) ?? [];
            list.push(cId);
            byServer.set(sId, list);
        }

        let totalSucceeded = 0;
        let totalSkipped = 0;

        for (const [sId, ids] of byServer.entries()) {
            const res = await fetch(`/servers/${sId}/containers/bulk-actions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({ container_ids: ids, op, force: op === 'remove' }),
            });
            if (res.ok) {
                const data = (await res.json().catch(() => ({}))) as {
                    succeeded?: string[];
                    skipped_protected?: string[];
                };
                totalSucceeded += data.succeeded?.length ?? 0;
                totalSkipped += data.skipped_protected?.length ?? 0;
            }
        }

        toast.success(
            `Bulk "${op}": ${totalSucceeded} succeeded${totalSkipped > 0 ? `, ${totalSkipped} protected skipped` : ''}`,
        );
        setSelectedKeys([]);
        reloadFleet();
    };

    const runPullRecreate = async (c: FleetContainerItem) => {
        toast.info(`Pulling latest image & recreating ${displayContainerName(c)}…`);
        const res = await fetch(`/servers/${c.server_id}/containers/${encodeURIComponent(c.id)}/recreates`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ pull_image: true }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? 'Pull & Recreate failed.');
            return;
        }
        toast.success(`Recreated ${displayContainerName(c)} cleanly`);
        reloadFleet();
    };

    const openDuplicateEdit = async (c: FleetContainerItem) => {
        const res = await fetch(`/servers/${c.server_id}/containers/${encodeURIComponent(c.id)}`, {
            headers: { Accept: 'application/json' },
        });
        const data = (await res.json().catch(() => ({}))) as { container?: ContainerInspectDetail; message?: string };
        if (!res.ok || !data.container) {
            toast.error(data.message ?? 'Unable to inspect container config.');
            return;
        }
        setRecreateTarget({
            serverId: c.server_id,
            containerId: c.id,
            spec: data.container.spec,
            managed: data.container.managed_by_paas,
        });
        setRunDialogOpen(true);
    };

    const serverErrors = servers.filter((s) => s.error);
    const onlineCount = servers.filter((s) => s.online).length;

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Containers' }]}>
            <Head title="Containers · Labstead" />

            <PageHeader
                title="Containers"
                description={`Live Portainer-grade container console across ${onlineCount}/${servers.length} online homelab servers.`}
                actions={
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={reloadFleet}>
                            <RefreshCw data-icon="inline-start" />
                            Refresh
                        </Button>
                        <Button
                            size="sm"
                            disabled={onlineCount === 0}
                            onClick={() => {
                                setRecreateTarget(null);
                                setRunDialogOpen(true);
                            }}
                        >
                            <Plus data-icon="inline-start" />
                            Run Container
                        </Button>
                    </div>
                }
            />

            {serverErrors.length > 0 ? (
                <Alert variant="destructive">
                    <AlertTitle className="text-xs font-semibold">Docker unavailable on some servers</AlertTitle>
                    <AlertDescription className="text-xs">
                        {serverErrors.map((s) => `${s.name}: ${s.error}`).join(' · ')}
                    </AlertDescription>
                </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-64">
                        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                        <Input
                            placeholder="Filter name, image, server, compose…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="h-8 pl-8 text-xs"
                        />
                    </div>

                    <Select value={serverFilter} onValueChange={setServerFilter}>
                        <SelectTrigger className="h-8 w-44 text-xs">
                            <SelectValue placeholder="All servers" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                <SelectItem value="all">All servers ({servers.length})</SelectItem>
                                {servers.map((srv) => (
                                    <SelectItem key={srv.id} value={srv.id} className="font-mono text-xs">
                                        {srv.name} ({srv.online ? 'online' : srv.status})
                                    </SelectItem>
                                ))}
                            </SelectGroup>
                        </SelectContent>
                    </Select>

                    <ToggleGroup
                        type="single"
                        value={ownerFilter}
                        onValueChange={(v) => {
                            if (v) setOwnerFilter(v);
                        }}
                        variant="outline"
                        size="sm"
                    >
                        <ToggleGroupItem value="all" className="text-[11px]">
                            All ({containers.length})
                        </ToggleGroupItem>
                        <ToggleGroupItem value="running" className="text-[11px]">
                            Running
                        </ToggleGroupItem>
                        <ToggleGroupItem value="stopped" className="text-[11px]">
                            Stopped
                        </ToggleGroupItem>
                        <ToggleGroupItem value="paas" className="text-[11px]">
                            PaaS
                        </ToggleGroupItem>
                        <ToggleGroupItem value="external" className="text-[11px]">
                            External
                        </ToggleGroupItem>
                        <ToggleGroupItem value="control_plane" className="text-[11px]">
                            System
                        </ToggleGroupItem>
                    </ToggleGroup>
                </div>
            </div>

            {selectedKeys.length > 0 ? (
                <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2">
                    <span className="font-mono text-xs font-medium">{selectedKeys.length} containers selected</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {(['start', 'stop', 'restart', 'pause', 'unpause', 'kill', 'remove'] as ContainerOp[]).map(
                            (op) => (
                                <Button
                                    key={op}
                                    size="sm"
                                    variant={op === 'remove' || op === 'kill' ? 'destructive' : 'outline'}
                                    className="h-7 text-xs capitalize"
                                    onClick={() => void runBulkAction(op)}
                                >
                                    {op}
                                </Button>
                            ),
                        )}
                    </div>
                </div>
            ) : null}

            {filtered.length > 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={filtered.length > 0 && selectedKeys.length === filtered.length}
                                            onCheckedChange={(checked) =>
                                                setSelectedKeys(checked ? filtered.map(rowKey) : [])
                                            }
                                            aria-label="Select all containers"
                                        />
                                    </TableHead>
                                    <TableHead>Container</TableHead>
                                    <TableHead>Server</TableHead>
                                    <TableHead>State</TableHead>
                                    <TableHead>Ownership</TableHead>
                                    <TableHead>Ports</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.map((c) => {
                                    const key = rowKey(c);
                                    const name = displayContainerName(c);
                                    const isCp = isControlPlaneContainer(c);
                                    return (
                                        <TableRow key={key}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={selectedKeys.includes(key)}
                                                    onCheckedChange={(checked) =>
                                                        setSelectedKeys((prev) =>
                                                            checked ? [...prev, key] : prev.filter((k) => k !== key),
                                                        )
                                                    }
                                                    aria-label={`Select ${name}`}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setInspectTarget({
                                                            serverId: c.server_id,
                                                            serverName: c.server_name,
                                                            containerId: c.id,
                                                        })
                                                    }
                                                    className="flex flex-col text-left hover:underline"
                                                >
                                                    <span className="font-mono text-xs font-semibold">{name}</span>
                                                    <span className="text-muted-foreground max-w-[260px] truncate font-mono text-[11px]">
                                                        {c.image}
                                                    </span>
                                                </button>
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/servers/${c.server_id}`}
                                                    className="inline-flex items-center gap-1 font-mono text-xs hover:underline"
                                                >
                                                    <Server className="text-muted-foreground size-3" />
                                                    {c.server_name}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col gap-0.5">
                                                    <StatusBadge
                                                        status={
                                                            c.state === 'running'
                                                                ? 'running'
                                                                : c.state === 'paused'
                                                                  ? 'paused'
                                                                  : 'stopped'
                                                        }
                                                    />
                                                    <span className="text-muted-foreground text-[11px]">
                                                        {c.status}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {isCp ? (
                                                        <Badge
                                                            variant="secondary"
                                                            className="gap-1 font-mono text-[10px]"
                                                        >
                                                            <ShieldAlert className="size-3" />
                                                            Control Plane
                                                        </Badge>
                                                    ) : c.managed_by_paas ? (
                                                        <Badge variant="default" className="font-mono text-[10px]">
                                                            PaaS Managed
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="font-mono text-[10px]">
                                                            External
                                                        </Badge>
                                                    )}
                                                    {c.compose_project ? (
                                                        <Badge
                                                            variant="secondary"
                                                            className="font-mono text-[10px] font-normal"
                                                        >
                                                            {c.compose_project}
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="font-mono text-[11px]">
                                                {c.ports.slice(0, 2).join(', ') || '—'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 text-xs"
                                                        onClick={() =>
                                                            setInspectTarget({
                                                                serverId: c.server_id,
                                                                serverName: c.server_name,
                                                                containerId: c.id,
                                                            })
                                                        }
                                                    >
                                                        Inspect
                                                    </Button>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="size-7"
                                                                aria-label={`Actions for ${name}`}
                                                            >
                                                                <MoreHorizontal />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            {c.state !== 'running' ? (
                                                                <DropdownMenuItem
                                                                    onClick={() => void runAction(c, 'start')}
                                                                >
                                                                    <Play className="mr-2 size-3.5" />
                                                                    Start
                                                                </DropdownMenuItem>
                                                            ) : (
                                                                <>
                                                                    <DropdownMenuItem
                                                                        onClick={() => void runAction(c, 'restart')}
                                                                    >
                                                                        <RotateCw className="mr-2 size-3.5" />
                                                                        Restart
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        disabled={isCp}
                                                                        onClick={() => void runAction(c, 'stop')}
                                                                    >
                                                                        <Square className="mr-2 size-3.5" />
                                                                        Stop
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        disabled={isCp}
                                                                        onClick={() => void runAction(c, 'pause')}
                                                                    >
                                                                        <Pause className="mr-2 size-3.5" />
                                                                        Pause
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                disabled={isCp}
                                                                onClick={() => void runPullRecreate(c)}
                                                            >
                                                                <RefreshCw className="mr-2 size-3.5" />
                                                                Pull &amp; Recreate
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                disabled={isCp}
                                                                onClick={() => void openDuplicateEdit(c)}
                                                            >
                                                                <Pencil className="mr-2 size-3.5" />
                                                                Duplicate / Edit
                                                            </DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                disabled={isCp}
                                                                onClick={() => void runAction(c, 'kill')}
                                                            >
                                                                <Skull className="mr-2 size-3.5" />
                                                                Kill
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                disabled={isCp}
                                                                variant="destructive"
                                                                onClick={() => setPendingRemove(c)}
                                                            >
                                                                <Trash2 className="mr-2 size-3.5" />
                                                                Remove
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            ) : (
                <EmptyState
                    icon={<Box className="size-4" />}
                    title={onlineCount === 0 ? 'No online servers connected' : 'No matching containers'}
                    description={
                        onlineCount === 0
                            ? 'Enroll and start labstead-agent on a server to explore and control its Docker containers.'
                            : 'Clear your filters or run a standalone container.'
                    }
                    action={
                        onlineCount === 0 ? (
                            <Button size="sm" asChild>
                                <Link href="/servers">Go to Servers</Link>
                            </Button>
                        ) : (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setSearch('');
                                    setServerFilter('all');
                                    setOwnerFilter('all');
                                }}
                            >
                                Reset Filters
                            </Button>
                        )
                    }
                />
            )}

            <ContainerInspectorSheet
                open={Boolean(inspectTarget)}
                onOpenChange={(open) => {
                    if (!open) setInspectTarget(null);
                }}
                serverId={inspectTarget?.serverId ?? null}
                serverName={inspectTarget?.serverName ?? ''}
                containerId={inspectTarget?.containerId ?? null}
                onDuplicateEdit={(detail) => {
                    if (!inspectTarget) return;
                    setRecreateTarget({
                        serverId: inspectTarget.serverId,
                        containerId: detail.id,
                        spec: detail.spec,
                        managed: detail.managed_by_paas,
                    });
                    setInspectTarget(null);
                    setRunDialogOpen(true);
                }}
                onMutated={reloadFleet}
            />

            <RunContainerDialog
                open={runDialogOpen}
                onOpenChange={setRunDialogOpen}
                servers={servers}
                defaultServerId={recreateTarget?.serverId ?? servers.find((s) => s.online)?.id}
                recreateContainerId={recreateTarget?.containerId ?? null}
                initialSpec={recreateTarget?.spec ?? null}
                isManagedByPaas={recreateTarget?.managed ?? false}
                onSuccess={reloadFleet}
            />

            <AlertDialog open={Boolean(pendingRemove)} onOpenChange={(o) => !o && setPendingRemove(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove container?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Force-remove{' '}
                            <span className="font-mono font-medium">
                                {pendingRemove ? displayContainerName(pendingRemove) : ''}
                            </span>{' '}
                            from {pendingRemove?.server_name}?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (pendingRemove) {
                                    void runAction(pendingRemove, 'remove');
                                    setPendingRemove(null);
                                }
                            }}
                        >
                            Remove Container
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
