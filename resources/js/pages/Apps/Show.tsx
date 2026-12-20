import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Box,
    Cloud,
    Eye,
    EyeOff,
    FileCode2,
    Globe,
    Lock,
    Network,
    Pause,
    Pencil,
    Play,
    Plus,
    Rocket,
    RotateCw,
    Save,
    Search,
    Server,
    Square,
    Terminal,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { InteractiveTerminal, LogConsole } from '@/components/prototype/InteractiveTerminal';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PageHeader } from '@/components/workspace/PageHeader';
import {
    MOCK_APPS,
    MOCK_CLOUDFLARE_ACCOUNTS,
    MOCK_NETWORKS,
    type MockApp,
    type MockAppNetworkAttachment,
    type MockAppService,
    type MockDomain,
    type MockEnvVar,
    type MockNetwork,
} from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';

function parseComposeServices(yaml?: string): string[] {
    if (!yaml) {
        return [];
    }
    const lines = yaml.split('\n');
    const services: string[] = [];
    let inServices = false;
    let serviceIndent: number | null = null;

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
            continue;
        }
        const indent = line.length - line.trimStart().length;
        if (indent === 0) {
            inServices = trimmed === 'services:';
            serviceIndent = null;
            continue;
        }
        if (!inServices) {
            continue;
        }
        if (serviceIndent === null) {
            serviceIndent = indent;
        }
        if (indent === serviceIndent && trimmed.endsWith(':')) {
            services.push(trimmed.slice(0, -1).trim());
        }
    }
    return services;
}

interface AppShowProps {
    appId: string;
}

export default function AppShow({ appId }: AppShowProps) {
    const initialApp = MOCK_APPS.find((a) => a.id === appId) ?? MOCK_APPS[0];
    const [app, setApp] = useState<MockApp>(initialApp);
    const [activeTab, setActiveTab] = useState('services');
    const [deploying, setDeploying] = useState(false);
    const [logDrawerOpen, setLogDrawerOpen] = useState(false);

    // Per-service runtime log controls
    const [logServiceFilter, setLogServiceFilter] = useState<string>('all');
    const [logSearch, setLogSearch] = useState('');
    const [logsPaused, setLogsPaused] = useState(false);

    // Service inspect / exec sheet
    const [sheetServiceId, setSheetServiceId] = useState<string | null>(null);
    const [sheetTab, setSheetTab] = useState<'exec' | 'inspect'>('exec');

    // Compose YAML editor draft
    const [composeDraft, setComposeDraft] = useState(initialApp.composeYaml ?? '');

    // Env vars state
    const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
    const [envDialogOpen, setEnvDialogOpen] = useState(false);
    const [envKey, setEnvKey] = useState('');
    const [envValue, setEnvValue] = useState('');
    const [envSecret, setEnvSecret] = useState(true);

    // Domains state
    const enabledZones = MOCK_CLOUDFLARE_ACCOUNTS.flatMap((acc) =>
        acc.zones.filter((z) => z.enabled).map((z) => ({ ...z, accountName: acc.name })),
    );
    const [domainDialogOpen, setDomainDialogOpen] = useState(false);
    const [editingDomainId, setEditingDomainId] = useState<string | null>(null);
    const [selectedZoneId, setSelectedZoneId] = useState<string>(enabledZones[0]?.id ?? '');
    const [subdomain, setSubdomain] = useState('');
    const [customLanHost, setCustomLanHost] = useState('');
    const [targetService, setTargetService] = useState('');
    const [targetPort, setTargetPort] = useState('8080');
    const [routingMode, setRoutingMode] = useState<'local_traefik' | 'cloudflare_tunnel'>('cloudflare_tunnel');
    const [localTlsMode, setLocalTlsMode] = useState<'dns01_acme' | 'none'>('dns01_acme');

    // Shared custom Docker networks state
    const [serverNetworks, setServerNetworks] = useState<MockNetwork[]>(() =>
        MOCK_NETWORKS.filter((n) => n.serverId === initialApp.serverId && n.kind === 'custom'),
    );
    const [networkDialogOpen, setNetworkDialogOpen] = useState(false);
    const [editingNetworkId, setEditingNetworkId] = useState<string | null>(null);
    const [selectedNetworkName, setSelectedNetworkName] = useState<string>(
        MOCK_NETWORKS.find((n) => n.serverId === initialApp.serverId && n.kind === 'custom')?.name ?? '',
    );
    const [creatingNewNetwork, setCreatingNewNetwork] = useState(false);
    const [newNetName, setNewNetName] = useState('');
    const [newNetSubnet, setNewNetSubnet] = useState('');
    const [newNetInternal, setNewNetInternal] = useState(true);
    const [attachAllServices, setAttachAllServices] = useState(true);
    const [selectedServices, setSelectedServices] = useState<string[]>([]);
    const [aliasesInput, setAliasesInput] = useState('');

    const sheetService = app.services.find((s) => s.id === sheetServiceId) ?? null;
    const latestDeployment = app.deployments[0];

    const availableServices = useMemo(() => {
        const fromYaml = parseComposeServices(composeDraft || app.composeYaml);
        if (fromYaml.length > 0) {
            return fromYaml;
        }
        return app.services.map((s) => s.serviceName);
    }, [app.composeYaml, app.services, composeDraft]);

    const hasMultipleServices = availableServices.length > 1;
    const singleServiceName = availableServices[0] ?? app.name;

    const filteredRuntimeLogs = useMemo(() => {
        const showPrefix = app.services.length > 1 && logServiceFilter === 'all';
        const lines: string[] = [];
        for (const svc of app.services) {
            if (logServiceFilter !== 'all' && svc.serviceName !== logServiceFilter) {
                continue;
            }
            for (const line of svc.runtimeLogs) {
                lines.push(showPrefix ? `[${svc.serviceName}] ${line}` : line);
            }
        }
        const q = logSearch.trim().toLowerCase();
        if (!q) {
            return lines;
        }
        return lines.filter((line) => line.toLowerCase().includes(q));
    }, [app.services, logSearch, logServiceFilter]);

    const handleServiceAction = (service: MockAppService, action: 'start' | 'stop' | 'restart') => {
        setApp((prev) => ({
            ...prev,
            services: prev.services.map((s) => {
                if (s.id !== service.id) {
                    return s;
                }
                if (action === 'stop') {
                    return { ...s, state: 'stopped', statusText: 'Exited (0) just now', cpuPercent: 0, memMb: 0 };
                }
                return { ...s, state: 'running', statusText: 'Up 2 seconds (healthy)', cpuPercent: 1.1, memMb: 72 };
            }),
        }));
        toast.success(`Sent "${action}" to service "${service.serviceName}" on ${app.serverName}`);
    };

    const handleAllServicesAction = (action: 'restart' | 'stop') => {
        setApp((prev) => ({
            ...prev,
            status: action === 'stop' ? 'stopped' : 'running',
            services: prev.services.map((s) =>
                action === 'stop'
                    ? { ...s, state: 'stopped', statusText: 'Exited (0) just now', cpuPercent: 0, memMb: 0 }
                    : { ...s, state: 'running', statusText: 'Up 2 seconds (healthy)' },
            ),
        }));
        toast.success(
            action === 'stop' ? `Stopped all services for ${app.name}` : `Restarted all services for ${app.name}`,
        );
    };

    const handleTriggerDeploy = () => {
        setDeploying(true);
        const now = new Date().toTimeString().slice(0, 8);
        const depId = `dep-${Date.now()}`;
        setApp((prev) => ({
            ...prev,
            status: 'deploying',
            deployments: [
                {
                    id: depId,
                    trigger: 'manual',
                    status: 'deploying',
                    startedAt: 'Just now',
                    duration: 'running...',
                    logs: [
                        `[${now}] Queued manual deploy for ${prev.name} onto ${prev.serverName}...`,
                        `[${now}] [agent] Reconciling image, env vars & Traefik labels on paas-proxy...`,
                    ],
                },
                ...prev.deployments,
            ],
        }));
        setActiveTab('deployments');
        toast.info(`Deployment started for ${app.name}`);

        window.setTimeout(() => {
            const doneTime = new Date().toTimeString().slice(0, 8);
            setApp((prev) => ({
                ...prev,
                status: 'running',
                lastDeployAt: 'Just now',
                services: prev.services.map((s) => ({ ...s, state: 'running', statusText: 'Up 2 seconds (healthy)' })),
                deployments: prev.deployments.map((d) =>
                    d.id === depId
                        ? {
                              ...d,
                              status: 'succeeded',
                              duration: '6s',
                              logs: [
                                  ...d.logs,
                                  `[${doneTime}] [agent] Healthcheck passed — zero-downtime rollout complete.`,
                              ],
                          }
                        : d,
                ),
            }));
            setDeploying(false);
            toast.success(`${app.name} deployed cleanly`);
        }, 900);
    };

    const handleAddEnvVar = () => {
        if (!envKey.trim()) {
            return;
        }
        const entry: MockEnvVar = {
            id: `ev-${Date.now()}`,
            key: envKey.trim().toUpperCase(),
            value: envValue,
            isSecret: envSecret,
            isBuildArg: false,
        };
        setApp((prev) => ({ ...prev, envVars: [...prev.envVars, entry] }));
        setEnvKey('');
        setEnvValue('');
        setEnvDialogOpen(false);
        toast.success(`Encrypted & saved ${entry.key}`);
    };

    const usesCloudflareZone = routingMode === 'cloudflare_tunnel' || localTlsMode === 'dns01_acme';
    const activeZone = enabledZones.find((z) => z.id === selectedZoneId) ?? enabledZones[0];
    const resolvedFqdn = usesCloudflareZone
        ? activeZone
            ? subdomain.trim()
                ? `${subdomain.trim().toLowerCase()}.${activeZone.name}`
                : activeZone.name
            : ''
        : customLanHost.trim().toLowerCase();

    const openNewDomainDialog = () => {
        setEditingDomainId(null);
        setSelectedZoneId(enabledZones[0]?.id ?? '');
        setSubdomain('');
        setCustomLanHost('');
        setTargetService(singleServiceName);
        setTargetPort('8080');
        setRoutingMode('cloudflare_tunnel');
        setLocalTlsMode('dns01_acme');
        setDomainDialogOpen(true);
    };

    const openEditDomainDialog = (domain: MockDomain) => {
        setEditingDomainId(domain.id);
        setSelectedZoneId(domain.zoneId ?? enabledZones[0]?.id ?? '');
        setSubdomain(domain.subdomain ?? '');
        setCustomLanHost(domain.fqdn);
        setTargetService(domain.targetService ?? singleServiceName);
        setTargetPort(String(domain.targetPort));
        setRoutingMode(domain.routingMode);
        setLocalTlsMode(domain.tlsMode === 'none' ? 'none' : 'dns01_acme');
        setDomainDialogOpen(true);
    };

    const handleSaveDomain = () => {
        if (!resolvedFqdn) {
            return;
        }
        const resolvedService = targetService.trim() || singleServiceName || undefined;
        const nextDomain: MockDomain = {
            id: editingDomainId ?? `dom-${Date.now()}`,
            fqdn: resolvedFqdn,
            subdomain: usesCloudflareZone ? subdomain.trim().toLowerCase() || undefined : undefined,
            zoneId: usesCloudflareZone ? activeZone?.id : undefined,
            zoneName: usesCloudflareZone ? activeZone?.name : undefined,
            targetService: resolvedService,
            targetPort: Number(targetPort) || 8080,
            routingMode,
            tlsMode: routingMode === 'cloudflare_tunnel' ? 'cloudflare_edge' : localTlsMode,
        };
        setApp((prev) => ({
            ...prev,
            domains: editingDomainId
                ? prev.domains.map((d) => (d.id === editingDomainId ? nextDomain : d))
                : [...prev.domains, nextDomain],
        }));
        setEditingDomainId(null);
        setDomainDialogOpen(false);
        toast.success(
            editingDomainId
                ? `Updated ${nextDomain.fqdn} and queued Traefik/Cloudflare reconciliation`
                : `Attached ${nextDomain.fqdn} and queued Traefik/Cloudflare sync`,
        );
    };

    const handleRemoveDomain = (domain: MockDomain) => {
        setApp((prev) => ({ ...prev, domains: prev.domains.filter((d) => d.id !== domain.id) }));
        toast.success(
            domain.routingMode === 'cloudflare_tunnel'
                ? `Removed ${domain.fqdn} (deleted Cloudflare CNAME & tunnel ingress rule)`
                : `Removed ${domain.fqdn} from Traefik`,
        );
    };

    const openAttachNetworkDialog = () => {
        setEditingNetworkId(null);
        const firstUnattached =
            serverNetworks.find((n) => !app.networks.some((an) => an.networkName === n.name)) ?? serverNetworks[0];
        setSelectedNetworkName(firstUnattached?.name ?? '');
        setCreatingNewNetwork(serverNetworks.length === 0);
        setNewNetName('');
        setNewNetSubnet('');
        setNewNetInternal(true);
        setAttachAllServices(true);
        setSelectedServices(availableServices);
        setAliasesInput('');
        setNetworkDialogOpen(true);
    };

    const openEditNetworkDialog = (attachment: MockAppNetworkAttachment) => {
        setEditingNetworkId(attachment.id);
        setSelectedNetworkName(attachment.networkName);
        setCreatingNewNetwork(false);
        setNewNetName('');
        setNewNetSubnet('');
        setAttachAllServices(attachment.targetServices.length === 0);
        setSelectedServices(attachment.targetServices.length > 0 ? attachment.targetServices : availableServices);
        setAliasesInput(attachment.aliases.join(', '));
        setNetworkDialogOpen(true);
    };

    const toggleServiceSelection = (serviceName: string) => {
        setSelectedServices((prev) =>
            prev.includes(serviceName) ? prev.filter((s) => s !== serviceName) : [...prev, serviceName],
        );
    };

    const handleSaveNetworkAttachment = () => {
        let targetNetName = selectedNetworkName;

        if (!editingNetworkId && creatingNewNetwork) {
            const sanitized = newNetName
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_.-]+/g, '-');
            if (!sanitized) {
                return;
            }
            if (!serverNetworks.some((n) => n.name === sanitized)) {
                const octet = 33 + serverNetworks.length;
                const createdNet: MockNetwork = {
                    id: `net-${Date.now()}`,
                    serverId: app.serverId,
                    name: sanitized,
                    driver: 'bridge',
                    subnet: newNetSubnet.trim() || `172.${octet}.0.0/24`,
                    gateway: `172.${octet}.0.1`,
                    internal: newNetInternal,
                    attachable: true,
                    kind: 'custom',
                    attachedContainers: [],
                };
                setServerNetworks((prev) => [...prev, createdNet]);
            }
            targetNetName = sanitized;
        }

        if (!targetNetName) {
            return;
        }

        if (!editingNetworkId && app.networks.some((n) => n.networkName === targetNetName)) {
            toast.error(`App is already attached to "${targetNetName}"`);
            return;
        }

        const parsedAliases = aliasesInput
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean);
        const scopedServices =
            !hasMultipleServices || attachAllServices
                ? []
                : selectedServices.length > 0
                  ? selectedServices
                  : [singleServiceName];

        const nextAttachment: MockAppNetworkAttachment = {
            id: editingNetworkId ?? `an-${Date.now()}`,
            networkName: targetNetName,
            targetServices: scopedServices,
            aliases: parsedAliases,
        };

        setApp((prev) => ({
            ...prev,
            networks: editingNetworkId
                ? prev.networks.map((n) => (n.id === editingNetworkId ? nextAttachment : n))
                : [...prev.networks, nextAttachment],
        }));

        setEditingNetworkId(null);
        setNetworkDialogOpen(false);
        toast.success(
            editingNetworkId
                ? `Updated network "${targetNetName}" attachment — redeploy or reconcile to apply`
                : `Attached "${targetNetName}" to ${app.name} on ${app.serverName}`,
        );
    };

    const handleDetachNetwork = (attachment: MockAppNetworkAttachment) => {
        setApp((prev) => ({
            ...prev,
            networks: prev.networks.filter((n) => n.id !== attachment.id),
        }));
        toast.success(`Detached "${attachment.networkName}" from ${app.name}`);
    };

    const openServiceLogs = (serviceName: string) => {
        setLogServiceFilter(serviceName);
        setActiveTab('logs');
    };

    const openServiceSheet = (serviceId: string, tab: 'exec' | 'inspect') => {
        setSheetServiceId(serviceId);
        setSheetTab(tab);
    };

    const hasUnsavedCompose = composeDraft !== (app.composeYaml ?? '');

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Command Center', href: '/' },
                { label: 'Apps', href: '/apps' },
                { label: app.name },
            ]}
        >
            <Head title={`${app.name} · Labstead`} />

            <PageHeader
                title={app.name}
                leading={
                    <Button variant="ghost" size="icon" asChild className="-ml-2 size-7">
                        <Link href="/apps" aria-label="Back to apps">
                            <ArrowLeft />
                        </Link>
                    </Button>
                }
                badges={
                    <>
                        <StatusBadge status={app.status} />
                        <Badge variant="outline" className="gap-1 text-[11px] font-normal">
                            <FileCode2 className="size-3" />
                            Docker Compose
                        </Badge>
                        {app.tags.map((tag) => (
                            <Badge key={tag} variant="secondary" className="font-mono text-[11px] font-normal">
                                #{tag}
                            </Badge>
                        ))}
                    </>
                }
                meta={
                    <>
                        <Link
                            href={`/servers/${app.serverId}`}
                            className="inline-flex items-center gap-1 font-mono text-[11px] hover:underline"
                        >
                            <Server className="size-3" />
                            {app.serverName}
                        </Link>
                        <span>·</span>
                        <span className="font-mono text-[11px]">docker-compose.yml</span>
                        <span>·</span>
                        <span className="text-[11px]">Last deployed {app.lastDeployAt}</span>
                    </>
                }
                actions={
                    <>
                        <Button
                            variant={logDrawerOpen ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={() => setLogDrawerOpen((prev) => !prev)}
                        >
                            <Terminal data-icon="inline-start" />
                            {logDrawerOpen ? 'Hide Logs' : 'Live Logs'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleAllServicesAction('restart')}>
                            <RotateCw data-icon="inline-start" />
                            Restart All
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleAllServicesAction('stop')}>
                            <Square data-icon="inline-start" />
                            Stop All
                        </Button>
                        <Button size="sm" onClick={handleTriggerDeploy} disabled={deploying}>
                            <Rocket data-icon="inline-start" />
                            {deploying ? 'Deploying...' : 'Deploy Now'}
                        </Button>
                    </>
                }
            />

            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-4">
                <TabsList className="w-fit flex-wrap">
                    <TabsTrigger value="services">Services ({app.services.length})</TabsTrigger>
                    <TabsTrigger value="logs">Runtime Logs</TabsTrigger>
                    <TabsTrigger value="deployments">Deployments ({app.deployments.length})</TabsTrigger>
                    <TabsTrigger value="source">Compose YAML</TabsTrigger>
                    <TabsTrigger value="env">Env Vars ({app.envVars.length})</TabsTrigger>
                    <TabsTrigger value="domains">Domains ({app.domains.length})</TabsTrigger>
                    <TabsTrigger value="networks">Networks ({app.networks.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="services">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Running Services</CardTitle>
                            <CardDescription>
                                Live containers labeled labstead.app.slug={app.slug} on {app.serverName}. Control each
                                service individually or open logs &amp; exec shells directly.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Service</TableHead>
                                        <TableHead>State</TableHead>
                                        <TableHead>CPU / Mem</TableHead>
                                        <TableHead>Domains / Ports</TableHead>
                                        <TableHead className="text-right">Controls</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {app.services.map((svc) => {
                                        const svcDomains = app.domains.filter(
                                            (d) =>
                                                d.targetService === svc.serviceName ||
                                                (!d.targetService && app.services.length === 1),
                                        );
                                        return (
                                            <TableRow key={svc.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="bg-muted flex size-8 items-center justify-center rounded-md border">
                                                            <Box className="size-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="font-mono text-sm font-medium">
                                                                {svc.serviceName}
                                                            </span>
                                                            <span className="text-muted-foreground font-mono text-xs">
                                                                {svc.shortId} · {svc.image}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-col gap-1">
                                                        <StatusBadge status={svc.state} />
                                                        <span className="text-muted-foreground text-xs">
                                                            {svc.statusText}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="font-mono text-xs tabular-nums">
                                                    {svc.cpuPercent.toFixed(1)}% · {svc.memMb} MiB
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-col gap-1 font-mono text-xs">
                                                        {svcDomains.map((d) => (
                                                            <Badge
                                                                key={d.id}
                                                                variant="secondary"
                                                                className="w-fit gap-1 text-[11px] font-normal"
                                                            >
                                                                {d.routingMode === 'cloudflare_tunnel' ? (
                                                                    <Cloud className="size-3" />
                                                                ) : (
                                                                    <Globe className="size-3" />
                                                                )}
                                                                {d.fqdn}
                                                            </Badge>
                                                        ))}
                                                        <span className="text-muted-foreground">
                                                            {(svc.networks ?? [svc.network]).join(', ')} ·{' '}
                                                            {svc.ports.join(', ') || 'internal'}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        {svc.state === 'running' ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Stop ${svc.serviceName}`}
                                                                onClick={() => handleServiceAction(svc, 'stop')}
                                                            >
                                                                <Square />
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Start ${svc.serviceName}`}
                                                                onClick={() => handleServiceAction(svc, 'start')}
                                                            >
                                                                <Play />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Restart ${svc.serviceName}`}
                                                            onClick={() => handleServiceAction(svc, 'restart')}
                                                        >
                                                            <RotateCw />
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => openServiceLogs(svc.serviceName)}
                                                        >
                                                            Logs
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => openServiceSheet(svc.id, 'exec')}
                                                        >
                                                            <Terminal data-icon="inline-start" />
                                                            Exec
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => openServiceSheet(svc.id, 'inspect')}
                                                        >
                                                            Inspect
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="logs" className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        {app.services.length > 1 ? (
                            <ToggleGroup
                                type="single"
                                value={logServiceFilter}
                                onValueChange={(value) => {
                                    if (value) {
                                        setLogServiceFilter(value);
                                    }
                                }}
                                variant="outline"
                            >
                                <ToggleGroupItem value="all">All Services ({app.services.length})</ToggleGroupItem>
                                {app.services.map((svc) => (
                                    <ToggleGroupItem key={svc.id} value={svc.serviceName} className="font-mono text-xs">
                                        {svc.serviceName}
                                    </ToggleGroupItem>
                                ))}
                            </ToggleGroup>
                        ) : (
                            <Badge variant="outline" className="font-mono text-xs font-normal">
                                Container: {app.services[0]?.containerName ?? app.name}
                            </Badge>
                        )}

                        <div className="flex items-center gap-2">
                            <div className="relative w-56">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                                <Input
                                    placeholder="Filter log lines..."
                                    value={logSearch}
                                    onChange={(e) => setLogSearch(e.target.value)}
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                            <Button variant="outline" size="sm" onClick={() => setLogsPaused((prev) => !prev)}>
                                {logsPaused ? <Play data-icon="inline-start" /> : <Pause data-icon="inline-start" />}
                                {logsPaused ? 'Resume' : 'Pause'}
                            </Button>
                        </div>
                    </div>

                    <LogConsole
                        title={
                            logServiceFilter === 'all' && app.services.length > 1
                                ? `docker compose logs -f (${app.name} · all services)`
                                : `docker logs -f ${logServiceFilter === 'all' ? (app.services[0]?.serviceName ?? app.name) : logServiceFilter}`
                        }
                        badge={logsPaused ? 'Paused' : 'Live · Reverb stream'}
                        lines={
                            filteredRuntimeLogs.length > 0 ? filteredRuntimeLogs : ['No matching runtime log lines.']
                        }
                        heightClass="h-96"
                    />
                </TabsContent>

                <TabsContent value="deployments" className="flex flex-col gap-4">
                    {latestDeployment ? (
                        <LogConsole
                            title={`Latest Deployment · ${app.name} (${latestDeployment.trigger})`}
                            badge={
                                latestDeployment.commitSha
                                    ? `commit ${latestDeployment.commitSha} · ${latestDeployment.duration}`
                                    : latestDeployment.duration
                            }
                            lines={latestDeployment.logs}
                            heightClass="h-80"
                        />
                    ) : null}

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Deployment History</CardTitle>
                            <CardDescription>
                                Persisted rollout history stored in SQLite (2 MiB log cap per run).
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Deployment</TableHead>
                                        <TableHead>Trigger</TableHead>
                                        <TableHead>Commit</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Duration</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {app.deployments.map((dep) => (
                                        <TableRow key={dep.id}>
                                            <TableCell className="font-mono text-xs">{dep.startedAt}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="text-xs font-normal">
                                                    {dep.trigger}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="font-mono text-xs">
                                                {dep.commitSha ? `${dep.commitSha} · ${dep.commitMsg}` : '—'}
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={dep.status} />
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-xs tabular-nums">
                                                {dep.duration}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="source">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <FileCode2 className="size-4" />
                                docker-compose.yml
                            </CardTitle>
                            <CardDescription>
                                labstead-agent attaches paas-proxy, custom networks, and Traefik labels via a
                                non-destructive sibling override file.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                rows={12}
                                value={composeDraft}
                                onChange={(e) => setComposeDraft(e.target.value)}
                                className="bg-muted/40 font-mono text-xs leading-relaxed"
                            />
                        </CardContent>
                        <CardFooter className="justify-between">
                            <span className="text-muted-foreground text-xs">
                                {hasUnsavedCompose ? 'Unsaved YAML changes' : 'All changes saved'}
                            </span>
                            <Button
                                size="sm"
                                disabled={!hasUnsavedCompose}
                                onClick={() => {
                                    setApp((prev) => ({ ...prev, composeYaml: composeDraft }));
                                    toast.success('Saved docker-compose.yml');
                                }}
                            >
                                <Save data-icon="inline-start" />
                                Save Compose YAML
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                <TabsContent value="env">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Encrypted Environment Variables</CardTitle>
                                <CardDescription>
                                    Encrypted at rest via laravel::crypt; masked by default in Inertia props.
                                </CardDescription>
                            </div>
                            <Dialog open={envDialogOpen} onOpenChange={setEnvDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <Plus data-icon="inline-start" />
                                        Add Variable
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Add Environment Variable</DialogTitle>
                                        <DialogDescription>
                                            Stored encrypted in SQLite and injected on deploy.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <Field>
                                            <FieldLabel htmlFor="env-key">Key</FieldLabel>
                                            <Input
                                                id="env-key"
                                                placeholder="REDIS_URL"
                                                value={envKey}
                                                onChange={(e) => setEnvKey(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="env-val">Value</FieldLabel>
                                            <Input
                                                id="env-val"
                                                type={envSecret ? 'password' : 'text'}
                                                value={envValue}
                                                onChange={(e) => setEnvValue(e.target.value)}
                                            />
                                        </Field>
                                        <Field orientation="horizontal">
                                            <Switch
                                                id="env-secret"
                                                checked={envSecret}
                                                onCheckedChange={setEnvSecret}
                                            />
                                            <FieldLabel htmlFor="env-secret">Mask as secret in UI</FieldLabel>
                                        </Field>
                                    </FieldGroup>
                                    <DialogFooter>
                                        <Button onClick={handleAddEnvVar}>Save Encrypted</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Key</TableHead>
                                        <TableHead>Value</TableHead>
                                        <TableHead>Scope</TableHead>
                                        <TableHead className="text-right">Reveal</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {app.envVars.map((env) => {
                                        const revealed = Boolean(revealedSecrets[env.id]);
                                        return (
                                            <TableRow key={env.id}>
                                                <TableCell className="font-mono text-xs font-medium">
                                                    {env.key}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs">
                                                    {env.isSecret && !revealed ? '••••••••••••••••••••' : env.value}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex gap-1.5">
                                                        {env.isSecret ? (
                                                            <Badge
                                                                variant="secondary"
                                                                className="gap-1 text-xs font-normal"
                                                            >
                                                                <Lock className="size-3" />
                                                                Secret
                                                            </Badge>
                                                        ) : null}
                                                        {env.isBuildArg ? (
                                                            <Badge variant="outline" className="text-xs font-normal">
                                                                Build Arg
                                                            </Badge>
                                                        ) : null}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {env.isSecret ? (
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={revealed ? 'Hide secret' : 'Reveal secret'}
                                                            onClick={() =>
                                                                setRevealedSecrets((prev) => ({
                                                                    ...prev,
                                                                    [env.id]: !prev[env.id],
                                                                }))
                                                            }
                                                        >
                                                            {revealed ? <EyeOff /> : <Eye />}
                                                        </Button>
                                                    ) : null}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="domains">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Domains &amp; Ingress</CardTitle>
                                <CardDescription>
                                    Route privately on LAN via Traefik DNS-01 HTTPS or expose publicly through
                                    Cloudflare Tunnels.
                                </CardDescription>
                            </div>
                            <Button size="sm" variant="outline" onClick={openNewDomainDialog}>
                                <Plus data-icon="inline-start" />
                                Attach Domain
                            </Button>

                            <Dialog
                                open={domainDialogOpen}
                                onOpenChange={(open) => {
                                    setDomainDialogOpen(open);
                                    if (!open) {
                                        setEditingDomainId(null);
                                    }
                                }}
                            >
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            {editingDomainId ? 'Edit Domain & Ingress' : 'Attach Domain'}
                                        </DialogTitle>
                                        <DialogDescription>
                                            Reconciles Traefik labels and updates Cloudflare Tunnel ingress &amp; CNAME
                                            records automatically.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field>
                                                <FieldLabel htmlFor="domain-mode">Routing Mode</FieldLabel>
                                                <Select
                                                    value={routingMode}
                                                    onValueChange={(v) =>
                                                        setRoutingMode(v as 'local_traefik' | 'cloudflare_tunnel')
                                                    }
                                                >
                                                    <SelectTrigger id="domain-mode">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            <SelectItem value="cloudflare_tunnel">
                                                                Cloudflare Tunnel (Public)
                                                            </SelectItem>
                                                            <SelectItem value="local_traefik">
                                                                Local Traefik (LAN)
                                                            </SelectItem>
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                            </Field>
                                            {routingMode === 'local_traefik' ? (
                                                <Field>
                                                    <FieldLabel htmlFor="domain-tls">Local TLS</FieldLabel>
                                                    <Select
                                                        value={localTlsMode}
                                                        onValueChange={(v) =>
                                                            setLocalTlsMode(v as 'dns01_acme' | 'none')
                                                        }
                                                    >
                                                        <SelectTrigger id="domain-tls">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectGroup>
                                                                <SelectItem value="dns01_acme">
                                                                    Cloudflare DNS-01 HTTPS
                                                                </SelectItem>
                                                                <SelectItem value="none">Plain HTTP (:80)</SelectItem>
                                                            </SelectGroup>
                                                        </SelectContent>
                                                    </Select>
                                                </Field>
                                            ) : null}
                                        </div>

                                        {usesCloudflareZone ? (
                                            <div className="grid gap-4 sm:grid-cols-2">
                                                <Field>
                                                    <FieldLabel htmlFor="domain-subdomain">
                                                        Subdomain (optional)
                                                    </FieldLabel>
                                                    <Input
                                                        id="domain-subdomain"
                                                        placeholder="api (blank = apex @)"
                                                        value={subdomain}
                                                        onChange={(e) => setSubdomain(e.target.value)}
                                                    />
                                                </Field>
                                                <Field>
                                                    <FieldLabel htmlFor="domain-zone">Cloudflare Domain</FieldLabel>
                                                    <Select value={selectedZoneId} onValueChange={setSelectedZoneId}>
                                                        <SelectTrigger id="domain-zone">
                                                            <SelectValue placeholder="Choose domain" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectGroup>
                                                                {enabledZones.map((zone) => (
                                                                    <SelectItem key={zone.id} value={zone.id}>
                                                                        {zone.name}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectGroup>
                                                        </SelectContent>
                                                    </Select>
                                                    <FieldDescription>
                                                        Manage enabled domains under Cloudflare.
                                                    </FieldDescription>
                                                </Field>
                                            </div>
                                        ) : (
                                            <Field>
                                                <FieldLabel htmlFor="domain-lan-host">LAN Hostname</FieldLabel>
                                                <Input
                                                    id="domain-lan-host"
                                                    placeholder="grafana.home.arpa"
                                                    value={customLanHost}
                                                    onChange={(e) => setCustomLanHost(e.target.value)}
                                                />
                                                <FieldDescription>
                                                    Plain HTTP host routed on LAN without Cloudflare DNS.
                                                </FieldDescription>
                                            </Field>
                                        )}

                                        {resolvedFqdn ? (
                                            <div className="bg-muted/50 flex items-center justify-between rounded-md border px-3 py-2 font-mono text-xs">
                                                <span className="text-muted-foreground">Resolved URL</span>
                                                <span className="font-medium">
                                                    {routingMode === 'local_traefik' && localTlsMode === 'none'
                                                        ? `http://${resolvedFqdn}`
                                                        : `https://${resolvedFqdn}`}
                                                </span>
                                            </div>
                                        ) : null}

                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field data-disabled={!hasMultipleServices || undefined}>
                                                <FieldLabel htmlFor="domain-service">Compose Service</FieldLabel>
                                                {hasMultipleServices ? (
                                                    <Select
                                                        value={targetService || singleServiceName}
                                                        onValueChange={setTargetService}
                                                    >
                                                        <SelectTrigger id="domain-service">
                                                            <SelectValue placeholder="Select service" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectGroup>
                                                                {availableServices.map((svc) => (
                                                                    <SelectItem
                                                                        key={svc}
                                                                        value={svc}
                                                                        className="font-mono text-xs"
                                                                    >
                                                                        {svc}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectGroup>
                                                        </SelectContent>
                                                    </Select>
                                                ) : (
                                                    <>
                                                        <Input
                                                            id="domain-service"
                                                            value={singleServiceName}
                                                            readOnly
                                                            disabled
                                                            className="font-mono text-xs"
                                                        />
                                                        <FieldDescription>Single container app</FieldDescription>
                                                    </>
                                                )}
                                            </Field>
                                            <Field>
                                                <FieldLabel htmlFor="domain-port">Container Port</FieldLabel>
                                                <Input
                                                    id="domain-port"
                                                    value={targetPort}
                                                    onChange={(e) => setTargetPort(e.target.value)}
                                                />
                                            </Field>
                                        </div>
                                    </FieldGroup>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setDomainDialogOpen(false)}>
                                            Cancel
                                        </Button>
                                        <Button onClick={handleSaveDomain}>
                                            {editingDomainId ? 'Save & Reconcile' : 'Attach & Sync'}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>FQDN</TableHead>
                                        <TableHead>Cloudflare Zone</TableHead>
                                        <TableHead>Target</TableHead>
                                        <TableHead>Routing Mode</TableHead>
                                        <TableHead>TLS</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {app.domains.map((domain) => (
                                        <TableRow key={domain.id}>
                                            <TableCell className="font-mono text-xs font-medium">
                                                {domain.fqdn}
                                            </TableCell>
                                            <TableCell>
                                                {domain.zoneName ? (
                                                    <Badge variant="outline" className="font-mono text-xs font-normal">
                                                        {domain.zoneName}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-muted-foreground text-xs">LAN only</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">
                                                {domain.targetService ? `${domain.targetService}:` : ''}
                                                {domain.targetPort}
                                            </TableCell>
                                            <TableCell>
                                                {domain.routingMode === 'cloudflare_tunnel' ? (
                                                    <Badge variant="default" className="gap-1 text-xs font-normal">
                                                        <Cloud className="size-3" />
                                                        Cloudflare Tunnel
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="secondary" className="gap-1 text-xs font-normal">
                                                        <Globe className="size-3" />
                                                        Local Traefik
                                                    </Badge>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="font-mono text-xs font-normal">
                                                    {domain.tlsMode}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        aria-label={`Edit ${domain.fqdn}`}
                                                        onClick={() => openEditDomainDialog(domain)}
                                                    >
                                                        <Pencil />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        aria-label={`Remove ${domain.fqdn}`}
                                                        onClick={() => handleRemoveDomain(domain)}
                                                    >
                                                        <Trash2 />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="networks" className="flex flex-col gap-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Shared Custom Docker Networks</CardTitle>
                                <CardDescription>
                                    Attach {app.name} to custom bridge networks on {app.serverName} so multiple apps can
                                    communicate directly by container or service hostname without exposing host ports.
                                </CardDescription>
                            </div>
                            <Dialog open={networkDialogOpen} onOpenChange={setNetworkDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" onClick={openAttachNetworkDialog}>
                                        <Plus data-icon="inline-start" />
                                        Attach Network
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-lg">
                                    <DialogHeader>
                                        <DialogTitle>
                                            {editingNetworkId ? 'Edit Network Attachment' : 'Attach Custom Network'}
                                        </DialogTitle>
                                        <DialogDescription>
                                            Declares this network as external in docker-compose.labstead.override.yml on{' '}
                                            {app.serverName}.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        {!editingNetworkId ? (
                                            <div className="flex flex-col gap-3">
                                                <ToggleGroup
                                                    type="single"
                                                    value={creatingNewNetwork ? 'create' : 'existing'}
                                                    onValueChange={(v) => {
                                                        if (v) {
                                                            setCreatingNewNetwork(v === 'create');
                                                        }
                                                    }}
                                                    variant="outline"
                                                    className="w-full"
                                                >
                                                    <ToggleGroupItem value="existing" className="flex-1">
                                                        Existing Network ({serverNetworks.length})
                                                    </ToggleGroupItem>
                                                    <ToggleGroupItem value="create" className="flex-1">
                                                        + Create New on {app.serverName}
                                                    </ToggleGroupItem>
                                                </ToggleGroup>

                                                {creatingNewNetwork ? (
                                                    <div className="flex flex-col gap-3 rounded-md border p-3">
                                                        <div className="grid gap-3 sm:grid-cols-2">
                                                            <Field>
                                                                <FieldLabel htmlFor="quick-net-name">
                                                                    New Network Name
                                                                </FieldLabel>
                                                                <Input
                                                                    id="quick-net-name"
                                                                    placeholder="backend-shared"
                                                                    value={newNetName}
                                                                    onChange={(e) => setNewNetName(e.target.value)}
                                                                    className="font-mono text-xs"
                                                                />
                                                            </Field>
                                                            <Field>
                                                                <FieldLabel htmlFor="quick-net-subnet">
                                                                    Subnet CIDR (optional)
                                                                </FieldLabel>
                                                                <Input
                                                                    id="quick-net-subnet"
                                                                    placeholder="auto"
                                                                    value={newNetSubnet}
                                                                    onChange={(e) => setNewNetSubnet(e.target.value)}
                                                                    className="font-mono text-xs"
                                                                />
                                                            </Field>
                                                        </div>
                                                        <Field orientation="horizontal">
                                                            <Switch
                                                                id="quick-net-internal"
                                                                checked={newNetInternal}
                                                                onCheckedChange={setNewNetInternal}
                                                            />
                                                            <FieldLabel htmlFor="quick-net-internal">
                                                                Internal only (no outbound internet)
                                                            </FieldLabel>
                                                        </Field>
                                                    </div>
                                                ) : (
                                                    <Field>
                                                        <FieldLabel htmlFor="attach-net-select">
                                                            Docker Network on {app.serverName}
                                                        </FieldLabel>
                                                        <Select
                                                            value={selectedNetworkName}
                                                            onValueChange={setSelectedNetworkName}
                                                        >
                                                            <SelectTrigger id="attach-net-select">
                                                                <SelectValue placeholder="Choose custom network" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectGroup>
                                                                    {serverNetworks.map((net) => (
                                                                        <SelectItem
                                                                            key={net.id}
                                                                            value={net.name}
                                                                            className="font-mono text-xs"
                                                                        >
                                                                            {net.name} ({net.subnet}
                                                                            {net.internal ? ', internal' : ''})
                                                                        </SelectItem>
                                                                    ))}
                                                                </SelectGroup>
                                                            </SelectContent>
                                                        </Select>
                                                    </Field>
                                                )}
                                            </div>
                                        ) : (
                                            <Field data-disabled>
                                                <FieldLabel htmlFor="edit-net-name">Network Name</FieldLabel>
                                                <Input
                                                    id="edit-net-name"
                                                    value={selectedNetworkName}
                                                    readOnly
                                                    disabled
                                                    className="font-mono text-xs"
                                                />
                                            </Field>
                                        )}

                                        <Field>
                                            <FieldLabel>
                                                {hasMultipleServices
                                                    ? 'Compose Services to Attach'
                                                    : 'Target Container'}
                                            </FieldLabel>
                                            {hasMultipleServices ? (
                                                <div className="flex flex-col gap-2.5 rounded-md border p-3">
                                                    <div className="flex items-center gap-2">
                                                        <Switch
                                                            id="net-all-services"
                                                            checked={attachAllServices}
                                                            onCheckedChange={setAttachAllServices}
                                                        />
                                                        <FieldLabel htmlFor="net-all-services">
                                                            Attach all services ({availableServices.join(', ')})
                                                        </FieldLabel>
                                                    </div>
                                                    {!attachAllServices ? (
                                                        <div className="flex flex-wrap gap-3 pt-1">
                                                            {availableServices.map((svc) => (
                                                                <label
                                                                    key={svc}
                                                                    className="flex cursor-pointer items-center gap-2 font-mono text-xs"
                                                                >
                                                                    <Checkbox
                                                                        checked={selectedServices.includes(svc)}
                                                                        onCheckedChange={() =>
                                                                            toggleServiceSelection(svc)
                                                                        }
                                                                    />
                                                                    {svc}
                                                                </label>
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : (
                                                <>
                                                    <Input
                                                        value={singleServiceName}
                                                        readOnly
                                                        disabled
                                                        className="font-mono text-xs"
                                                    />
                                                    <FieldDescription>Single container app</FieldDescription>
                                                </>
                                            )}
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="net-aliases">
                                                DNS Aliases (optional, comma-separated)
                                            </FieldLabel>
                                            <Input
                                                id="net-aliases"
                                                placeholder={`${app.slug}, ${app.slug}.internal`}
                                                value={aliasesInput}
                                                onChange={(e) => setAliasesInput(e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                            <FieldDescription>
                                                Other apps on this network can reach this service using these hostnames.
                                            </FieldDescription>
                                        </Field>
                                    </FieldGroup>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setNetworkDialogOpen(false)}>
                                            Cancel
                                        </Button>
                                        <Button onClick={handleSaveNetworkAttachment}>
                                            {editingNetworkId ? 'Save Changes' : 'Attach Network'}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-muted-foreground font-medium">Automatic networks:</span>
                                    <Badge variant="secondary" className="font-mono text-[11px] font-normal">
                                        paas-proxy (Traefik ingress)
                                    </Badge>
                                    <Badge variant="outline" className="font-mono text-[11px] font-normal">
                                        labstead-app-{app.slug}_default (stack private)
                                    </Badge>
                                </div>
                                <Link
                                    href={`/servers/${app.serverId}`}
                                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
                                >
                                    <Network className="size-3.5" />
                                    Manage all networks on {app.serverName}
                                </Link>
                            </div>

                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Network</TableHead>
                                        <TableHead>Services</TableHead>
                                        <TableHead>DNS Aliases</TableHead>
                                        <TableHead>Shared With</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {app.networks.length > 0 ? (
                                        app.networks.map((att) => {
                                            const netMeta = serverNetworks.find((n) => n.name === att.networkName);
                                            const sharedApps = MOCK_APPS.filter(
                                                (other) =>
                                                    other.id !== app.id &&
                                                    other.serverId === app.serverId &&
                                                    other.networks.some((n) => n.networkName === att.networkName),
                                            );
                                            return (
                                                <TableRow key={att.id}>
                                                    <TableCell>
                                                        <div className="flex flex-col gap-0.5">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-mono text-xs font-medium">
                                                                    {att.networkName}
                                                                </span>
                                                                {netMeta?.internal ? (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="gap-1 text-[11px] font-normal"
                                                                    >
                                                                        <Lock className="size-2.5" />
                                                                        Internal
                                                                    </Badge>
                                                                ) : null}
                                                            </div>
                                                            <span className="text-muted-foreground font-mono text-[11px]">
                                                                {netMeta
                                                                    ? `${netMeta.driver} · ${netMeta.subnet}`
                                                                    : 'bridge · custom'}
                                                            </span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        {att.targetServices.length === 0 ? (
                                                            <Badge variant="secondary" className="text-xs font-normal">
                                                                {hasMultipleServices
                                                                    ? 'All services'
                                                                    : singleServiceName}
                                                            </Badge>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1">
                                                                {att.targetServices.map((svc) => (
                                                                    <Badge
                                                                        key={svc}
                                                                        variant="outline"
                                                                        className="font-mono text-[11px] font-normal"
                                                                    >
                                                                        {svc}
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {att.aliases.length > 0 ? (
                                                            <div className="flex flex-wrap gap-1">
                                                                {att.aliases.map((alias) => (
                                                                    <Badge
                                                                        key={alias}
                                                                        variant="outline"
                                                                        className="font-mono text-[11px] font-normal"
                                                                    >
                                                                        {alias}
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-muted-foreground text-xs">
                                                                Default ({singleServiceName})
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {sharedApps.length > 0 ? (
                                                            <div className="flex flex-wrap gap-1">
                                                                {sharedApps.map((other) => (
                                                                    <Badge
                                                                        key={other.id}
                                                                        variant="secondary"
                                                                        className="font-mono text-[11px] font-normal"
                                                                        asChild
                                                                    >
                                                                        <Link href={`/apps/${other.id}`}>
                                                                            {other.name}
                                                                        </Link>
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-muted-foreground text-xs">
                                                                No other apps yet
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Edit ${att.networkName}`}
                                                                onClick={() => openEditNetworkDialog(att)}
                                                            >
                                                                <Pencil />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Detach ${att.networkName}`}
                                                                onClick={() => handleDetachNetwork(att)}
                                                            >
                                                                <Trash2 />
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    ) : (
                                        <TableRow>
                                            <TableCell
                                                colSpan={5}
                                                className="text-muted-foreground py-8 text-center text-xs"
                                            >
                                                No custom shared networks attached. Click &ldquo;Attach Network&rdquo;
                                                to connect this app with other apps on {app.serverName}.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {logDrawerOpen ? (
                <div className="bg-card sticky bottom-3 z-20 flex flex-col overflow-hidden rounded-lg border shadow-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                        <div className="flex items-center gap-2">
                            <span className="bg-status-success size-1.5 rounded-full" />
                            <span className="font-mono text-xs font-medium">Docked Live Logs · {app.name}</span>
                            {app.services.length > 1 ? (
                                <ToggleGroup
                                    type="single"
                                    value={logServiceFilter}
                                    onValueChange={(v) => {
                                        if (v) {
                                            setLogServiceFilter(v);
                                        }
                                    }}
                                    variant="outline"
                                    size="sm"
                                >
                                    <ToggleGroupItem value="all" className="h-6 px-2 font-mono text-[11px]">
                                        All
                                    </ToggleGroupItem>
                                    {app.services.map((s) => (
                                        <ToggleGroupItem
                                            key={s.id}
                                            value={s.serviceName}
                                            className="h-6 px-2 font-mono text-[11px]"
                                        >
                                            {s.serviceName}
                                        </ToggleGroupItem>
                                    ))}
                                </ToggleGroup>
                            ) : null}
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-6"
                            aria-label="Close docked logs"
                            onClick={() => setLogDrawerOpen(false)}
                        >
                            <X className="size-3.5" />
                        </Button>
                    </div>
                    <LogConsole
                        title={
                            logServiceFilter === 'all'
                                ? `${app.name} · multiplexed`
                                : `${app.name} / ${logServiceFilter}`
                        }
                        badge={logsPaused ? 'Paused' : 'Live Reverb'}
                        lines={filteredRuntimeLogs}
                        heightClass="h-44"
                    />
                </div>
            ) : null}

            <Sheet open={Boolean(sheetService)} onOpenChange={(open) => !open && setSheetServiceId(null)}>
                <SheetContent size="xl">
                    {sheetService ? (
                        <>
                            <SheetHeader>
                                <SheetTitle className="flex items-center gap-2 font-mono">
                                    {sheetService.serviceName}
                                    <StatusBadge status={sheetService.state} />
                                </SheetTitle>
                                <SheetDescription className="truncate font-mono text-xs">
                                    {sheetService.containerName} ({sheetService.shortId}) · {sheetService.image}
                                </SheetDescription>
                            </SheetHeader>

                            <Tabs
                                value={sheetTab}
                                onValueChange={(v) => setSheetTab(v as 'exec' | 'inspect')}
                                className="flex min-h-0 flex-1 flex-col"
                            >
                                <div className="bg-muted/20 border-b px-6 py-2">
                                    <TabsList className="h-8">
                                        <TabsTrigger value="exec" className="text-xs">
                                            Exec Terminal
                                        </TabsTrigger>
                                        <TabsTrigger value="inspect" className="text-xs">
                                            Inspect JSON
                                        </TabsTrigger>
                                    </TabsList>
                                </div>

                                <SheetBody>
                                    <TabsContent value="exec" className="mt-0 flex-1">
                                        <InteractiveTerminal
                                            key={sheetService.id}
                                            title={`docker exec -it ${sheetService.containerName} /bin/sh`}
                                            subtitle="xterm.js PTY"
                                            prompt={`${sheetService.serviceName} #`}
                                            welcomeLines={[
                                                `Attached interactive TTY to ${sheetService.containerName} on ${app.serverName}.`,
                                                'Type "help", "uptime", or "clear".',
                                                '',
                                            ]}
                                        />
                                    </TabsContent>

                                    <TabsContent value="inspect" className="mt-0 flex-1">
                                        <ScrollArea className="bg-console text-console-foreground h-[480px] rounded-lg border p-4">
                                            <pre className="font-mono text-xs leading-relaxed">
                                                {sheetService.inspectJson}
                                            </pre>
                                        </ScrollArea>
                                    </TabsContent>
                                </SheetBody>
                            </Tabs>
                        </>
                    ) : null}
                </SheetContent>
            </Sheet>
        </AppLayout>
    );
}
