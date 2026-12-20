import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Box,
    Cloud,
    Cog,
    Database,
    Eye,
    EyeOff,
    GitBranch,
    Globe,
    History,
    Lock,
    Network,
    Pause,
    Play,
    Plus,
    Rocket,
    RotateCcw,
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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PageHeader } from '@/components/workspace/PageHeader';
import {
    MOCK_CLOUDFLARE_ACCOUNTS,
    MOCK_SITES,
    type MockDomain,
    type MockSite,
    type MockSiteDeployment,
    type MockSiteService,
    type MockSiteWorker,
    type SiteServiceKind,
} from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';
import { FRAMEWORK_META } from './Index';

interface SiteShowProps {
    siteId: string;
}

const SERVICE_CATALOG: Array<{
    kind: SiteServiceKind;
    label: string;
    category: 'database' | 'cache' | 'broker';
    defaultVersion: string;
    internalHost: string;
    defaultPort: number;
    description: string;
}> = [
    {
        kind: 'postgresql',
        label: 'PostgreSQL',
        category: 'database',
        defaultVersion: '17-alpine',
        internalHost: 'db',
        defaultPort: 5432,
        description: 'Dedicated PostgreSQL container with persistent volume and auto-wired DB_* / DATABASE_URL.',
    },
    {
        kind: 'mysql',
        label: 'MySQL',
        category: 'database',
        defaultVersion: '8.4',
        internalHost: 'db',
        defaultPort: 3306,
        description: 'Dedicated MySQL 8.4 container inside the site private network.',
    },
    {
        kind: 'mariadb',
        label: 'MariaDB',
        category: 'database',
        defaultVersion: '11.4',
        internalHost: 'db',
        defaultPort: 3306,
        description: 'Dedicated MariaDB 11.4 container inside the site private network.',
    },
    {
        kind: 'sqlite',
        label: 'SQLite',
        category: 'database',
        defaultVersion: 'embedded',
        internalHost: '/app/storage/database.sqlite',
        defaultPort: 0,
        description: 'Persistent Docker volume mounted for zero-overhead SQLite WAL persistence.',
    },
    {
        kind: 'redis',
        label: 'Redis',
        category: 'cache',
        defaultVersion: '7-alpine',
        internalHost: 'redis',
        defaultPort: 6379,
        description: 'Dedicated Redis 7 container for cache, sessions, Horizon, Reverb, and queues.',
    },
    {
        kind: 'rabbitmq',
        label: 'RabbitMQ',
        category: 'broker',
        defaultVersion: '4-management-alpine',
        internalHost: 'rabbitmq',
        defaultPort: 5672,
        description: 'Dedicated RabbitMQ AMQP broker with auto-wired RABBITMQ_* and AMQP_URL.',
    },
];

export default function SiteShow({ siteId }: SiteShowProps) {
    const initialSite = MOCK_SITES.find((s) => s.id === siteId) ?? MOCK_SITES[0];
    const [site, setSite] = useState<MockSite>(initialSite);
    const [activeTab, setActiveTab] = useState('overview');
    const [deploying, setDeploying] = useState(false);
    const [logDrawerOpen, setLogDrawerOpen] = useState(false);
    const [logComponentFilter, setLogComponentFilter] = useState<string>('all');
    const [logSearch, setLogSearch] = useState('');
    const [consoleTarget, setConsoleTarget] = useState<'web' | 'db' | 'redis'>('web');

    // Worker dialog state
    const [workerDialogOpen, setWorkerDialogOpen] = useState(false);
    const [newWorkerName, setNewWorkerName] = useState('');
    const [newWorkerCommand, setNewWorkerCommand] = useState('');
    const [newWorkerReplicas, setNewWorkerReplicas] = useState('1');
    const [selectedWorkerLogId, setSelectedWorkerLogId] = useState<string | null>(initialSite.workers[0]?.id ?? null);

    // Pipeline / Hooks state
    const [hooksDraft, setHooksDraft] = useState(initialSite.deployHooks.join('\n'));
    const [branchDraft, setBranchDraft] = useState(initialSite.branch);
    const [dockerfileDraft, setDockerfileDraft] = useState(initialSite.dockerfilePath ?? '');
    const [healthcheckDraft, setHealthcheckDraft] = useState(initialSite.healthcheckPath ?? '');

    // Env vars state
    const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
    const [envDialogOpen, setEnvDialogOpen] = useState(false);
    const [envKey, setEnvKey] = useState('');
    const [envValue, setEnvValue] = useState('');
    const [envSecret, setEnvSecret] = useState(true);
    const [envBuildArg, setEnvBuildArg] = useState(false);

    // Domains state
    const enabledZones = MOCK_CLOUDFLARE_ACCOUNTS.flatMap((acc) => acc.zones.filter((z) => z.enabled));
    const [domainDialogOpen, setDomainDialogOpen] = useState(false);
    const [selectedZoneId, setSelectedZoneId] = useState<string>(enabledZones[0]?.id ?? '');
    const [subdomain, setSubdomain] = useState('');
    const [targetComponent, setTargetComponent] = useState('web');
    const [targetPort, setTargetPort] = useState(String(initialSite.internalPort));
    const [routingMode, setRoutingMode] = useState<'local_traefik' | 'cloudflare_tunnel'>('cloudflare_tunnel');

    const latestDeployment = site.deployments[0];
    const hasDatabase = site.services.some(
        (s) => s.enabled && ['postgresql', 'mysql', 'mariadb', 'sqlite'].includes(s.kind),
    );
    const hasRedis = site.services.some((s) => s.enabled && s.kind === 'redis');
    const hasRabbitmq = site.services.some((s) => s.enabled && s.kind === 'rabbitmq');

    const workerMissingDependency = (worker: MockSiteWorker): string | null => {
        if (worker.requiresService === 'redis' && !hasRedis) {
            return 'Requires per-site Redis service';
        }
        if (worker.requiresService === 'rabbitmq' && !hasRabbitmq) {
            return 'Requires per-site RabbitMQ service';
        }
        if (worker.requiresService === 'database' && !hasDatabase) {
            return 'Requires per-site Database service';
        }
        return null;
    };

    const filteredLogs = useMemo(() => {
        const lines: string[] = [];
        if (logComponentFilter === 'all' || logComponentFilter === 'web') {
            for (const line of site.webMetrics.runtimeLogs) {
                lines.push(logComponentFilter === 'all' ? `[web] ${line}` : line);
            }
        }
        for (const worker of site.workers) {
            if (!worker.enabled) {
                continue;
            }
            if (logComponentFilter === 'all' || logComponentFilter === `worker:${worker.name}`) {
                for (const line of worker.logs) {
                    lines.push(logComponentFilter === 'all' ? `[worker:${worker.name}] ${line}` : line);
                }
            }
        }
        const q = logSearch.trim().toLowerCase();
        return q ? lines.filter((l) => l.toLowerCase().includes(q)) : lines;
    }, [logComponentFilter, logSearch, site.webMetrics.runtimeLogs, site.workers]);

    const handleTogglePause = () => {
        const nextPaused = !site.isPaused;
        setSite((prev) => ({
            ...prev,
            isPaused: nextPaused,
            status: nextPaused ? 'paused' : 'running',
            webMetrics: {
                ...prev.webMetrics,
                statusText: nextPaused ? 'Paused (503 Maintenance)' : 'Up 2s (healthy)',
                cpuPercent: nextPaused ? 0 : 1.5,
                memMb: nextPaused ? 0 : 112,
            },
            workers: prev.workers.map((w) => (w.enabled ? { ...w, status: nextPaused ? 'paused' : 'running' } : w)),
        }));
        toast.success(
            nextPaused
                ? `Paused ${site.name}: web & workers stopped, Traefik serving 503 Maintenance (DB volumes preserved)`
                : `Resumed ${site.name} on ${site.serverName}`,
        );
    };

    const handleTriggerDeploy = () => {
        setDeploying(true);
        const now = new Date().toTimeString().slice(0, 8);
        const depId = `sdep-${Date.now().toString().slice(-4)}`;
        const imageRef = `registry.serglab.io/sites/${site.slug}:${depId}`;

        setSite((prev) => ({
            ...prev,
            status: 'building',
            isPaused: false,
            deployments: [
                {
                    id: depId,
                    trigger: 'manual',
                    status: 'building',
                    commitSha: 'f4a92c1',
                    commitMsg: 'manual deploy from Labstead UI',
                    imageRef,
                    startedAt: 'Just now',
                    duration: 'running...',
                    logs: [
                        `[${now}] Minting short-lived GitHub App token for ${prev.repoFullName}@${prev.branch}`,
                        `[${now}] Dispatching DeploySite (${FRAMEWORK_META[prev.framework].label}) to ${prev.serverName}`,
                        `[${now}] Building isolated container image ${imageRef}...`,
                    ],
                },
                ...prev.deployments,
            ],
        }));
        setActiveTab('deployments');
        toast.info(`Build & deploy started for ${site.name}`);

        window.setTimeout(() => {
            const done = new Date().toTimeString().slice(0, 8);
            setSite((prev) => ({
                ...prev,
                status: 'running',
                lastDeployAt: 'Just now',
                webMetrics: {
                    ...prev.webMetrics,
                    image: imageRef,
                    statusText: 'Up 2s (healthy)',
                },
                workers: prev.workers.map((w) => (w.enabled ? { ...w, status: 'running' } : w)),
                deployments: prev.deployments.map((d) =>
                    d.id === depId
                        ? {
                              ...d,
                              status: 'succeeded',
                              duration: '38s',
                              logs: [
                                  ...d.logs,
                                  `[${done}] Reconciled private network labstead-site-${prev.slug} & backing services`,
                                  ...prev.deployHooks.map(
                                      (h, i) => `[${done}] Hook [${i + 1}/${prev.deployHooks.length}]: ${h} -> OK`,
                                  ),
                                  `[${done}] Health probe passed — swapped web & restarted enabled workers.`,
                              ],
                          }
                        : d,
                ),
            }));
            setDeploying(false);
            toast.success(`${site.name} deployed cleanly`);
        }, 900);
    };

    const handleRollback = (target: MockSiteDeployment) => {
        const depId = `sdep-rb-${Date.now().toString().slice(-4)}`;
        setSite((prev) => ({
            ...prev,
            status: 'running',
            isPaused: false,
            lastDeployAt: 'Just now (rollback)',
            webMetrics: {
                ...prev.webMetrics,
                image: target.imageRef,
                statusText: 'Up 1s (rolled back)',
            },
            deployments: [
                {
                    id: depId,
                    trigger: 'rollback',
                    status: 'succeeded',
                    commitSha: target.commitSha,
                    commitMsg: `Rollback to ${target.id}`,
                    imageRef: target.imageRef,
                    startedAt: 'Just now',
                    duration: '4s',
                    logs: [
                        `[rollback] Dispatching RollbackSite -> ${target.imageRef} on ${prev.serverName}`,
                        `[rollback] Swapped web + worker containers without Git rebuild (zero downtime).`,
                    ],
                },
                ...prev.deployments,
            ],
        }));
        toast.success(`Rolled back ${site.name} to ${target.imageRef}`);
    };

    const handleToggleService = (kind: SiteServiceKind) => {
        const catalog = SERVICE_CATALOG.find((c) => c.kind === kind);
        if (!catalog) {
            return;
        }
        const existing = site.services.find((s) => s.kind === kind);

        if (existing && existing.enabled) {
            setSite((prev) => ({
                ...prev,
                services: prev.services.map((s) => (s.kind === kind ? { ...s, enabled: false, status: 'stopped' } : s)),
            }));
            toast.info(`Disabled per-site ${catalog.label} (volume ${existing.volumeName} preserved)`);
            return;
        }

        const secretPass = `${kind.slice(0, 3)}-${site.slug}-9xK4mN`;
        const nextService: MockSiteService = existing
            ? { ...existing, enabled: true, status: 'running' }
            : {
                  id: `ss-${site.slug}-${kind}`,
                  kind,
                  version: catalog.defaultVersion,
                  enabled: true,
                  autoWireEnv: true,
                  databaseName: catalog.category === 'database' ? site.slug.replace(/-/g, '_') : undefined,
                  username: kind === 'redis' || kind === 'sqlite' ? undefined : site.slug.replace(/-/g, '_'),
                  password: kind === 'sqlite' ? undefined : secretPass,
                  volumeName: `labstead-site-${site.slug}-${catalog.category === 'database' ? 'db' : kind}`,
                  status: 'running',
                  cpuPercent: 0.4,
                  memMb: kind === 'redis' ? 32 : 96,
              };

        setSite((prev) => {
            const withoutSameDb =
                catalog.category === 'database'
                    ? prev.services.map((s) =>
                          ['postgresql', 'mysql', 'mariadb', 'sqlite'].includes(s.kind) && s.kind !== kind
                              ? { ...s, enabled: false, status: 'stopped' as const }
                              : s,
                      )
                    : prev.services;
            const existsInList = withoutSameDb.some((s) => s.kind === kind);
            const nextServices = existsInList
                ? withoutSameDb.map((s) => (s.kind === kind ? nextService : s))
                : [...withoutSameDb, nextService];

            const wiredKeys = new Set(prev.envVars.map((e) => e.key));
            const extraEnv: MockSite['envVars'] = [];
            if (catalog.category === 'database' && kind !== 'sqlite' && !wiredKeys.has('DB_HOST')) {
                extraEnv.push(
                    {
                        id: `sev-auto-${Date.now()}-1`,
                        key: 'DB_HOST',
                        value: 'db',
                        isSecret: false,
                        isBuildArg: false,
                        managedByService: kind,
                    },
                    {
                        id: `sev-auto-${Date.now()}-2`,
                        key: 'DB_PASSWORD',
                        value: secretPass,
                        isSecret: true,
                        isBuildArg: false,
                        managedByService: kind,
                    },
                );
            }
            if (kind === 'redis' && !wiredKeys.has('REDIS_HOST')) {
                extraEnv.push(
                    {
                        id: `sev-auto-${Date.now()}-3`,
                        key: 'REDIS_HOST',
                        value: 'redis',
                        isSecret: false,
                        isBuildArg: false,
                        managedByService: 'redis',
                    },
                    {
                        id: `sev-auto-${Date.now()}-4`,
                        key: 'REDIS_PASSWORD',
                        value: secretPass,
                        isSecret: true,
                        isBuildArg: false,
                        managedByService: 'redis',
                    },
                );
            }
            if (kind === 'rabbitmq' && !wiredKeys.has('RABBITMQ_HOST')) {
                extraEnv.push(
                    {
                        id: `sev-auto-${Date.now()}-5`,
                        key: 'RABBITMQ_HOST',
                        value: 'rabbitmq',
                        isSecret: false,
                        isBuildArg: false,
                        managedByService: 'rabbitmq',
                    },
                    {
                        id: `sev-auto-${Date.now()}-6`,
                        key: 'AMQP_URL',
                        value: `amqp://${site.slug}:${secretPass}@rabbitmq:5672/`,
                        isSecret: true,
                        isBuildArg: false,
                        managedByService: 'rabbitmq',
                    },
                );
            }

            return {
                ...prev,
                services: nextServices,
                envVars: [...prev.envVars, ...extraEnv],
            };
        });
        toast.success(`Enabled isolated ${catalog.label} and auto-wired .env credentials`);
    };

    const handleWorkerOp = (worker: MockSiteWorker, op: 'start' | 'stop' | 'restart') => {
        const missing = workerMissingDependency(worker);
        if (op !== 'stop' && missing) {
            toast.error(`Cannot start worker "${worker.name}": ${missing}`);
            return;
        }
        setSite((prev) => ({
            ...prev,
            workers: prev.workers.map((w) =>
                w.id === worker.id
                    ? {
                          ...w,
                          enabled: op === 'stop' ? w.enabled : true,
                          status: op === 'stop' ? 'stopped' : 'running',
                          cpuPercent: op === 'stop' ? 0 : 0.4,
                          memMb: op === 'stop' ? 0 : 48,
                      }
                    : w,
            ),
        }));
        toast.success(`Sent "${op}" to worker "${worker.name}" on ${site.serverName}`);
    };

    const handleAddWorker = () => {
        if (!newWorkerName.trim() || !newWorkerCommand.trim()) {
            return;
        }
        const created: MockSiteWorker = {
            id: `sw-${Date.now()}`,
            name: newWorkerName
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9-_]+/g, '-'),
            preset: 'custom',
            command: newWorkerCommand.trim(),
            replicas: Math.max(1, Number(newWorkerReplicas) || 1),
            enabled: true,
            status: 'running',
            cpuPercent: 0.2,
            memMb: 42,
            logs: [`[worker] Started custom worker "${newWorkerName.trim()}" -> ${newWorkerCommand.trim()}`],
        };
        setSite((prev) => ({ ...prev, workers: [...prev.workers, created] }));
        setSelectedWorkerLogId(created.id);
        setNewWorkerName('');
        setNewWorkerCommand('');
        setNewWorkerReplicas('1');
        setWorkerDialogOpen(false);
        toast.success(`Added worker "${created.name}"`);
    };

    const handleAddEnvVar = () => {
        if (!envKey.trim()) {
            return;
        }
        const key = envKey.trim().toUpperCase();
        setSite((prev) => ({
            ...prev,
            envVars: [
                ...prev.envVars,
                {
                    id: `sev-${Date.now()}`,
                    key,
                    value: envValue,
                    isSecret: envSecret,
                    isBuildArg: envBuildArg,
                },
            ],
        }));
        setEnvKey('');
        setEnvValue('');
        setEnvBuildArg(false);
        setEnvDialogOpen(false);
        toast.success(`Encrypted & saved ${key}`);
    };

    const handleAttachDomain = () => {
        const zone = enabledZones.find((z) => z.id === selectedZoneId) ?? enabledZones[0];
        if (!zone) {
            return;
        }
        const fqdn = subdomain.trim() ? `${subdomain.trim().toLowerCase()}.${zone.name}` : zone.name;
        const nextDomain: MockDomain = {
            id: `sdom-${Date.now()}`,
            fqdn,
            subdomain: subdomain.trim().toLowerCase() || undefined,
            zoneId: zone.id,
            zoneName: zone.name,
            targetService: targetComponent,
            targetPort: Number(targetPort) || site.internalPort,
            routingMode,
            tlsMode: routingMode === 'cloudflare_tunnel' ? 'cloudflare_edge' : 'dns01_acme',
        };
        setSite((prev) => ({ ...prev, domains: [...prev.domains, nextDomain] }));
        setSubdomain('');
        setDomainDialogOpen(false);
        toast.success(`Attached ${fqdn} -> ${targetComponent}:${nextDomain.targetPort}`);
    };

    const consolePreset = useMemo(() => {
        if (consoleTarget === 'db') {
            return {
                title: `Isolated DB Shell · labstead-site-${site.slug}-db`,
                prompt: `root@labstead-site-${site.slug}-db:/#`,
                initialLines: [
                    `Connected to isolated database container on private network labstead-site-${site.slug}`,
                    `Type "psql -U ${site.slug.replace(/-/g, '_')}" or "mysql" to inspect tables.`,
                ],
            };
        }
        if (consoleTarget === 'redis') {
            return {
                title: `Isolated Redis CLI · labstead-site-${site.slug}-redis`,
                prompt: `redis:6379>`,
                initialLines: [`Connected to labstead-site-${site.slug}-redis (Redis 7)`],
            };
        }
        return {
            title: `Site Web Console · ${site.webMetrics.containerName}`,
            prompt: `www-data@${site.slug}:/app$`,
            initialLines: [
                `Attached interactive PTY to ${site.webMetrics.containerName} (${FRAMEWORK_META[site.framework].label})`,
                site.framework === 'laravel_php'
                    ? 'Tip: run "php artisan tinker" or "php artisan migrate:status"'
                    : site.framework === 'laravel_rust'
                      ? `Tip: run "./${site.slug} route:list" or "./${site.slug} migrate"`
                      : 'Interactive container shell ready.',
            ],
        };
    }, [consoleTarget, site.framework, site.slug, site.webMetrics.containerName]);

    const exposedDomainTargets = useMemo(() => {
        const targets = [{ name: 'web', port: site.internalPort }];
        for (const w of site.workers) {
            if (w.exposePort) {
                targets.push({ name: w.name, port: w.exposePort });
            }
        }
        return targets;
    }, [site.internalPort, site.workers]);

    const selectedWorkerForLogs = site.workers.find((w) => w.id === selectedWorkerLogId) ?? site.workers[0] ?? null;

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Command Center', href: '/' },
                { label: 'Sites', href: '/sites' },
                { label: site.name },
            ]}
        >
            <Head title={`${site.name} · Sites · Labstead`} />

            <PageHeader
                title={site.name}
                leading={
                    <Button variant="ghost" size="icon" asChild className="-ml-2 size-7">
                        <Link href="/sites" aria-label="Back to sites">
                            <ArrowLeft />
                        </Link>
                    </Button>
                }
                badges={
                    <>
                        <StatusBadge status={site.status} />
                        <Badge variant="outline" className="font-mono text-[11px] font-normal">
                            {FRAMEWORK_META[site.framework].label}
                        </Badge>
                        <Badge variant="secondary" className="font-mono text-[11px] font-normal">
                            Isolated Docker Env
                        </Badge>
                    </>
                }
                meta={
                    <>
                        <Link
                            href={`/servers/${site.serverId}`}
                            className="inline-flex items-center gap-1 font-mono text-[11px] hover:underline"
                        >
                            <Server className="size-3" />
                            {site.serverName}
                        </Link>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            <GitBranch className="size-3" />
                            {site.repoFullName}@{site.branch}
                        </span>
                        <span>·</span>
                        <span className="text-[11px]">Last deployed {site.lastDeployAt}</span>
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
                        <Button variant="outline" size="sm" onClick={handleTogglePause}>
                            {site.isPaused ? (
                                <>
                                    <Play data-icon="inline-start" />
                                    Resume
                                </>
                            ) : (
                                <>
                                    <Pause data-icon="inline-start" />
                                    Pause
                                </>
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => toast.success(`Restarted isolated stack for ${site.name}`)}
                        >
                            <RotateCw data-icon="inline-start" />
                            Restart
                        </Button>
                        <Button size="sm" onClick={handleTriggerDeploy} disabled={deploying}>
                            <Rocket data-icon="inline-start" />
                            {deploying ? 'Building...' : 'Deploy Now'}
                        </Button>
                    </>
                }
            />

            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-4">
                <TabsList className="w-fit flex-wrap">
                    <TabsTrigger value="overview">Overview &amp; Console</TabsTrigger>
                    <TabsTrigger value="services">
                        Backing Services ({site.services.filter((s) => s.enabled).length})
                    </TabsTrigger>
                    <TabsTrigger value="workers">Workers ({site.workers.filter((w) => w.enabled).length})</TabsTrigger>
                    <TabsTrigger value="deployments">Deployments ({site.deployments.length})</TabsTrigger>
                    <TabsTrigger value="pipeline">Build &amp; Pipeline</TabsTrigger>
                    <TabsTrigger value="env">Env Vars ({site.envVars.length})</TabsTrigger>
                    <TabsTrigger value="domains">Domains ({site.domains.length})</TabsTrigger>
                    <TabsTrigger value="networks">Networks</TabsTrigger>
                </TabsList>

                {/* OVERVIEW & INTERACTIVE CONSOLE */}
                <TabsContent value="overview" className="flex flex-col gap-4">
                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="font-mono text-[10px] uppercase">
                                    Web Container
                                </CardDescription>
                                <CardTitle className="flex items-center justify-between text-sm">
                                    <span className="truncate font-mono">{site.webMetrics.containerName}</span>
                                    <StatusBadge status={site.status} />
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-muted-foreground flex flex-col gap-1 font-mono text-xs tabular-nums">
                                <span>{site.webMetrics.statusText}</span>
                                <span>
                                    CPU {site.webMetrics.cpuPercent.toFixed(1)}% · RAM {site.webMetrics.memMb} MiB
                                </span>
                                <span className="truncate text-[11px]">{site.webMetrics.image}</span>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="font-mono text-[10px] uppercase">
                                    Isolated Private Network
                                </CardDescription>
                                <CardTitle className="font-mono text-sm">labstead-site-{site.slug}</CardTitle>
                            </CardHeader>
                            <CardContent className="flex flex-wrap gap-1.5">
                                <Badge variant="secondary" className="font-mono text-[11px] font-normal">
                                    web:{site.internalPort}
                                </Badge>
                                {site.services
                                    .filter((s) => s.enabled)
                                    .map((svc) => (
                                        <Badge
                                            key={svc.id}
                                            variant="outline"
                                            className="font-mono text-[11px] font-normal"
                                        >
                                            {svc.kind}:{svc.version}
                                        </Badge>
                                    ))}
                                {site.workers
                                    .filter((w) => w.enabled)
                                    .map((w) => (
                                        <Badge
                                            key={w.id}
                                            variant="outline"
                                            className="font-mono text-[11px] font-normal"
                                        >
                                            worker-{w.name}
                                        </Badge>
                                    ))}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="font-mono text-[10px] uppercase">
                                    Ingress &amp; Rollback
                                </CardDescription>
                                <CardTitle className="text-sm">
                                    {site.domains[0]?.fqdn ?? 'No public domain attached'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex flex-col gap-2 text-xs">
                                <span className="text-muted-foreground">
                                    {site.domains.length} domain{site.domains.length === 1 ? '' : 's'} ·{' '}
                                    {site.deployments.length} immutable release
                                    {site.deployments.length === 1 ? '' : 's'}
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    <Button variant="outline" size="sm" onClick={() => setActiveTab('services')}>
                                        <Database data-icon="inline-start" />
                                        Services
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={() => setActiveTab('workers')}>
                                        <Cog data-icon="inline-start" />
                                        Workers
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <Card>
                        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Terminal className="size-4" />
                                    Site Container Console
                                </CardTitle>
                                <CardDescription>
                                    Interactive xterm.js exec session inside this site&apos;s isolated containers on{' '}
                                    {site.serverName}.
                                </CardDescription>
                            </div>
                            <ToggleGroup
                                type="single"
                                value={consoleTarget}
                                onValueChange={(v) => {
                                    if (v) {
                                        setConsoleTarget(v as 'web' | 'db' | 'redis');
                                    }
                                }}
                                variant="outline"
                                size="sm"
                            >
                                <ToggleGroupItem value="web">Web / App</ToggleGroupItem>
                                {hasDatabase ? <ToggleGroupItem value="db">DB Shell</ToggleGroupItem> : null}
                                {hasRedis ? <ToggleGroupItem value="redis">Redis CLI</ToggleGroupItem> : null}
                            </ToggleGroup>
                        </CardHeader>
                        <CardContent>
                            <InteractiveTerminal
                                key={`${site.id}-${consoleTarget}`}
                                title={consolePreset.title}
                                prompt={consolePreset.prompt}
                                welcomeLines={consolePreset.initialLines}
                                cannedResponses={{
                                    'php artisan migrate:status': [
                                        '  Migration name ................................... Batch / Status',
                                        '  0001_01_01_000000_create_users_table ............... [1] Ran',
                                        '  2026_12_18_000001_create_orders_table .............. [2] Ran',
                                    ],
                                    'php artisan tinker': [
                                        'Psy Shell v0.12.7 (PHP 8.4.2 — cli)',
                                        '> User::count() => 142',
                                    ],
                                    ping: ['PONG'],
                                }}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* PER-SITE ISOLATED BACKING SERVICES */}
                <TabsContent value="services" className="flex flex-col gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Dedicated Per-Site Backing Services</CardTitle>
                            <CardDescription>
                                Each enabled service runs as an isolated container inside private network{' '}
                                <span className="font-mono">labstead-site-{site.slug}</span> with its own persistent
                                volume, zero exposed host ports, and automatic encrypted{' '}
                                <span className="font-mono">.env</span> wiring.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                            {SERVICE_CATALOG.map((item) => {
                                const current = site.services.find((s) => s.kind === item.kind);
                                const isEnabled = Boolean(current?.enabled);
                                return (
                                    <div
                                        key={item.kind}
                                        className="flex flex-col justify-between gap-3 rounded-lg border p-4"
                                    >
                                        <div className="flex flex-col gap-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <Database className="text-muted-foreground size-4" />
                                                    <span className="text-sm font-semibold">{item.label}</span>
                                                </div>
                                                <Switch
                                                    checked={isEnabled}
                                                    onCheckedChange={() => handleToggleService(item.kind)}
                                                    aria-label={`Toggle ${item.label}`}
                                                />
                                            </div>
                                            <p className="text-muted-foreground text-xs">{item.description}</p>
                                        </div>

                                        <div className="bg-muted/40 flex flex-col gap-1 rounded-md border px-3 py-2 font-mono text-[11px]">
                                            <div className="flex items-center justify-between">
                                                <span className="text-muted-foreground">Status</span>
                                                <StatusBadge
                                                    status={isEnabled ? (current?.status ?? 'running') : 'stopped'}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-muted-foreground">Host</span>
                                                <span>
                                                    {item.defaultPort > 0
                                                        ? `${item.internalHost}:${item.defaultPort}`
                                                        : item.internalHost}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-muted-foreground">Version</span>
                                                <span>{current?.version ?? item.defaultVersion}</span>
                                            </div>
                                            {isEnabled && current ? (
                                                <div className="flex items-center justify-between">
                                                    <span className="text-muted-foreground">Volume</span>
                                                    <span className="truncate">{current.volumeName}</span>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* MANAGED WORKERS & SCHEDULER */}
                <TabsContent value="workers" className="flex flex-col gap-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Managed Background Workers &amp; Scheduler</CardTitle>
                                <CardDescription>
                                    Each worker runs as an isolated container reusing{' '}
                                    <span className="font-mono">{site.webMetrics.image}</span> on private network{' '}
                                    <span className="font-mono">labstead-site-{site.slug}</span>.
                                </CardDescription>
                            </div>
                            <Dialog open={workerDialogOpen} onOpenChange={setWorkerDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <Plus data-icon="inline-start" />
                                        Add Worker
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Add Site Worker</DialogTitle>
                                        <DialogDescription>
                                            Run a long-lived background process alongside this site&apos;s web
                                            container.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <div className="grid gap-4 sm:grid-cols-3">
                                            <div className="sm:col-span-2">
                                                <Field>
                                                    <FieldLabel htmlFor="wrk-name">Worker Name</FieldLabel>
                                                    <Input
                                                        id="wrk-name"
                                                        placeholder="emails-worker"
                                                        value={newWorkerName}
                                                        onChange={(e) => setNewWorkerName(e.target.value)}
                                                    />
                                                </Field>
                                            </div>
                                            <Field>
                                                <FieldLabel htmlFor="wrk-replicas">Replicas</FieldLabel>
                                                <Input
                                                    id="wrk-replicas"
                                                    type="number"
                                                    min={1}
                                                    value={newWorkerReplicas}
                                                    onChange={(e) => setNewWorkerReplicas(e.target.value)}
                                                />
                                            </Field>
                                        </div>
                                        <Field>
                                            <FieldLabel htmlFor="wrk-cmd">Command</FieldLabel>
                                            <Input
                                                id="wrk-cmd"
                                                placeholder="php artisan queue:work --queue=emails --tries=3"
                                                className="font-mono text-xs"
                                                value={newWorkerCommand}
                                                onChange={(e) => setNewWorkerCommand(e.target.value)}
                                            />
                                        </Field>
                                    </FieldGroup>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setWorkerDialogOpen(false)}>
                                            Cancel
                                        </Button>
                                        <Button onClick={handleAddWorker}>Add Worker</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            {site.workers.length > 0 ? (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Worker</TableHead>
                                            <TableHead>Command</TableHead>
                                            <TableHead>State &amp; Guardrails</TableHead>
                                            <TableHead>Resources</TableHead>
                                            <TableHead className="text-right">Controls</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {site.workers.map((worker) => {
                                            const missingDep = workerMissingDependency(worker);
                                            return (
                                                <TableRow key={worker.id}>
                                                    <TableCell>
                                                        <div className="flex flex-col gap-0.5">
                                                            <span className="font-mono text-xs font-semibold">
                                                                {worker.name}
                                                            </span>
                                                            <span className="text-muted-foreground font-mono text-[11px]">
                                                                {worker.preset} · ×{worker.replicas}
                                                                {worker.exposePort ? ` · :${worker.exposePort}` : ''}
                                                            </span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="max-w-[280px] truncate font-mono text-xs">
                                                        {worker.command}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex flex-col gap-1">
                                                            <StatusBadge status={worker.status} />
                                                            {missingDep ? (
                                                                <span className="text-status-warning inline-flex items-center gap-1 text-[11px]">
                                                                    <AlertTriangle className="size-3" />
                                                                    {missingDep}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs tabular-nums">
                                                        {worker.cpuPercent.toFixed(1)}% · {worker.memMb} MiB
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {worker.status === 'running' ? (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`Stop ${worker.name}`}
                                                                    onClick={() => handleWorkerOp(worker, 'stop')}
                                                                >
                                                                    <Square />
                                                                </Button>
                                                            ) : (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`Start ${worker.name}`}
                                                                    onClick={() => handleWorkerOp(worker, 'start')}
                                                                >
                                                                    <Play />
                                                                </Button>
                                                            )}
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label={`Restart ${worker.name}`}
                                                                onClick={() => handleWorkerOp(worker, 'restart')}
                                                            >
                                                                <RotateCw />
                                                            </Button>
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => setSelectedWorkerLogId(worker.id)}
                                                            >
                                                                Logs
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            ) : (
                                <div className="text-muted-foreground rounded-md border border-dashed p-6 text-center text-xs">
                                    No background workers configured for this {FRAMEWORK_META[site.framework].label}{' '}
                                    site.
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {selectedWorkerForLogs ? (
                        <LogConsole
                            title={`Worker Logs · worker-${selectedWorkerForLogs.name}`}
                            badge={selectedWorkerForLogs.status}
                            lines={selectedWorkerForLogs.logs}
                            heightClass="h-52"
                        />
                    ) : null}
                </TabsContent>

                {/* DEPLOYMENTS & 1-CLICK ROLLBACKS */}
                <TabsContent value="deployments" className="flex flex-col gap-4">
                    {latestDeployment ? (
                        <LogConsole
                            title={`Latest Deployment · ${site.name} (${latestDeployment.trigger})`}
                            badge={`${latestDeployment.commitSha ?? 'image'} · ${latestDeployment.duration}`}
                            lines={latestDeployment.logs}
                            heightClass="h-72"
                        />
                    ) : null}

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <History className="size-4" />
                                Release History &amp; Immutable Rollbacks
                            </CardTitle>
                            <CardDescription>
                                Every deploy builds an immutable image tag so you can roll back in seconds without
                                rebuilding from Git.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Release</TableHead>
                                        <TableHead>Trigger</TableHead>
                                        <TableHead>Commit &amp; Image</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {site.deployments.map((dep, idx) => (
                                        <TableRow key={dep.id}>
                                            <TableCell className="font-mono text-xs">
                                                {dep.startedAt} ({dep.duration})
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="text-xs font-normal">
                                                    {dep.trigger}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col font-mono text-xs">
                                                    <span>
                                                        {dep.commitSha ? `${dep.commitSha} · ${dep.commitMsg}` : dep.id}
                                                    </span>
                                                    <span className="text-muted-foreground text-[11px]">
                                                        {dep.imageRef}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={dep.status} />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {idx === 0 ? (
                                                    <Badge variant="secondary" className="font-mono text-[10px]">
                                                        Active
                                                    </Badge>
                                                ) : (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleRollback(dep)}
                                                    >
                                                        <RotateCcw data-icon="inline-start" />
                                                        Rollback
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* BUILD & DEPLOY PIPELINE */}
                <TabsContent value="pipeline">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Git Source, Runtime Preset &amp; Deploy Hooks</CardTitle>
                            <CardDescription>
                                Configured directly in Labstead (no .lerd.yaml required). Built on {site.serverName}{' '}
                                into an isolated per-site Docker image.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <Field>
                                        <FieldLabel htmlFor="pipe-repo">Repository</FieldLabel>
                                        <Input
                                            id="pipe-repo"
                                            value={site.repoFullName}
                                            readOnly
                                            disabled
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="pipe-branch">Branch</FieldLabel>
                                        <Input
                                            id="pipe-branch"
                                            value={branchDraft}
                                            onChange={(e) => setBranchDraft(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="pipe-framework">Framework</FieldLabel>
                                        <Input
                                            id="pipe-framework"
                                            value={FRAMEWORK_META[site.framework].label}
                                            readOnly
                                            disabled
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="pipe-dockerfile">
                                            Custom Dockerfile Override (optional)
                                        </FieldLabel>
                                        <Input
                                            id="pipe-dockerfile"
                                            placeholder="Leave blank to use Labstead preset Dockerfile"
                                            value={dockerfileDraft}
                                            onChange={(e) => setDockerfileDraft(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="pipe-health">Healthcheck Path (optional)</FieldLabel>
                                        <Input
                                            id="pipe-health"
                                            placeholder="/up"
                                            value={healthcheckDraft}
                                            onChange={(e) => setHealthcheckDraft(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                </div>

                                <Field>
                                    <FieldLabel htmlFor="pipe-hooks">
                                        Post-Build / Release Deploy Hooks (one command per line)
                                    </FieldLabel>
                                    <Textarea
                                        id="pipe-hooks"
                                        rows={5}
                                        value={hooksDraft}
                                        onChange={(e) => setHooksDraft(e.target.value)}
                                        className="font-mono text-xs"
                                    />
                                    <FieldDescription>
                                        Executed sequentially against the newly built image on private network
                                        labstead-site-{site.slug} before swapping traffic.
                                    </FieldDescription>
                                </Field>
                            </FieldGroup>
                        </CardContent>
                        <CardFooter className="justify-end">
                            <Button
                                size="sm"
                                onClick={() => {
                                    setSite((prev) => ({
                                        ...prev,
                                        branch: branchDraft.trim() || prev.branch,
                                        dockerfilePath: dockerfileDraft.trim() || undefined,
                                        healthcheckPath: healthcheckDraft.trim() || undefined,
                                        deployHooks: hooksDraft
                                            .split('\n')
                                            .map((l) => l.trim())
                                            .filter(Boolean),
                                    }));
                                    toast.success('Saved pipeline & deploy hooks');
                                }}
                            >
                                <Save data-icon="inline-start" />
                                Save Pipeline
                            </Button>
                        </CardFooter>
                    </Card>
                </TabsContent>

                {/* ENCRYPTED ENV VARS */}
                <TabsContent value="env">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Encrypted Site Environment Variables</CardTitle>
                                <CardDescription>
                                    Stored encrypted via laravel::crypt; includes credentials auto-wired from enabled
                                    per-site services.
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
                                        <DialogTitle>Add Site Environment Variable</DialogTitle>
                                        <DialogDescription>
                                            Injected into web and worker containers on deploy.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <Field>
                                            <FieldLabel htmlFor="senv-key">Key</FieldLabel>
                                            <Input
                                                id="senv-key"
                                                placeholder="STRIPE_SECRET"
                                                value={envKey}
                                                onChange={(e) => setEnvKey(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="senv-val">Value</FieldLabel>
                                            <Input
                                                id="senv-val"
                                                type={envSecret ? 'password' : 'text'}
                                                value={envValue}
                                                onChange={(e) => setEnvValue(e.target.value)}
                                            />
                                        </Field>
                                        <Field orientation="horizontal">
                                            <Switch
                                                id="senv-secret"
                                                checked={envSecret}
                                                onCheckedChange={setEnvSecret}
                                            />
                                            <FieldLabel htmlFor="senv-secret">Mask as secret in UI</FieldLabel>
                                        </Field>
                                        <Field orientation="horizontal">
                                            <Switch
                                                id="senv-buildarg"
                                                checked={envBuildArg}
                                                onCheckedChange={setEnvBuildArg}
                                            />
                                            <FieldLabel htmlFor="senv-buildarg">
                                                Pass as Docker --build-arg (e.g. VITE_* / NEXT_PUBLIC_*)
                                            </FieldLabel>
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
                                        <TableHead>Origin &amp; Scope</TableHead>
                                        <TableHead className="text-right">Reveal</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {site.envVars.map((env) => {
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
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {env.managedByService ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="gap-1 font-mono text-[11px] font-normal"
                                                            >
                                                                <Database className="size-3" />
                                                                auto:{env.managedByService}
                                                            </Badge>
                                                        ) : null}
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
                                                            aria-label={revealed ? 'Hide value' : 'Reveal value'}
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

                {/* DOMAINS */}
                <TabsContent value="domains">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <div className="flex flex-col gap-1">
                                <CardTitle className="text-base">Site Domains &amp; Ingress</CardTitle>
                                <CardDescription>
                                    Route Cloudflare Tunnel or Local Traefik DNS-01 HTTPS traffic to this site&apos;s
                                    web container or WebSocket workers (e.g. Reverb).
                                </CardDescription>
                            </div>
                            <Dialog open={domainDialogOpen} onOpenChange={setDomainDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm">
                                        <Plus data-icon="inline-start" />
                                        Attach Domain
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Attach Domain to {site.name}</DialogTitle>
                                        <DialogDescription>
                                            Automatically syncs Traefik labels and Cloudflare Tunnel / CNAME records.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field>
                                                <FieldLabel htmlFor="sdom-sub">Subdomain</FieldLabel>
                                                <Input
                                                    id="sdom-sub"
                                                    placeholder="shop"
                                                    value={subdomain}
                                                    onChange={(e) => setSubdomain(e.target.value)}
                                                />
                                            </Field>
                                            <Field>
                                                <FieldLabel htmlFor="sdom-zone">Cloudflare Zone</FieldLabel>
                                                <Select value={selectedZoneId} onValueChange={setSelectedZoneId}>
                                                    <SelectTrigger id="sdom-zone">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            {enabledZones.map((z) => (
                                                                <SelectItem key={z.id} value={z.id}>
                                                                    {z.name}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                            </Field>
                                        </div>

                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field>
                                                <FieldLabel htmlFor="sdom-comp">Target Component</FieldLabel>
                                                <Select
                                                    value={targetComponent}
                                                    onValueChange={(val) => {
                                                        setTargetComponent(val);
                                                        const match = exposedDomainTargets.find((t) => t.name === val);
                                                        if (match) {
                                                            setTargetPort(String(match.port));
                                                        }
                                                    }}
                                                >
                                                    <SelectTrigger id="sdom-comp">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            {exposedDomainTargets.map((t) => (
                                                                <SelectItem key={t.name} value={t.name}>
                                                                    {t.name} (:{t.port})
                                                                </SelectItem>
                                                            ))}
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                            </Field>
                                            <Field>
                                                <FieldLabel htmlFor="sdom-mode">Routing Mode</FieldLabel>
                                                <Select
                                                    value={routingMode}
                                                    onValueChange={(v) =>
                                                        setRoutingMode(v as 'local_traefik' | 'cloudflare_tunnel')
                                                    }
                                                >
                                                    <SelectTrigger id="sdom-mode">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectGroup>
                                                            <SelectItem value="cloudflare_tunnel">
                                                                Cloudflare Tunnel (Public)
                                                            </SelectItem>
                                                            <SelectItem value="local_traefik">
                                                                Local Traefik (LAN DNS-01)
                                                            </SelectItem>
                                                        </SelectGroup>
                                                    </SelectContent>
                                                </Select>
                                            </Field>
                                        </div>
                                    </FieldGroup>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setDomainDialogOpen(false)}>
                                            Cancel
                                        </Button>
                                        <Button onClick={handleAttachDomain}>Attach &amp; Sync</Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>FQDN</TableHead>
                                        <TableHead>Target</TableHead>
                                        <TableHead>Routing</TableHead>
                                        <TableHead>TLS</TableHead>
                                        <TableHead className="text-right">Remove</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {site.domains.map((dom) => (
                                        <TableRow key={dom.id}>
                                            <TableCell className="font-mono text-xs font-medium">{dom.fqdn}</TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">
                                                {dom.targetService ?? 'web'}:{dom.targetPort}
                                            </TableCell>
                                            <TableCell>
                                                {dom.routingMode === 'cloudflare_tunnel' ? (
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
                                                    {dom.tlsMode}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Remove ${dom.fqdn}`}
                                                    onClick={() => {
                                                        setSite((prev) => ({
                                                            ...prev,
                                                            domains: prev.domains.filter((d) => d.id !== dom.id),
                                                        }));
                                                        toast.success(`Detached ${dom.fqdn}`);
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

                {/* NETWORKS */}
                <TabsContent value="networks">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Network className="size-4" />
                                Isolated &amp; Shared Docker Networks
                            </CardTitle>
                            <CardDescription>
                                Every site runs in its own private Docker network on {site.serverName}; optionally join
                                custom shared networks to talk to Compose Apps.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-3">
                            <div className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2.5 text-xs">
                                <span className="text-muted-foreground font-medium">Automatic networks:</span>
                                <Badge variant="secondary" className="font-mono text-[11px] font-normal">
                                    labstead-site-{site.slug} (isolated private)
                                </Badge>
                                <Badge variant="outline" className="font-mono text-[11px] font-normal">
                                    paas-proxy (Traefik ingress)
                                </Badge>
                            </div>
                            {site.networks.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                    {site.networks.map((att) => (
                                        <Badge key={att.id} variant="secondary" className="gap-1.5 font-mono text-xs">
                                            <Box className="size-3" />
                                            {att.networkName}
                                        </Badge>
                                    ))}
                                </div>
                            ) : (
                                <span className="text-muted-foreground text-xs">
                                    Strictly isolated — no external shared Docker networks attached.
                                </span>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Collapsible Docked Bottom Live Log Drawer */}
            {logDrawerOpen ? (
                <div className="bg-card fixed inset-x-0 bottom-0 z-40 border-t shadow-lg lg:left-60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold">
                                <Terminal className="size-3.5" />
                                Live Logs · {site.name}
                            </span>
                            <ToggleGroup
                                type="single"
                                value={logComponentFilter}
                                onValueChange={(v) => {
                                    if (v) {
                                        setLogComponentFilter(v);
                                    }
                                }}
                                variant="outline"
                                size="sm"
                            >
                                <ToggleGroupItem value="all" className="h-6 text-[11px]">
                                    All
                                </ToggleGroupItem>
                                <ToggleGroupItem value="web" className="h-6 font-mono text-[11px]">
                                    web
                                </ToggleGroupItem>
                                {site.workers
                                    .filter((w) => w.enabled)
                                    .map((w) => (
                                        <ToggleGroupItem
                                            key={w.id}
                                            value={`worker:${w.name}`}
                                            className="h-6 font-mono text-[11px]"
                                        >
                                            {w.name}
                                        </ToggleGroupItem>
                                    ))}
                            </ToggleGroup>
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="relative w-44">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2" />
                                <Input
                                    placeholder="Filter..."
                                    value={logSearch}
                                    onChange={(e) => setLogSearch(e.target.value)}
                                    className="h-7 pl-7 text-xs"
                                />
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                aria-label="Close live log drawer"
                                onClick={() => setLogDrawerOpen(false)}
                            >
                                <X />
                            </Button>
                        </div>
                    </div>

                    <div className="p-3">
                        <LogConsole
                            title={`docker compose -p labstead-site-${site.slug} logs -f`}
                            badge={site.isPaused ? 'Paused' : 'Live · Reverb'}
                            lines={filteredLogs.length > 0 ? filteredLogs : ['No matching runtime log lines.']}
                            heightClass="h-44"
                        />
                    </div>
                </div>
            ) : null}
        </AppLayout>
    );
}
