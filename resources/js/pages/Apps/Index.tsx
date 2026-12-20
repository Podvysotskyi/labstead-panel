import { Head, Link } from '@inertiajs/react';
import {
    AppWindow,
    ArrowUpRight,
    Box,
    Cloud,
    FileCode2,
    Globe,
    Network,
    Plus,
    Rocket,
    RotateCw,
    Search,
    Server,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LogConsole } from '@/components/prototype/InteractiveTerminal';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import { MOCK_APPS, MOCK_NETWORKS, MOCK_SERVERS, type MockApp } from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';

const DEFAULT_COMPOSE_YAML = `services:
  app:
    image: nginx:alpine
    restart: unless-stopped`;

export default function AppsIndex() {
    const [apps, setApps] = useState<MockApp[]>(MOCK_APPS);
    const [selectedAppId, setSelectedAppId] = useState<string>(MOCK_APPS[0]?.id ?? '');
    const [search, setSearch] = useState('');
    const [serverFilter, setServerFilter] = useState<string>('all');
    const [tagFilter, setTagFilter] = useState<string>('all');

    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [tagsInput, setTagsInput] = useState('homelab');
    const [serverId, setServerId] = useState(MOCK_SERVERS[0]?.id ?? 'pve-docker-01');
    const [composeYaml, setComposeYaml] = useState(DEFAULT_COMPOSE_YAML);
    const [selectedNetworks, setSelectedNetworks] = useState<string[]>([]);

    const availableCustomNetworks = useMemo(
        () => MOCK_NETWORKS.filter((n) => n.serverId === serverId && n.kind === 'custom'),
        [serverId],
    );

    const allTags = useMemo(() => {
        const set = new Set<string>();
        for (const app of apps) {
            for (const tag of app.tags) {
                set.add(tag);
            }
        }
        return Array.from(set).sort();
    }, [apps]);

    const filteredApps = apps.filter((app) => {
        const matchesServer = serverFilter === 'all' || app.serverId === serverFilter;
        const matchesTag = tagFilter === 'all' || app.tags.includes(tagFilter);
        const q = search.trim().toLowerCase();
        const matchesQuery =
            !q ||
            app.name.toLowerCase().includes(q) ||
            app.description.toLowerCase().includes(q) ||
            app.serverName.toLowerCase().includes(q) ||
            app.tags.some((t) => t.toLowerCase().includes(q));
        return matchesServer && matchesTag && matchesQuery;
    });

    const selectedApp = filteredApps.find((a) => a.id === selectedAppId) ?? filteredApps[0] ?? null;

    const handleCreateApp = () => {
        const server = MOCK_SERVERS.find((n) => n.id === serverId) ?? MOCK_SERVERS[0];
        const appName = name.trim() || 'new-compose-stack';
        const slug = appName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const parsedTags = tagsInput
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);

        const created: MockApp = {
            id: slug,
            slug,
            name: appName,
            description: description.trim() || 'Self-hosted Docker Compose stack',
            tags: parsedTags.length ? parsedTags : ['homelab'],
            serverId: server.id,
            serverName: server.name,
            status: 'pending',
            composeYaml: composeYaml.trim() || DEFAULT_COMPOSE_YAML,
            lastDeployAt: 'Not deployed yet',
            services: [],
            envVars: [],
            domains: [],
            networks: selectedNetworks.map((netName, idx) => ({
                id: `an-${Date.now()}-${idx}`,
                networkName: netName,
                targetServices: [],
                aliases: [],
            })),
            deployments: [
                {
                    id: `dep-${Date.now()}`,
                    trigger: 'manual',
                    status: 'pending',
                    startedAt: 'Pending',
                    duration: '—',
                    logs: [
                        `[ready] Compose App "${appName}" assigned to ${server.name}. Open workspace and click Deploy.`,
                    ],
                },
            ],
        };

        setApps((prev) => [created, ...prev]);
        setSelectedAppId(created.id);
        setName('');
        setDescription('');
        setComposeYaml(DEFAULT_COMPOSE_YAML);
        setSelectedNetworks([]);
        setCreateOpen(false);
        toast.success(`Created Compose App "${appName}"`);
    };

    const previewLogs = useMemo(() => {
        if (!selectedApp) {
            return [];
        }
        const multi = selectedApp.services.length > 1;
        return selectedApp.services.flatMap((svc) =>
            svc.runtimeLogs.map((line) => (multi ? `[${svc.serviceName}] ${line}` : line)),
        );
    }, [selectedApp]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Apps' }]}>
            <Head title="Apps · Labstead" />

            <PageHeader
                title="Apps"
                description="Deploy and manage Docker Compose stacks across your homelab servers with encrypted .env files, Traefik/Cloudflare domains, and shared networks."
                actions={
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href="/sites">
                                <Globe data-icon="inline-start" />
                                Git Sites
                            </Link>
                        </Button>
                        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus data-icon="inline-start" />
                                    New Compose App
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-xl">
                                <DialogHeader>
                                    <DialogTitle>Create Docker Compose App</DialogTitle>
                                    <DialogDescription>
                                        Author a docker-compose.yml stack to deploy onto any managed server. For Git
                                        repositories, deploy under Sites instead.
                                    </DialogDescription>
                                </DialogHeader>

                                <FieldGroup>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="app-name">App Name</FieldLabel>
                                            <Input
                                                id="app-name"
                                                placeholder="immich-stack"
                                                value={name}
                                                onChange={(e) => setName(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="app-server">Target Server</FieldLabel>
                                            <Select
                                                value={serverId}
                                                onValueChange={(next) => {
                                                    setServerId(next);
                                                    setSelectedNetworks([]);
                                                }}
                                            >
                                                <SelectTrigger id="app-server">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectGroup>
                                                        {MOCK_SERVERS.map((server) => (
                                                            <SelectItem key={server.id} value={server.id}>
                                                                {server.name} ({server.status})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectGroup>
                                                </SelectContent>
                                            </Select>
                                        </Field>
                                    </div>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="app-desc">Description</FieldLabel>
                                            <Input
                                                id="app-desc"
                                                placeholder="Optional short note"
                                                value={description}
                                                onChange={(e) => setDescription(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="app-tags">Tags (comma-separated)</FieldLabel>
                                            <Input
                                                id="app-tags"
                                                placeholder="core, media, monitoring"
                                                value={tagsInput}
                                                onChange={(e) => setTagsInput(e.target.value)}
                                            />
                                        </Field>
                                    </div>

                                    <Field>
                                        <FieldLabel htmlFor="app-yaml">docker-compose.yml</FieldLabel>
                                        <Textarea
                                            id="app-yaml"
                                            rows={8}
                                            className="font-mono text-xs"
                                            value={composeYaml}
                                            onChange={(e) => setComposeYaml(e.target.value)}
                                        />
                                        <FieldDescription>
                                            Labstead injects paas-proxy, custom networks, and Traefik labels via a
                                            non-destructive sibling override file.
                                        </FieldDescription>
                                    </Field>

                                    {availableCustomNetworks.length > 0 ? (
                                        <Field>
                                            <FieldLabel>Shared Custom Docker Networks (optional)</FieldLabel>
                                            <div className="flex flex-wrap gap-3 rounded-md border p-3">
                                                {availableCustomNetworks.map((net) => (
                                                    <label
                                                        key={net.id}
                                                        className="flex cursor-pointer items-center gap-2 font-mono text-xs"
                                                    >
                                                        <Checkbox
                                                            checked={selectedNetworks.includes(net.name)}
                                                            onCheckedChange={() =>
                                                                setSelectedNetworks((prev) =>
                                                                    prev.includes(net.name)
                                                                        ? prev.filter((n) => n !== net.name)
                                                                        : [...prev, net.name],
                                                                )
                                                            }
                                                        />
                                                        <span>{net.name}</span>
                                                    </label>
                                                ))}
                                            </div>
                                            <FieldDescription>
                                                Share private container DNS with other apps on this server.
                                            </FieldDescription>
                                        </Field>
                                    ) : null}
                                </FieldGroup>

                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setCreateOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button onClick={handleCreateApp}>Create Compose App</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                }
            />

            {/* Macro Master-Detail Split Workbench */}
            <div className="bg-card grid min-h-[600px] overflow-hidden rounded-lg border lg:grid-cols-[330px_1fr]">
                {/* Left App Selector Rail */}
                <aside className="bg-sidebar/50 flex flex-col border-b lg:border-r lg:border-b-0">
                    <div className="flex flex-col gap-2.5 border-b p-3">
                        <div className="relative">
                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                            <Input
                                placeholder="Filter apps, server, or #tag..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-8 pl-8 text-xs"
                            />
                        </div>

                        <Select value={serverFilter} onValueChange={setServerFilter}>
                            <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="All servers" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    <SelectItem value="all">All servers ({apps.length})</SelectItem>
                                    {MOCK_SERVERS.map((srv) => (
                                        <SelectItem key={srv.id} value={srv.id} className="font-mono text-xs">
                                            {srv.name}
                                        </SelectItem>
                                    ))}
                                </SelectGroup>
                            </SelectContent>
                        </Select>

                        <div className="flex flex-wrap gap-1">
                            <button
                                type="button"
                                onClick={() => setTagFilter('all')}
                                className={cn(
                                    'rounded px-1.5 py-0.5 text-[11px] transition-colors',
                                    tagFilter === 'all'
                                        ? 'bg-accent text-foreground font-medium'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                All
                            </button>
                            {allTags.map((tag) => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => setTagFilter(tag)}
                                    className={cn(
                                        'rounded px-1.5 py-0.5 font-mono text-[11px] transition-colors',
                                        tagFilter === tag
                                            ? 'bg-accent text-foreground font-medium'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    #{tag}
                                </button>
                            ))}
                        </div>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="flex flex-col gap-1 p-2">
                            {filteredApps.length > 0 ? (
                                filteredApps.map((app) => {
                                    const active = selectedApp?.id === app.id;
                                    return (
                                        <button
                                            key={app.id}
                                            type="button"
                                            onClick={() => setSelectedAppId(app.id)}
                                            className={cn(
                                                'flex w-full flex-col gap-1.5 rounded-md border px-3 py-2.5 text-left transition-colors',
                                                active
                                                    ? 'bg-accent border-foreground/15 text-foreground'
                                                    : 'border-transparent hover:bg-accent/45',
                                            )}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
                                                    <span
                                                        className={
                                                            app.status === 'running'
                                                                ? 'bg-status-success size-1.5 shrink-0 rounded-full'
                                                                : 'bg-status-warning size-1.5 shrink-0 rounded-full'
                                                        }
                                                    />
                                                    <span className="truncate">{app.name}</span>
                                                </span>
                                                <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                                                    {app.services.length} svc
                                                </Badge>
                                            </div>
                                            <div className="text-muted-foreground flex items-center justify-between gap-2 font-mono text-[11px]">
                                                <span className="truncate">{app.serverName}</span>
                                                <span className="shrink-0">{app.lastDeployAt}</span>
                                            </div>
                                        </button>
                                    );
                                })
                            ) : (
                                <div className="text-muted-foreground px-3 py-8 text-center text-xs">
                                    No matching Compose apps.
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                </aside>

                {/* Right Instant Operational Preview Pane */}
                {selectedApp ? (
                    <div className="flex min-w-0 flex-col">
                        <div className="flex flex-col justify-between gap-3 border-b px-5 py-4 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base font-semibold tracking-tight">{selectedApp.name}</h2>
                                    <StatusBadge status={selectedApp.status} />
                                    <Badge variant="outline" className="gap-1 text-[11px] font-normal">
                                        <FileCode2 className="size-3" />
                                        Docker Compose
                                    </Badge>
                                </div>
                                <p className="text-muted-foreground text-xs">{selectedApp.description}</p>
                                <div className="text-muted-foreground flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                    <Link
                                        href={`/servers/${selectedApp.serverId}`}
                                        className="inline-flex items-center gap-1 hover:underline"
                                    >
                                        <Server className="size-3" />
                                        {selectedApp.serverName}
                                    </Link>
                                    <span>·</span>
                                    <span>docker-compose.yml</span>
                                    <span>·</span>
                                    <span>Last deployed {selectedApp.lastDeployAt}</span>
                                </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => toast.success(`Restarted all services for ${selectedApp.name}`)}
                                >
                                    <RotateCw data-icon="inline-start" />
                                    Restart
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => toast.info(`Queued compose deploy for ${selectedApp.name}`)}
                                >
                                    <Rocket data-icon="inline-start" />
                                    Deploy
                                </Button>
                                <Button size="sm" asChild>
                                    <Link href={`/apps/${selectedApp.id}`}>
                                        Open Workspace
                                        <ArrowUpRight data-icon="inline-end" />
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-5 p-5">
                            {/* Live Services Grid */}
                            <div className="flex flex-col gap-2">
                                <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                    Compose Services ({selectedApp.services.length})
                                </span>
                                {selectedApp.services.length > 0 ? (
                                    <div className="grid gap-2.5 sm:grid-cols-2">
                                        {selectedApp.services.map((svc) => (
                                            <div
                                                key={svc.id}
                                                className="bg-muted/30 flex items-center justify-between gap-2 rounded-md border px-3 py-2.5"
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Box className="text-muted-foreground size-4 shrink-0" />
                                                    <div className="flex min-w-0 flex-col">
                                                        <span className="truncate font-mono text-xs font-medium">
                                                            {svc.serviceName}
                                                        </span>
                                                        <span className="text-muted-foreground truncate font-mono text-[11px]">
                                                            {svc.image}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="flex shrink-0 flex-col items-end gap-0.5">
                                                    <StatusBadge status={svc.state} />
                                                    <span className="text-muted-foreground font-mono text-[10px] tabular-nums">
                                                        {svc.cpuPercent.toFixed(1)}% · {svc.memMb} MiB
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-muted-foreground rounded-md border border-dashed p-4 text-xs">
                                        Not deployed yet — open workspace and click Deploy Now.
                                    </div>
                                )}
                            </div>

                            {/* Domains & Shared Custom Networks */}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-2 rounded-md border p-3">
                                    <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                        Domains &amp; Ingress ({selectedApp.domains.length})
                                    </span>
                                    {selectedApp.domains.length > 0 ? (
                                        <div className="flex flex-col gap-1.5">
                                            {selectedApp.domains.map((dom) => (
                                                <div
                                                    key={dom.id}
                                                    className="flex items-center justify-between gap-2 font-mono text-xs"
                                                >
                                                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                                                        {dom.routingMode === 'cloudflare_tunnel' ? (
                                                            <Cloud className="text-status-info size-3 shrink-0" />
                                                        ) : (
                                                            <Globe className="text-muted-foreground size-3 shrink-0" />
                                                        )}
                                                        <span className="truncate">{dom.fqdn}</span>
                                                    </span>
                                                    <Badge variant="outline" className="shrink-0 text-[10px]">
                                                        {dom.targetService}:{dom.targetPort}
                                                    </Badge>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">
                                            Internal only (no domains)
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-col gap-2 rounded-md border p-3">
                                    <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                        Shared Docker Networks ({selectedApp.networks.length})
                                    </span>
                                    {selectedApp.networks.length > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedApp.networks.map((net) => (
                                                <Badge
                                                    key={net.id}
                                                    variant="secondary"
                                                    className="gap-1 font-mono text-[11px] font-normal"
                                                >
                                                    <Network className="size-3" />
                                                    {net.networkName}
                                                </Badge>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">
                                            Default stack &amp; paas-proxy only
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Live Multiplexed Log Snapshot */}
                            {previewLogs.length > 0 ? (
                                <LogConsole
                                    title={`Live Logs · ${selectedApp.name} (All Services)`}
                                    badge="Reverb"
                                    lines={previewLogs}
                                    heightClass="h-44"
                                />
                            ) : null}
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-center p-8">
                        <EmptyState
                            icon={<AppWindow className="size-4" />}
                            title="No matching Compose apps"
                            description="Clear your filters or create a new Docker Compose stack."
                            action={
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setSearch('');
                                        setServerFilter('all');
                                        setTagFilter('all');
                                    }}
                                >
                                    Reset Filters
                                </Button>
                            }
                        />
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
