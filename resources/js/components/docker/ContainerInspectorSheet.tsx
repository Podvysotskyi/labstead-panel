import {
    Activity,
    Copy,
    Download,
    Eye,
    EyeOff,
    Lock,
    Network,
    Pencil,
    Plus,
    RefreshCw,
    Save,
    Search,
    ShieldAlert,
    Terminal,
    Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { XTermConsole } from '@/components/terminal/XTermConsole';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useServerStreamSubscription } from '@/lib/echo';
import {
    type ContainerInspectDetail,
    type ContainerStatsSample,
    type ContainerTopResult,
    type NetworkInfo,
    type RestartPolicy,
    isControlPlaneContainer,
    isSensitiveEnvKey,
} from '@/types/docker';
import { formatBytes, getCsrfToken } from '@/types/labstead';

interface ContainerInspectorSheetProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    serverId: string | null;
    serverName: string;
    containerId: string | null;
    onDuplicateEdit?: (detail: ContainerInspectDetail) => void;
    onMutated?: () => void;
}

export function ContainerInspectorSheet({
    open,
    onOpenChange,
    serverId,
    serverName,
    containerId,
    onDuplicateEdit,
    onMutated,
}: ContainerInspectorSheetProps) {
    const [activeTab, setActiveTab] = useState('overview');
    const [loading, setLoading] = useState(false);
    const [detail, setDetail] = useState<ContainerInspectDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [revealedEnv, setRevealedEnv] = useState<Record<string, boolean>>({});

    // Live docker update controls
    const [restartPolicy, setRestartPolicy] = useState<RestartPolicy>('unless-stopped');
    const [memoryMb, setMemoryMb] = useState('');
    const [updating, setUpdating] = useState(false);

    // Live networks attach/detach
    const [serverNetworks, setServerNetworks] = useState<NetworkInfo[]>([]);
    const [joinNetworkName, setJoinNetworkName] = useState('');
    const [joiningNetwork, setJoiningNetwork] = useState(false);

    // Stats & Top
    const [top, setTop] = useState<ContainerTopResult | null>(null);
    const [statsStreamId, setStatsStreamId] = useState<string | null>(null);
    const [latestStats, setLatestStats] = useState<ContainerStatsSample | null>(null);

    // Live Logs
    const [logStreamId, setLogStreamId] = useState<string | null>(null);
    const [logLines, setLogLines] = useState<string[]>([]);
    const [logTail, setLogTail] = useState('200');
    const [logSearch, setLogSearch] = useState('');

    // Exec user
    const [execUser, setExecUser] = useState('');

    const activeStreamsRef = useRef<{ serverId: string | null; logId: string | null; statsId: string | null }>({
        serverId: null,
        logId: null,
        statsId: null,
    });
    activeStreamsRef.current = { serverId, logId: logStreamId, statsId: statsStreamId };

    const cancelStream = useCallback(async (srvId: string | null, streamId: string | null) => {
        if (!srvId || !streamId) return;
        try {
            await fetch(`/servers/${srvId}/streams/${encodeURIComponent(streamId)}`, {
                method: 'DELETE',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
            });
        } catch {
            // Ignore cleanup errors.
        }
    }, []);

    const loadInspect = useCallback(async () => {
        if (!serverId || !containerId) return;
        setLoading(true);
        setError(null);
        try {
            const [inspectRes, netsRes] = await Promise.all([
                fetch(`/servers/${serverId}/containers/${encodeURIComponent(containerId)}`, {
                    headers: { Accept: 'application/json' },
                }),
                fetch(`/servers/${serverId}/networks`, {
                    headers: { Accept: 'application/json' },
                }),
            ]);

            const inspectData = (await inspectRes.json()) as { container?: ContainerInspectDetail; message?: string };
            if (!inspectRes.ok || !inspectData.container) {
                setError(inspectData.message ?? 'Unable to inspect container.');
                setDetail(null);
            } else {
                setDetail(inspectData.container);
                setRestartPolicy(inspectData.container.spec.restart_policy ?? 'unless-stopped');
                setMemoryMb(
                    inspectData.container.spec.memory_limit_bytes
                        ? String(Math.round(inspectData.container.spec.memory_limit_bytes / (1024 * 1024)))
                        : '',
                );
            }

            if (netsRes.ok) {
                const netsData = (await netsRes.json()) as { networks?: NetworkInfo[] };
                setServerNetworks(netsData.networks ?? []);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Network error.');
        } finally {
            setLoading(false);
        }
    }, [containerId, serverId]);

    useEffect(() => {
        if (open && serverId && containerId) {
            setActiveTab('overview');
            setLogLines([]);
            setLatestStats(null);
            setTop(null);
            setRevealedEnv({});
            void loadInspect();
        } else {
            const { serverId: sId, logId, statsId } = activeStreamsRef.current;
            void cancelStream(sId, logId);
            void cancelStream(sId, statsId);
            setLogStreamId(null);
            setStatsStreamId(null);
        }
    }, [cancelStream, containerId, loadInspect, open, serverId]);

    useEffect(() => {
        return () => {
            const { serverId: sId, logId, statsId } = activeStreamsRef.current;
            void cancelStream(sId, logId);
            void cancelStream(sId, statsId);
        };
    }, [cancelStream]);

    const startLogs = useCallback(
        async (tailCount: string) => {
            if (!serverId || !containerId) return;
            await cancelStream(serverId, logStreamId);
            setLogStreamId(null);
            setLogLines([]);
            try {
                const res = await fetch(
                    `/servers/${serverId}/containers/${encodeURIComponent(containerId)}/log-streams`,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Accept: 'application/json',
                            'X-XSRF-TOKEN': getCsrfToken(),
                        },
                        body: JSON.stringify({ tail: Number(tailCount) || 200, follow: true }),
                    },
                );
                const data = (await res.json()) as { stream_id?: string; message?: string };
                if (!res.ok || !data.stream_id) {
                    toast.error(data.message ?? 'Failed to start log stream.');
                    return;
                }
                setLogStreamId(data.stream_id);
            } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Failed to stream logs.');
            }
        },
        [cancelStream, containerId, logStreamId, serverId],
    );

    const startStatsAndTop = useCallback(async () => {
        if (!serverId || !containerId) return;
        await cancelStream(serverId, statsStreamId);
        setStatsStreamId(null);

        try {
            const [topRes, statsRes] = await Promise.all([
                fetch(`/servers/${serverId}/containers/${encodeURIComponent(containerId)}/top`, {
                    headers: { Accept: 'application/json' },
                }),
                fetch(`/servers/${serverId}/containers/${encodeURIComponent(containerId)}/stat-streams`, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getCsrfToken(),
                    },
                }),
            ]);
            if (topRes.ok) {
                const topData = (await topRes.json()) as { top?: ContainerTopResult };
                setTop(topData.top ?? null);
            }
            if (statsRes.ok) {
                const statsData = (await statsRes.json()) as { stream_id?: string };
                if (statsData.stream_id) {
                    setStatsStreamId(statsData.stream_id);
                }
            }
        } catch {
            // Best effort stats & top.
        }
    }, [cancelStream, containerId, serverId, statsStreamId]);

    useServerStreamSubscription(serverId, logStreamId, {
        onChunk: (event) => {
            const incoming = event.data.split(/\r?\n/).filter((l) => l.length > 0);
            if (incoming.length > 0) {
                setLogLines((prev) => [...prev, ...incoming].slice(-2000));
            }
        },
        onClosed: () => {
            setLogStreamId(null);
        },
    });

    useServerStreamSubscription(serverId, statsStreamId, {
        onChunk: (event) => {
            try {
                const sample = JSON.parse(event.data) as ContainerStatsSample;
                setLatestStats(sample);
            } catch {
                // Ignore malformed stats frame.
            }
        },
        onClosed: () => {
            setStatsStreamId(null);
        },
    });

    const handleTabChange = (nextTab: string) => {
        setActiveTab(nextTab);
        if (nextTab === 'logs' && !logStreamId) {
            void startLogs(logTail);
        } else if (nextTab !== 'logs' && logStreamId) {
            void cancelStream(serverId, logStreamId);
            setLogStreamId(null);
        }

        if (nextTab === 'stats' && !statsStreamId) {
            void startStatsAndTop();
        } else if (nextTab !== 'stats' && statsStreamId) {
            void cancelStream(serverId, statsStreamId);
            setStatsStreamId(null);
        }
    };

    const handleLiveUpdate = async () => {
        if (!serverId || !containerId) return;
        setUpdating(true);
        try {
            const memBytes = Number(memoryMb) > 0 ? Math.round(Number(memoryMb) * 1024 * 1024) : null;
            const res = await fetch(`/servers/${serverId}/containers/${encodeURIComponent(containerId)}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({
                    restart_policy: restartPolicy,
                    memory_limit_bytes: memBytes,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as { message?: string };
            if (!res.ok) {
                toast.error(data.message ?? 'Live update failed.');
                return;
            }
            toast.success('Updated container restart policy & limits without restarting');
            void loadInspect();
            onMutated?.();
        } finally {
            setUpdating(false);
        }
    };

    const handleConnectNetwork = async () => {
        if (!serverId || !containerId || !joinNetworkName) return;
        setJoiningNetwork(true);
        try {
            const res = await fetch(
                `/servers/${serverId}/networks/${encodeURIComponent(joinNetworkName)}/connections`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getCsrfToken(),
                    },
                    body: JSON.stringify({ container_id: containerId, aliases: [] }),
                },
            );
            const data = (await res.json().catch(() => ({}))) as { message?: string };
            if (!res.ok) {
                toast.error(data.message ?? 'Unable to connect network.');
                return;
            }
            toast.success(`Connected to network "${joinNetworkName}"`);
            setJoinNetworkName('');
            void loadInspect();
            onMutated?.();
        } finally {
            setJoiningNetwork(false);
        }
    };

    const handleDisconnectNetwork = async (networkName: string) => {
        if (!serverId || !containerId) return;
        const res = await fetch(`/servers/${serverId}/networks/${encodeURIComponent(networkName)}/connections`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': getCsrfToken(),
            },
            body: JSON.stringify({ container_id: containerId, force: false }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) {
            toast.error(data.message ?? 'Unable to disconnect network.');
            return;
        }
        toast.success(`Disconnected from "${networkName}"`);
        void loadInspect();
        onMutated?.();
    };

    const filteredLogs = useMemo(() => {
        const q = logSearch.trim().toLowerCase();
        return q ? logLines.filter((l) => l.toLowerCase().includes(q)) : logLines;
    }, [logLines, logSearch]);

    const downloadLogs = () => {
        const blob = new Blob([filteredLogs.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${detail?.name ?? containerId ?? 'container'}.log`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const parsedEnv = useMemo(
        () =>
            (detail?.spec.env ?? []).map((entry) => {
                const idx = entry.indexOf('=');
                if (idx === -1) return { key: entry, value: '' };
                return { key: entry.slice(0, idx), value: entry.slice(idx + 1) };
            }),
        [detail?.spec.env],
    );

    const attachedNames = new Set((detail?.networks ?? []).map((n) => n.name));
    const joinableNetworks = serverNetworks.filter((n) => !attachedNames.has(n.name) && n.name !== 'none');
    const isProtected = detail ? isControlPlaneContainer(detail) : false;

    const memPct =
        latestStats && latestStats.memory_limit_bytes > 0
            ? Math.min(100, Math.round((latestStats.memory_used_bytes / latestStats.memory_limit_bytes) * 100))
            : 0;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent size="2xl">
                <SheetHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <SheetTitle className="font-mono text-base">
                                {detail?.name ?? containerId?.slice(0, 12) ?? 'Container'}
                            </SheetTitle>
                            {detail ? (
                                <StatusBadge
                                    status={
                                        detail.state === 'running'
                                            ? 'running'
                                            : detail.state === 'paused'
                                              ? 'paused'
                                              : 'stopped'
                                    }
                                />
                            ) : null}
                            {isProtected ? (
                                <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
                                    <ShieldAlert className="size-3" />
                                    Control Plane (Protected)
                                </Badge>
                            ) : detail?.managed_by_paas ? (
                                <Badge variant="outline" className="font-mono text-[10px]">
                                    PaaS Managed
                                </Badge>
                            ) : detail ? (
                                <Badge variant="outline" className="font-mono text-[10px]">
                                    External
                                </Badge>
                            ) : null}
                        </div>

                        {detail && onDuplicateEdit && !isProtected ? (
                            <Button variant="outline" size="sm" onClick={() => onDuplicateEdit(detail)}>
                                <Pencil data-icon="inline-start" />
                                Duplicate / Edit
                            </Button>
                        ) : null}
                    </div>
                    <SheetDescription className="font-mono text-xs">
                        {serverName} · {detail?.image ?? 'Loading…'}
                    </SheetDescription>
                </SheetHeader>

                <SheetBody className="flex flex-col gap-4">
                    {loading ? (
                        <div className="text-muted-foreground flex items-center gap-2 py-12 text-xs">
                            <RefreshCw className="size-3.5 animate-spin" />
                            Inspecting container via labstead-agent…
                        </div>
                    ) : error ? (
                        <Alert variant="destructive">
                            <AlertTitle className="text-xs font-semibold">Inspection failed</AlertTitle>
                            <AlertDescription className="text-xs">{error}</AlertDescription>
                        </Alert>
                    ) : detail ? (
                        <Tabs value={activeTab} onValueChange={handleTabChange} className="flex flex-col gap-4">
                            <TabsList className="w-fit flex-wrap">
                                <TabsTrigger value="overview">Overview</TabsTrigger>
                                <TabsTrigger value="stats">Stats &amp; Top</TabsTrigger>
                                <TabsTrigger value="logs">Live Logs</TabsTrigger>
                                <TabsTrigger value="exec">Exec Console</TabsTrigger>
                                <TabsTrigger value="inspect">Inspect JSON</TabsTrigger>
                            </TabsList>

                            {/* OVERVIEW */}
                            <TabsContent value="overview" className="flex flex-col gap-5">
                                {/* Live Update Restart Policy & Limits */}
                                <div className="flex flex-col gap-3 rounded-lg border p-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold">
                                            Live Container Policy &amp; Resource Limits
                                        </span>
                                        <span className="text-muted-foreground font-mono text-[10px]">
                                            docker update (no restart)
                                        </span>
                                    </div>
                                    <FieldGroup>
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            <Field>
                                                <FieldLabel htmlFor="upd-restart">Restart Policy</FieldLabel>
                                                <Select
                                                    value={restartPolicy}
                                                    onValueChange={(v) => setRestartPolicy(v as RestartPolicy)}
                                                >
                                                    <SelectTrigger id="upd-restart" className="h-8 font-mono text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            <SelectItem value="no">no</SelectItem>
                                                            <SelectItem value="unless-stopped">
                                                                unless-stopped
                                                            </SelectItem>
                                                            <SelectItem value="always">always</SelectItem>
                                                            <SelectItem value="on-failure">on-failure</SelectItem>
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                            </Field>
                                            <Field>
                                                <FieldLabel htmlFor="upd-mem">Memory Limit (MiB)</FieldLabel>
                                                <Input
                                                    id="upd-mem"
                                                    type="number"
                                                    min={0}
                                                    placeholder="Unlimited"
                                                    className="h-8 font-mono text-xs"
                                                    value={memoryMb}
                                                    onChange={(e) => setMemoryMb(e.target.value)}
                                                />
                                            </Field>
                                            <div className="flex items-end">
                                                <Button
                                                    size="sm"
                                                    className="h-8 w-full"
                                                    disabled={updating}
                                                    onClick={() => void handleLiveUpdate()}
                                                >
                                                    <Save data-icon="inline-start" />
                                                    {updating ? 'Saving…' : 'Apply Live'}
                                                </Button>
                                            </div>
                                        </div>
                                    </FieldGroup>
                                </div>

                                {/* Connected Networks */}
                                <div className="flex flex-col gap-2.5 rounded-lg border p-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                                            <Network className="size-3.5" />
                                            Connected Networks ({detail.networks.length})
                                        </span>
                                        {joinableNetworks.length > 0 ? (
                                            <div className="flex items-center gap-1.5">
                                                <Select value={joinNetworkName} onValueChange={setJoinNetworkName}>
                                                    <SelectTrigger className="h-7 w-40 font-mono text-xs">
                                                        <SelectValue placeholder="Join network…" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            {joinableNetworks.map((net) => (
                                                                <SelectItem
                                                                    key={net.id}
                                                                    value={net.name}
                                                                    className="font-mono text-xs"
                                                                >
                                                                    {net.name}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 text-xs"
                                                    disabled={!joinNetworkName || joiningNetwork}
                                                    onClick={() => void handleConnectNetwork()}
                                                >
                                                    <Plus data-icon="inline-start" />
                                                    Join
                                                </Button>
                                            </div>
                                        ) : null}
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        {detail.networks.map((net) => (
                                            <div
                                                key={net.name}
                                                className="bg-muted/30 flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 font-mono text-xs"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium">{net.name}</span>
                                                    {net.ipv4_address ? (
                                                        <Badge variant="outline" className="text-[10px] font-normal">
                                                            {net.ipv4_address}
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-6 text-[11px]"
                                                    onClick={() => void handleDisconnectNetwork(net.name)}
                                                >
                                                    <Trash2 data-icon="inline-start" />
                                                    Leave
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Ports & Mounts */}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="flex flex-col gap-2 rounded-lg border p-3.5">
                                        <span className="text-muted-foreground font-mono text-[10px] font-medium uppercase">
                                            Published Ports ({detail.spec.ports.length})
                                        </span>
                                        {detail.spec.ports.length > 0 ? (
                                            <div className="flex flex-col gap-1 font-mono text-xs">
                                                {detail.spec.ports.map((p, idx) => (
                                                    <span key={idx}>
                                                        {p.host_ip ? `${p.host_ip}:` : ''}
                                                        {p.host_port} → {p.container_port}/{p.protocol}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground text-xs">
                                                No published host ports
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-2 rounded-lg border p-3.5">
                                        <span className="text-muted-foreground font-mono text-[10px] font-medium uppercase">
                                            Mounts &amp; Volumes ({detail.spec.mounts.length})
                                        </span>
                                        {detail.spec.mounts.length > 0 ? (
                                            <div className="flex flex-col gap-1 font-mono text-xs">
                                                {detail.spec.mounts.map((m, idx) => (
                                                    <span key={idx} className="truncate">
                                                        {m.source} → {m.target}
                                                        {m.read_only ? ' (ro)' : ''}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground text-xs">No mounts</span>
                                        )}
                                    </div>
                                </div>

                                {/* Env Vars */}
                                <div className="flex flex-col gap-2 rounded-lg border p-3.5">
                                    <span className="text-muted-foreground font-mono text-[10px] font-medium uppercase">
                                        Environment Variables ({parsedEnv.length})
                                    </span>
                                    {parsedEnv.length > 0 ? (
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Key</TableHead>
                                                    <TableHead>Value</TableHead>
                                                    <TableHead className="text-right">Reveal</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {parsedEnv.map((env) => {
                                                    const sensitive = isSensitiveEnvKey(env.key);
                                                    const shown = !sensitive || Boolean(revealedEnv[env.key]);
                                                    return (
                                                        <TableRow key={env.key}>
                                                            <TableCell className="font-mono text-xs font-medium">
                                                                <span className="inline-flex items-center gap-1">
                                                                    {sensitive ? <Lock className="size-3" /> : null}
                                                                    {env.key}
                                                                </span>
                                                            </TableCell>
                                                            <TableCell className="max-w-[320px] truncate font-mono text-xs">
                                                                {shown ? env.value : '••••••••••••••••'}
                                                            </TableCell>
                                                            <TableCell className="text-right">
                                                                {sensitive ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="size-7"
                                                                        aria-label={
                                                                            shown ? 'Hide secret' : 'Reveal secret'
                                                                        }
                                                                        onClick={() =>
                                                                            setRevealedEnv((prev) => ({
                                                                                ...prev,
                                                                                [env.key]: !prev[env.key],
                                                                            }))
                                                                        }
                                                                    >
                                                                        {shown ? <EyeOff /> : <Eye />}
                                                                    </Button>
                                                                ) : null}
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                            </TableBody>
                                        </Table>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">No environment variables</span>
                                    )}
                                </div>
                            </TabsContent>

                            {/* STATS & TOP */}
                            <TabsContent value="stats" className="flex flex-col gap-4">
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="flex flex-col gap-1 rounded-md border p-3">
                                        <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
                                            <Activity className="size-3" /> CPU
                                        </span>
                                        <span className="font-mono text-lg font-semibold tabular-nums">
                                            {latestStats ? `${latestStats.cpu_percent.toFixed(1)}%` : '—'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1.5 rounded-md border p-3">
                                        <span className="text-muted-foreground text-[11px]">Memory</span>
                                        <span className="font-mono text-sm font-semibold tabular-nums">
                                            {latestStats ? formatBytes(latestStats.memory_used_bytes) : '—'}
                                        </span>
                                        <Progress value={memPct} className="h-1.5" />
                                    </div>
                                    <div className="flex flex-col gap-1 rounded-md border p-3">
                                        <span className="text-muted-foreground text-[11px]">Network RX / TX</span>
                                        <span className="font-mono text-xs tabular-nums">
                                            {latestStats
                                                ? `↓ ${formatBytes(latestStats.net_rx_bytes)} / ↑ ${formatBytes(latestStats.net_tx_bytes)}`
                                                : '—'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1 rounded-md border p-3">
                                        <span className="text-muted-foreground text-[11px]">Block I/O</span>
                                        <span className="font-mono text-xs tabular-nums">
                                            {latestStats
                                                ? `R ${formatBytes(latestStats.block_read_bytes)} / W ${formatBytes(latestStats.block_write_bytes)}`
                                                : '—'}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2 rounded-lg border p-3.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold">Running Processes (docker top)</span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs"
                                            onClick={() => void startStatsAndTop()}
                                        >
                                            <RefreshCw data-icon="inline-start" />
                                            Refresh
                                        </Button>
                                    </div>
                                    {top && top.processes.length > 0 ? (
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    {top.titles.slice(0, 6).map((title) => (
                                                        <TableHead key={title} className="font-mono text-[11px]">
                                                            {title}
                                                        </TableHead>
                                                    ))}
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {top.processes.map((row, idx) => (
                                                    <TableRow key={idx}>
                                                        {row.slice(0, 6).map((cell, cidx) => (
                                                            <TableCell
                                                                key={cidx}
                                                                className="max-w-[200px] truncate font-mono text-[11px]"
                                                            >
                                                                {cell}
                                                            </TableCell>
                                                        ))}
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">
                                            No running processes (container may be stopped).
                                        </span>
                                    )}
                                </div>
                            </TabsContent>

                            {/* LIVE LOGS */}
                            <TabsContent value="logs" className="flex flex-col gap-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Select
                                            value={logTail}
                                            onValueChange={(v) => {
                                                setLogTail(v);
                                                void startLogs(v);
                                            }}
                                        >
                                            <SelectTrigger className="h-8 w-28 font-mono text-xs">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="100">Tail 100</SelectItem>
                                                    <SelectItem value="500">Tail 500</SelectItem>
                                                    <SelectItem value="2000">Tail 2000</SelectItem>
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>

                                        <div className="relative w-52">
                                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                                            <Input
                                                placeholder="Filter logs…"
                                                value={logSearch}
                                                onChange={(e) => setLogSearch(e.target.value)}
                                                className="h-8 pl-8 text-xs"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 text-xs"
                                            onClick={() => void startLogs(logTail)}
                                        >
                                            <RefreshCw data-icon="inline-start" />
                                            Reconnect
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 text-xs"
                                            onClick={downloadLogs}
                                            disabled={filteredLogs.length === 0}
                                        >
                                            <Download data-icon="inline-start" />
                                            Download
                                        </Button>
                                    </div>
                                </div>

                                <div className="bg-console text-console-foreground h-[440px] overflow-auto rounded-md border p-3 font-mono text-[11px] leading-relaxed">
                                    {filteredLogs.length > 0 ? (
                                        filteredLogs.map((line, i) => (
                                            <div key={i} className="break-all whitespace-pre-wrap">
                                                {line}
                                            </div>
                                        ))
                                    ) : (
                                        <span className="text-muted-foreground">
                                            {logStreamId ? 'Streaming container logs via Reverb…' : 'No log output.'}
                                        </span>
                                    )}
                                </div>
                            </TabsContent>

                            {/* EXEC CONSOLE */}
                            <TabsContent value="exec" className="flex flex-col gap-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="flex items-center gap-1.5 text-xs font-medium">
                                        <Terminal className="size-3.5" />
                                        Exec User (optional):
                                    </span>
                                    <Input
                                        placeholder="image default (e.g. root)"
                                        value={execUser}
                                        onChange={(e) => setExecUser(e.target.value)}
                                        className="h-7 w-48 font-mono text-xs"
                                    />
                                </div>
                                {serverId && containerId ? (
                                    <XTermConsole
                                        key={`${serverId}-${containerId}-${execUser}`}
                                        serverId={serverId}
                                        serverName={serverName}
                                        online={detail.state === 'running'}
                                        containerId={containerId}
                                        containerName={detail.name}
                                        defaultShell="/bin/sh"
                                        execUser={execUser}
                                        heightClass="h-[420px]"
                                    />
                                ) : null}
                            </TabsContent>

                            {/* INSPECT JSON */}
                            <TabsContent value="inspect" className="flex flex-col gap-3">
                                <div className="flex justify-end">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 text-xs"
                                        onClick={() => {
                                            void navigator.clipboard?.writeText(JSON.stringify(detail.raw, null, 2));
                                            toast.success('Copied raw Docker inspect JSON');
                                        }}
                                    >
                                        <Copy data-icon="inline-start" />
                                        Copy JSON
                                    </Button>
                                </div>
                                <pre className="bg-console text-console-foreground max-h-[460px] overflow-auto rounded-md border p-3 font-mono text-[11px] leading-relaxed">
                                    {JSON.stringify(detail.raw, null, 2)}
                                </pre>
                            </TabsContent>
                        </Tabs>
                    ) : null}
                </SheetBody>
            </SheetContent>
        </Sheet>
    );
}
