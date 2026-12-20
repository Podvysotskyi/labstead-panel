import {
    Box,
    Download,
    HardDrive,
    Layers,
    MoreHorizontal,
    Network,
    Pause,
    Pencil,
    Play,
    Plus,
    RefreshCw,
    RotateCw,
    Search,
    ShieldAlert,
    Skull,
    Square,
    Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useServerStreamSubscription } from '@/lib/echo';
import {
    type ContainerCreateSpec,
    type ContainerInfo,
    type ContainerInspectDetail,
    type ContainerOp,
    type ImageInfo,
    type NetworkInfo,
    type PruneResult,
    type SystemDfInfo,
    type VolumeInfo,
    displayContainerName,
    isControlPlaneContainer,
} from '@/types/docker';
import { formatBytes, getCsrfToken } from '@/types/labstead';

interface ServerDockerExplorerProps {
    serverId: string;
    serverName: string;
    online: boolean;
}

export function ServerDockerExplorer({ serverId, serverName, online }: ServerDockerExplorerProps) {
    const [subTab, setSubTab] = useState('containers');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [containers, setContainers] = useState<ContainerInfo[]>([]);
    const [images, setImages] = useState<ImageInfo[]>([]);
    const [volumes, setVolumes] = useState<VolumeInfo[]>([]);
    const [networks, setNetworks] = useState<NetworkInfo[]>([]);
    const [df, setDf] = useState<SystemDfInfo | null>(null);

    // Containers filter + selection
    const [search, setSearch] = useState('');
    const [ownerFilter, setOwnerFilter] = useState('all');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [inspectId, setInspectId] = useState<string | null>(null);
    const [pendingRemove, setPendingRemove] = useState<ContainerInfo | null>(null);

    // Run / Duplicate-Edit modal
    const [runDialogOpen, setRunDialogOpen] = useState(false);
    const [recreateTarget, setRecreateTarget] = useState<{
        id: string;
        spec: ContainerCreateSpec;
        managed: boolean;
    } | null>(null);

    // Pull image modal + live stream
    const [pullOpen, setPullOpen] = useState(false);
    const [pullImageRef, setPullImageRef] = useState('');
    const [pullStreamId, setPullStreamId] = useState<string | null>(null);
    const [pullLines, setPullLines] = useState<string[]>([]);

    // Create volume modal
    const [volOpen, setVolOpen] = useState(false);
    const [volName, setVolName] = useState('');

    // Create network modal
    const [netOpen, setNetOpen] = useState(false);
    const [netName, setNetName] = useState('');
    const [netDriver, setNetDriver] = useState<'bridge' | 'macvlan' | 'ipvlan'>('bridge');
    const [netSubnet, setNetSubnet] = useState('');
    const [netGateway, setNetGateway] = useState('');
    const [netInternal, setNetInternal] = useState(false);
    const [netAttachable, setNetAttachable] = useState(true);

    // Prune checkboxes
    const [pruneContainers, setPruneContainers] = useState(true);
    const [pruneImages, setPruneImages] = useState(true);
    const [pruneVolumes, setPruneVolumes] = useState(false);
    const [pruneNetworks, setPruneNetworks] = useState(true);
    const [pruning, setPruning] = useState(false);

    const loadTab = useCallback(
        async (target: string) => {
            if (!online) return;
            setLoading(true);
            setError(null);
            try {
                if (target === 'containers') {
                    const res = await fetch(`/servers/${serverId}/containers`, {
                        headers: { Accept: 'application/json' },
                    });
                    const data = (await res.json()) as { containers?: ContainerInfo[]; message?: string };
                    if (!res.ok) setError(data.message ?? 'Unable to load containers.');
                    else setContainers(data.containers ?? []);
                } else if (target === 'images') {
                    const res = await fetch(`/servers/${serverId}/images`, { headers: { Accept: 'application/json' } });
                    const data = (await res.json()) as { images?: ImageInfo[]; message?: string };
                    if (!res.ok) setError(data.message ?? 'Unable to load images.');
                    else setImages(data.images ?? []);
                } else if (target === 'volumes') {
                    const res = await fetch(`/servers/${serverId}/volumes`, {
                        headers: { Accept: 'application/json' },
                    });
                    const data = (await res.json()) as { volumes?: VolumeInfo[]; message?: string };
                    if (!res.ok) setError(data.message ?? 'Unable to load volumes.');
                    else setVolumes(data.volumes ?? []);
                } else if (target === 'networks') {
                    const res = await fetch(`/servers/${serverId}/networks`, {
                        headers: { Accept: 'application/json' },
                    });
                    const data = (await res.json()) as { networks?: NetworkInfo[]; message?: string };
                    if (!res.ok) setError(data.message ?? 'Unable to load networks.');
                    else setNetworks(data.networks ?? []);
                } else if (target === 'system') {
                    const res = await fetch(`/servers/${serverId}/docker-prunes`, {
                        headers: { Accept: 'application/json' },
                    });
                    const data = (await res.json()) as { df?: SystemDfInfo; message?: string };
                    if (!res.ok) setError(data.message ?? 'Unable to load Docker disk usage.');
                    else setDf(data.df ?? null);
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Network error.');
            } finally {
                setLoading(false);
            }
        },
        [online, serverId],
    );

    useEffect(() => {
        if (online) {
            void loadTab(subTab);
        }
    }, [loadTab, online, subTab]);

    useServerStreamSubscription(serverId, pullStreamId, {
        onChunk: (ev) => {
            setPullLines((prev) => [...prev, ev.data.trimEnd()].slice(-200));
        },
        onClosed: (ev) => {
            setPullStreamId(null);
            if (ev.error) {
                toast.error(`Image pull failed: ${ev.error}`);
            } else {
                toast.success('Image pull complete');
                void loadTab('images');
            }
        },
    });

    const filteredContainers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return containers.filter((c) => {
            const isCp = isControlPlaneContainer(c);
            if (ownerFilter === 'running' && c.state !== 'running') return false;
            if (ownerFilter === 'stopped' && c.state === 'running') return false;
            if (ownerFilter === 'paas' && (!c.managed_by_paas || isCp)) return false;
            if (ownerFilter === 'external' && c.managed_by_paas) return false;
            if (!q) return true;
            return (
                displayContainerName(c).toLowerCase().includes(q) ||
                c.image.toLowerCase().includes(q) ||
                (c.compose_project ?? '').toLowerCase().includes(q)
            );
        });
    }, [containers, ownerFilter, search]);

    const runContainerOp = async (container: ContainerInfo, op: ContainerOp, removeVolumes = false) => {
        const res = await fetch(`/servers/${serverId}/containers/${encodeURIComponent(container.id)}/actions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ op, force: op === 'remove', remove_volumes: removeVolumes }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? `Failed to ${op} container.`);
            return;
        }
        toast.success(`Executed "${op}" on ${displayContainerName(container)}`);
        void loadTab('containers');
    };

    const runBulkOp = async (op: ContainerOp) => {
        if (selectedIds.length === 0) return;
        const res = await fetch(`/servers/${serverId}/containers/bulk-actions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ container_ids: selectedIds, op, force: op === 'remove' }),
        });
        const data = (await res.json().catch(() => ({}))) as {
            succeeded?: string[];
            skipped_protected?: string[];
            message?: string;
        };
        if (!res.ok) {
            toast.error(data.message ?? 'Bulk action failed.');
            return;
        }
        const okCount = data.succeeded?.length ?? 0;
        const skipCount = data.skipped_protected?.length ?? 0;
        toast.success(
            `Bulk "${op}": ${okCount} succeeded${skipCount > 0 ? `, ${skipCount} protected control-plane skipped` : ''}`,
        );
        setSelectedIds([]);
        void loadTab('containers');
    };

    const runPullRecreate = async (container: ContainerInfo) => {
        toast.info(`Pulling latest image & recreating ${displayContainerName(container)}…`);
        const res = await fetch(`/servers/${serverId}/containers/${encodeURIComponent(container.id)}/recreates`, {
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
        toast.success(`Recreated ${displayContainerName(container)} cleanly`);
        void loadTab('containers');
    };

    const openDuplicateEditFromRow = async (container: ContainerInfo) => {
        const res = await fetch(`/servers/${serverId}/containers/${encodeURIComponent(container.id)}`, {
            headers: { Accept: 'application/json' },
        });
        const data = (await res.json().catch(() => ({}))) as { container?: ContainerInspectDetail; message?: string };
        if (!res.ok || !data.container) {
            toast.error(data.message ?? 'Unable to load container config.');
            return;
        }
        setRecreateTarget({
            id: container.id,
            spec: data.container.spec,
            managed: data.container.managed_by_paas,
        });
        setRunDialogOpen(true);
    };

    const handlePullImage = async () => {
        if (!pullImageRef.trim()) return;
        setPullLines([`Requesting pull for ${pullImageRef.trim()}…`]);
        const res = await fetch(`/servers/${serverId}/images`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ image: pullImageRef.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as { stream_id?: string; message?: string };
        if (!res.ok) {
            toast.error(data.message ?? 'Failed to start image pull.');
            return;
        }
        if (data.stream_id) {
            setPullStreamId(data.stream_id);
        }
        toast.info(`Pulling ${pullImageRef.trim()}…`);
    };

    const handleCreateVolume = async () => {
        if (!volName.trim()) return;
        const res = await fetch(`/servers/${serverId}/volumes`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ name: volName.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? 'Failed to create volume.');
            return;
        }
        toast.success(`Created volume "${volName.trim()}"`);
        setVolName('');
        setVolOpen(false);
        void loadTab('volumes');
    };

    const handleCreateNetwork = async () => {
        if (!netName.trim()) return;
        const res = await fetch(`/servers/${serverId}/networks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({
                name: netName.trim(),
                driver: netDriver,
                subnet: netSubnet.trim() || null,
                gateway: netGateway.trim() || null,
                is_internal: netInternal,
                is_attachable: netAttachable,
            }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? 'Failed to create network.');
            return;
        }
        toast.success(`Created Docker network "${netName.trim()}"`);
        setNetName('');
        setNetSubnet('');
        setNetGateway('');
        setNetOpen(false);
        void loadTab('networks');
    };

    const handlePrune = async () => {
        setPruning(true);
        try {
            const res = await fetch(`/servers/${serverId}/docker-prunes`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({
                    containers: pruneContainers,
                    images: pruneImages,
                    volumes: pruneVolumes,
                    networks: pruneNetworks,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as { result?: PruneResult; message?: string };
            if (!res.ok || !data.result) {
                toast.error(data.message ?? 'Docker prune failed.');
                return;
            }
            toast.success(`Pruned Docker resources — reclaimed ${formatBytes(data.result.space_reclaimed_bytes)}`);
            void loadTab('system');
        } finally {
            setPruning(false);
        }
    };

    if (!online) {
        return (
            <Alert>
                <AlertTitle className="text-xs font-semibold">Server agent offline</AlertTitle>
                <AlertDescription className="text-xs">
                    Connect <code className="font-mono">labstead-agent</code> on {serverName} to inspect and manage
                    Docker containers, images, volumes, and networks.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <Tabs value={subTab} onValueChange={setSubTab} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <TabsList className="w-fit flex-wrap">
                        <TabsTrigger value="containers" className="text-xs">
                            <Box className="mr-1.5 size-3.5" />
                            Containers ({containers.length})
                        </TabsTrigger>
                        <TabsTrigger value="images" className="text-xs">
                            <Layers className="mr-1.5 size-3.5" />
                            Images ({images.length})
                        </TabsTrigger>
                        <TabsTrigger value="volumes" className="text-xs">
                            <HardDrive className="mr-1.5 size-3.5" />
                            Volumes ({volumes.length})
                        </TabsTrigger>
                        <TabsTrigger value="networks" className="text-xs">
                            <Network className="mr-1.5 size-3.5" />
                            Networks ({networks.length})
                        </TabsTrigger>
                        <TabsTrigger value="system" className="text-xs">
                            <Trash2 className="mr-1.5 size-3.5" />
                            System Prune
                        </TabsTrigger>
                    </TabsList>

                    <Button variant="outline" size="sm" onClick={() => void loadTab(subTab)} disabled={loading}>
                        <RefreshCw className={loading ? 'animate-spin' : undefined} data-icon="inline-start" />
                        Refresh
                    </Button>
                </div>

                {error ? (
                    <Alert variant="destructive">
                        <AlertTitle className="text-xs font-semibold">Docker RPC error</AlertTitle>
                        <AlertDescription className="text-xs">{error}</AlertDescription>
                    </Alert>
                ) : null}

                {/* CONTAINERS TAB */}
                <TabsContent value="containers" className="mt-0 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative w-60">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                                <Input
                                    placeholder="Filter containers…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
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
                                    All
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
                            </ToggleGroup>
                        </div>

                        <Button
                            size="sm"
                            onClick={() => {
                                setRecreateTarget(null);
                                setRunDialogOpen(true);
                            }}
                        >
                            <Plus data-icon="inline-start" />
                            Run Container
                        </Button>
                    </div>

                    {selectedIds.length > 0 ? (
                        <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
                            <span className="font-mono text-xs font-medium">{selectedIds.length} selected</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {(
                                    ['start', 'stop', 'restart', 'pause', 'unpause', 'kill', 'remove'] as ContainerOp[]
                                ).map((op) => (
                                    <Button
                                        key={op}
                                        size="sm"
                                        variant={op === 'remove' || op === 'kill' ? 'destructive' : 'outline'}
                                        className="h-7 text-xs capitalize"
                                        onClick={() => void runBulkOp(op)}
                                    >
                                        {op}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    <Card>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={
                                                    filteredContainers.length > 0 &&
                                                    selectedIds.length === filteredContainers.length
                                                }
                                                onCheckedChange={(checked) =>
                                                    setSelectedIds(checked ? filteredContainers.map((c) => c.id) : [])
                                                }
                                                aria-label="Select all containers"
                                            />
                                        </TableHead>
                                        <TableHead>Container</TableHead>
                                        <TableHead>State</TableHead>
                                        <TableHead>Ownership</TableHead>
                                        <TableHead>Ports</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredContainers.length > 0 ? (
                                        filteredContainers.map((c) => {
                                            const name = displayContainerName(c);
                                            const isCp = isControlPlaneContainer(c);
                                            return (
                                                <TableRow key={c.id}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={selectedIds.includes(c.id)}
                                                            onCheckedChange={(checked) =>
                                                                setSelectedIds((prev) =>
                                                                    checked
                                                                        ? [...prev, c.id]
                                                                        : prev.filter((id) => id !== c.id),
                                                                )
                                                            }
                                                            aria-label={`Select ${name}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <button
                                                            type="button"
                                                            onClick={() => setInspectId(c.id)}
                                                            className="flex flex-col text-left hover:underline"
                                                        >
                                                            <span className="font-mono text-xs font-semibold">
                                                                {name}
                                                            </span>
                                                            <span className="text-muted-foreground max-w-[260px] truncate font-mono text-[11px]">
                                                                {c.image}
                                                            </span>
                                                        </button>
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
                                                                    System
                                                                </Badge>
                                                            ) : c.managed_by_paas ? (
                                                                <Badge
                                                                    variant="default"
                                                                    className="font-mono text-[10px]"
                                                                >
                                                                    PaaS
                                                                </Badge>
                                                            ) : (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="font-mono text-[10px]"
                                                                >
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
                                                                onClick={() => setInspectId(c.id)}
                                                            >
                                                                Inspect
                                                            </Button>
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="size-7"
                                                                        aria-label={`More actions for ${name}`}
                                                                    >
                                                                        <MoreHorizontal />
                                                                    </Button>
                                                                </DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end">
                                                                    {c.state !== 'running' ? (
                                                                        <DropdownMenuItem
                                                                            onClick={() =>
                                                                                void runContainerOp(c, 'start')
                                                                            }
                                                                        >
                                                                            <Play className="mr-2 size-3.5" />
                                                                            Start
                                                                        </DropdownMenuItem>
                                                                    ) : (
                                                                        <>
                                                                            <DropdownMenuItem
                                                                                onClick={() =>
                                                                                    void runContainerOp(c, 'restart')
                                                                                }
                                                                            >
                                                                                <RotateCw className="mr-2 size-3.5" />
                                                                                Restart
                                                                            </DropdownMenuItem>
                                                                            <DropdownMenuItem
                                                                                disabled={isCp}
                                                                                onClick={() =>
                                                                                    void runContainerOp(c, 'stop')
                                                                                }
                                                                            >
                                                                                <Square className="mr-2 size-3.5" />
                                                                                Stop
                                                                            </DropdownMenuItem>
                                                                            <DropdownMenuItem
                                                                                disabled={isCp}
                                                                                onClick={() =>
                                                                                    void runContainerOp(c, 'pause')
                                                                                }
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
                                                                        onClick={() => void openDuplicateEditFromRow(c)}
                                                                    >
                                                                        <Pencil className="mr-2 size-3.5" />
                                                                        Duplicate / Edit
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        disabled={isCp}
                                                                        onClick={() => void runContainerOp(c, 'kill')}
                                                                    >
                                                                        <Skull className="mr-2 size-3.5" />
                                                                        Kill (SIGKILL)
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
                                        })
                                    ) : (
                                        <TableRow>
                                            <TableCell
                                                colSpan={6}
                                                className="text-muted-foreground py-8 text-center text-xs"
                                            >
                                                No containers found on {serverName}.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* IMAGES TAB */}
                <TabsContent value="images" className="mt-0 flex flex-col gap-3">
                    <div className="flex justify-end">
                        <Dialog open={pullOpen} onOpenChange={setPullOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Download data-icon="inline-start" />
                                    Pull Image
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-lg">
                                <DialogHeader>
                                    <DialogTitle>Pull Docker Image on {serverName}</DialogTitle>
                                    <DialogDescription>Streams live layer pull progress over Reverb.</DialogDescription>
                                </DialogHeader>
                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="pull-ref">Image Reference</FieldLabel>
                                        <Input
                                            id="pull-ref"
                                            placeholder="nginx:alpine or ghcr.io/org/app:latest"
                                            className="font-mono text-xs"
                                            value={pullImageRef}
                                            onChange={(e) => setPullImageRef(e.target.value)}
                                        />
                                    </Field>
                                </FieldGroup>
                                {pullLines.length > 0 ? (
                                    <pre className="bg-console text-console-foreground max-h-52 overflow-auto rounded-md border p-3 font-mono text-[11px]">
                                        {pullLines.join('\n')}
                                    </pre>
                                ) : null}
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setPullOpen(false)}>
                                        Close
                                    </Button>
                                    <Button
                                        disabled={!pullImageRef.trim() || Boolean(pullStreamId)}
                                        onClick={() => void handlePullImage()}
                                    >
                                        {pullStreamId ? 'Pulling…' : 'Start Pull'}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Card>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Tags</TableHead>
                                        <TableHead>ID</TableHead>
                                        <TableHead>Size</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Remove</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {images.map((img) => (
                                        <TableRow key={img.id}>
                                            <TableCell className="font-mono text-xs">
                                                {img.repo_tags.length > 0 ? img.repo_tags.join(', ') : '<none>:<none>'}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground font-mono text-[11px]">
                                                {img.id.replace('sha256:', '').slice(0, 12)}
                                            </TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">
                                                {formatBytes(img.size_bytes)}
                                            </TableCell>
                                            <TableCell>
                                                <Badge
                                                    variant={img.in_use ? 'secondary' : 'outline'}
                                                    className="text-[10px]"
                                                >
                                                    {img.in_use ? 'In Use' : 'Unused'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    disabled={img.in_use}
                                                    aria-label="Remove image"
                                                    onClick={async () => {
                                                        const res = await fetch(
                                                            `/servers/${serverId}/images/${encodeURIComponent(img.id)}`,
                                                            {
                                                                method: 'DELETE',
                                                                headers: {
                                                                    Accept: 'application/json',
                                                                    'X-XSRF-TOKEN': getCsrfToken(),
                                                                },
                                                            },
                                                        );
                                                        if (res.ok) {
                                                            toast.success('Removed image');
                                                            void loadTab('images');
                                                        } else {
                                                            toast.error('Failed to remove image');
                                                        }
                                                    }}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* VOLUMES TAB */}
                <TabsContent value="volumes" className="mt-0 flex flex-col gap-3">
                    <div className="flex justify-end">
                        <Dialog open={volOpen} onOpenChange={setVolOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus data-icon="inline-start" />
                                    Create Volume
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Create Docker Volume</DialogTitle>
                                    <DialogDescription>Create a named volume on {serverName}.</DialogDescription>
                                </DialogHeader>
                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="vol-name">Volume Name</FieldLabel>
                                        <Input
                                            id="vol-name"
                                            placeholder="app_data"
                                            className="font-mono text-xs"
                                            value={volName}
                                            onChange={(e) => setVolName(e.target.value)}
                                        />
                                    </Field>
                                </FieldGroup>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setVolOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button onClick={() => void handleCreateVolume()}>Create Volume</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Card>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Name</TableHead>
                                        <TableHead>Driver</TableHead>
                                        <TableHead>Attached Containers</TableHead>
                                        <TableHead className="text-right">Remove</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {volumes.map((v) => (
                                        <TableRow key={v.name}>
                                            <TableCell className="font-mono text-xs font-medium">{v.name}</TableCell>
                                            <TableCell className="font-mono text-xs">{v.driver}</TableCell>
                                            <TableCell className="text-muted-foreground font-mono text-[11px]">
                                                {v.attached_containers.length > 0
                                                    ? v.attached_containers.join(', ')
                                                    : 'Unused'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    disabled={v.in_use}
                                                    aria-label={`Remove volume ${v.name}`}
                                                    onClick={async () => {
                                                        const res = await fetch(
                                                            `/servers/${serverId}/volumes/${encodeURIComponent(v.name)}`,
                                                            {
                                                                method: 'DELETE',
                                                                headers: {
                                                                    Accept: 'application/json',
                                                                    'X-XSRF-TOKEN': getCsrfToken(),
                                                                },
                                                            },
                                                        );
                                                        if (res.ok) {
                                                            toast.success(`Removed volume "${v.name}"`);
                                                            void loadTab('volumes');
                                                        } else {
                                                            toast.error('Failed to remove volume');
                                                        }
                                                    }}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* NETWORKS TAB */}
                <TabsContent value="networks" className="mt-0 flex flex-col gap-3">
                    <div className="flex justify-end">
                        <Dialog open={netOpen} onOpenChange={setNetOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus data-icon="inline-start" />
                                    Create Custom Network
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Create Custom Docker Network</DialogTitle>
                                    <DialogDescription>
                                        Persisted in Labstead and tagged with labstead.network.managed=true.
                                    </DialogDescription>
                                </DialogHeader>
                                <FieldGroup>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="net-name">Network Name</FieldLabel>
                                            <Input
                                                id="net-name"
                                                placeholder="homelab-internal"
                                                className="font-mono text-xs"
                                                value={netName}
                                                onChange={(e) => setNetName(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="net-driver">Driver</FieldLabel>
                                            <Select
                                                value={netDriver}
                                                onValueChange={(v) =>
                                                    setNetDriver(v as 'bridge' | 'macvlan' | 'ipvlan')
                                                }
                                            >
                                                <SelectTrigger id="net-driver" className="font-mono text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectGroup>
                                                        <SelectItem value="bridge">bridge</SelectItem>
                                                        <SelectItem value="macvlan">macvlan</SelectItem>
                                                        <SelectItem value="ipvlan">ipvlan</SelectItem>
                                                    </SelectGroup>
                                                </SelectContent>
                                            </Select>
                                        </Field>
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="net-subnet">Subnet CIDR (optional)</FieldLabel>
                                            <Input
                                                id="net-subnet"
                                                placeholder="172.30.0.0/24"
                                                className="font-mono text-xs"
                                                value={netSubnet}
                                                onChange={(e) => setNetSubnet(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="net-gw">Gateway (optional)</FieldLabel>
                                            <Input
                                                id="net-gw"
                                                placeholder="172.30.0.1"
                                                className="font-mono text-xs"
                                                value={netGateway}
                                                onChange={(e) => setNetGateway(e.target.value)}
                                            />
                                        </Field>
                                    </div>
                                    <Field orientation="horizontal">
                                        <Switch id="net-int" checked={netInternal} onCheckedChange={setNetInternal} />
                                        <FieldLabel htmlFor="net-int">
                                            Internal only (block outbound internet)
                                        </FieldLabel>
                                    </Field>
                                    <Field orientation="horizontal">
                                        <Switch
                                            id="net-att"
                                            checked={netAttachable}
                                            onCheckedChange={setNetAttachable}
                                        />
                                        <FieldLabel htmlFor="net-att">Attachable by standalone containers</FieldLabel>
                                    </Field>
                                </FieldGroup>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setNetOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button onClick={() => void handleCreateNetwork()}>Create Network</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Card>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Network</TableHead>
                                        <TableHead>Driver &amp; Flags</TableHead>
                                        <TableHead>Subnet</TableHead>
                                        <TableHead>Connected Containers</TableHead>
                                        <TableHead className="text-right">Remove</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {networks.map((net) => (
                                        <TableRow key={net.id}>
                                            <TableCell className="font-mono text-xs font-medium">{net.name}</TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    <Badge variant="outline" className="font-mono text-[10px]">
                                                        {net.driver}
                                                    </Badge>
                                                    {net.system_network ? (
                                                        <Badge variant="secondary" className="text-[10px]">
                                                            Protected
                                                        </Badge>
                                                    ) : net.managed_by_paas ? (
                                                        <Badge variant="default" className="text-[10px]">
                                                            Managed
                                                        </Badge>
                                                    ) : null}
                                                    {net.internal ? (
                                                        <Badge variant="outline" className="text-[10px]">
                                                            internal
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="font-mono text-xs">{net.subnet ?? 'auto'}</TableCell>
                                            <TableCell className="text-muted-foreground font-mono text-[11px]">
                                                {net.containers.length > 0
                                                    ? net.containers.map((c) => c.name).join(', ')
                                                    : 'None'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    disabled={net.system_network || net.containers.length > 0}
                                                    aria-label={`Remove network ${net.name}`}
                                                    onClick={async () => {
                                                        const res = await fetch(
                                                            `/servers/${serverId}/networks/${encodeURIComponent(net.id)}`,
                                                            {
                                                                method: 'DELETE',
                                                                headers: {
                                                                    Accept: 'application/json',
                                                                    'X-XSRF-TOKEN': getCsrfToken(),
                                                                },
                                                            },
                                                        );
                                                        const data = (await res.json().catch(() => ({}))) as {
                                                            message?: string;
                                                        };
                                                        if (res.ok) {
                                                            toast.success(`Removed network "${net.name}"`);
                                                            void loadTab('networks');
                                                        } else {
                                                            toast.error(data.message ?? 'Failed to remove network');
                                                        }
                                                    }}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* SYSTEM DF & PRUNE TAB */}
                <TabsContent value="system" className="mt-0 flex flex-col gap-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                            {
                                title: 'Containers',
                                count: df?.containers_count ?? 0,
                                size: df?.containers_size_bytes ?? 0,
                                reclaimable: df?.containers_reclaimable_bytes ?? 0,
                            },
                            {
                                title: 'Images',
                                count: df?.images_count ?? 0,
                                size: df?.images_size_bytes ?? 0,
                                reclaimable: df?.images_reclaimable_bytes ?? 0,
                            },
                            {
                                title: 'Volumes',
                                count: df?.volumes_count ?? 0,
                                size: df?.volumes_size_bytes ?? 0,
                                reclaimable: df?.volumes_reclaimable_bytes ?? 0,
                            },
                            {
                                title: 'Build Cache',
                                count: null,
                                size: df?.build_cache_size_bytes ?? 0,
                                reclaimable: df?.build_cache_reclaimable_bytes ?? 0,
                            },
                        ].map((card) => (
                            <Card key={card.title}>
                                <CardHeader className="pb-2">
                                    <CardDescription className="text-xs">
                                        {card.title}
                                        {card.count !== null ? ` (${card.count})` : ''}
                                    </CardDescription>
                                    <CardTitle className="font-mono text-lg tabular-nums">
                                        {formatBytes(card.size)}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="text-muted-foreground font-mono text-[11px]">
                                    Reclaimable: {formatBytes(card.reclaimable)}
                                </CardContent>
                            </Card>
                        ))}
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-sm">Selective Docker System Prune</CardTitle>
                            <CardDescription className="text-xs">
                                Reclaim unused Docker disk space on {serverName}. Running containers and in-use volumes
                                are never removed.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="flex cursor-pointer items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={pruneContainers}
                                        onCheckedChange={(v) => setPruneContainers(Boolean(v))}
                                    />
                                    Stopped containers
                                </label>
                                <label className="flex cursor-pointer items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={pruneImages}
                                        onCheckedChange={(v) => setPruneImages(Boolean(v))}
                                    />
                                    Dangling / unused images
                                </label>
                                <label className="flex cursor-pointer items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={pruneNetworks}
                                        onCheckedChange={(v) => setPruneNetworks(Boolean(v))}
                                    />
                                    Unused networks
                                </label>
                                <label className="flex cursor-pointer items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={pruneVolumes}
                                        onCheckedChange={(v) => setPruneVolumes(Boolean(v))}
                                    />
                                    Unused anonymous volumes (caution)
                                </label>
                            </div>
                            <div>
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    disabled={pruning}
                                    onClick={() => void handlePrune()}
                                >
                                    <Trash2 data-icon="inline-start" />
                                    {pruning ? 'Pruning…' : 'Run Selective Prune'}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <ContainerInspectorSheet
                open={Boolean(inspectId)}
                onOpenChange={(open) => {
                    if (!open) setInspectId(null);
                }}
                serverId={serverId}
                serverName={serverName}
                containerId={inspectId}
                onDuplicateEdit={(detail) => {
                    setInspectId(null);
                    setRecreateTarget({
                        id: detail.id,
                        spec: detail.spec,
                        managed: detail.managed_by_paas,
                    });
                    setRunDialogOpen(true);
                }}
                onMutated={() => void loadTab('containers')}
            />

            <RunContainerDialog
                open={runDialogOpen}
                onOpenChange={setRunDialogOpen}
                servers={[
                    {
                        id: serverId,
                        name: serverName,
                        status: online ? 'online' : 'offline',
                        online,
                        custom_networks: networks.filter((n) => !n.system_network).map((n) => n.name),
                    },
                ]}
                defaultServerId={serverId}
                recreateContainerId={recreateTarget?.id ?? null}
                initialSpec={recreateTarget?.spec ?? null}
                isManagedByPaas={recreateTarget?.managed ?? false}
                onSuccess={() => void loadTab('containers')}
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
                            from {serverName}? Named volumes are preserved unless pruned separately.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (pendingRemove) {
                                    void runContainerOp(pendingRemove, 'remove', false);
                                    setPendingRemove(null);
                                }
                            }}
                        >
                            Remove Container
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
