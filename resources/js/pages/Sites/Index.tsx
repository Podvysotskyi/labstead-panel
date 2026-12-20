import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    Cloud,
    Cog,
    Database,
    GitBranch,
    Globe,
    Pause,
    Play,
    Plus,
    Rocket,
    Search,
    Server,
    Shield,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LogConsole } from '@/components/prototype/InteractiveTerminal';
import { StatusBadge } from '@/components/prototype/StatusBadge';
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import {
    MOCK_GITHUB_REPOS,
    MOCK_SERVERS,
    MOCK_SITES,
    type MockSite,
    type MockSiteService,
    type MockSiteWorker,
    type SiteFramework,
    type SiteServiceKind,
} from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';

export const FRAMEWORK_META: Record<
    SiteFramework,
    { label: string; shortLabel: string; defaultPort: number; runtimeSummary: string }
> = {
    laravel_php: {
        label: 'Laravel PHP',
        shortLabel: 'Laravel PHP',
        defaultPort: 8080,
        runtimeSummary: 'PHP-FPM + Nginx container',
    },
    laravel_rust: {
        label: 'Laravel Rust',
        shortLabel: 'Laravel Rust',
        defaultPort: 8000,
        runtimeSummary: 'Multi-stage Rust binary container',
    },
    nextjs: {
        label: 'Next.js',
        shortLabel: 'Next.js',
        defaultPort: 3000,
        runtimeSummary: 'Node.js standalone container',
    },
    vite: {
        label: 'Vite',
        shortLabel: 'Vite',
        defaultPort: 80,
        runtimeSummary: 'Node build → nginx:alpine SPA',
    },
    static: {
        label: 'Static',
        shortLabel: 'Static',
        defaultPort: 80,
        runtimeSummary: 'Lightweight nginx:alpine',
    },
};

function defaultWorkersFor(framework: SiteFramework, slug: string): MockSiteWorker[] {
    if (framework === 'laravel_php') {
        return [
            {
                id: `sw-${slug}-queue`,
                name: 'queue',
                preset: 'queue',
                command: 'php artisan queue:work --tries=3 --timeout=120',
                replicas: 1,
                enabled: true,
                requiresService: 'redis',
                status: 'stopped',
                cpuPercent: 0,
                memMb: 0,
                logs: ['[ready] Queue worker will start on first deploy.'],
            },
            {
                id: `sw-${slug}-schedule`,
                name: 'schedule',
                preset: 'schedule',
                command: 'php artisan schedule:work',
                replicas: 1,
                enabled: true,
                status: 'stopped',
                cpuPercent: 0,
                memMb: 0,
                logs: ['[ready] Scheduler will start on first deploy.'],
            },
        ];
    }
    if (framework === 'laravel_rust') {
        return [
            {
                id: `sw-${slug}-queue`,
                name: 'queue',
                preset: 'queue',
                command: `./${slug} queue:work`,
                replicas: 1,
                enabled: true,
                requiresService: 'database',
                status: 'stopped',
                cpuPercent: 0,
                memMb: 0,
                logs: ['[ready] Queue worker will start on first deploy.'],
            },
            {
                id: `sw-${slug}-schedule`,
                name: 'schedule',
                preset: 'schedule',
                command: `./${slug} schedule:work`,
                replicas: 1,
                enabled: true,
                status: 'stopped',
                cpuPercent: 0,
                memMb: 0,
                logs: ['[ready] Scheduler will start on first deploy.'],
            },
        ];
    }
    return [];
}

function defaultHooksFor(framework: SiteFramework, slug: string): string[] {
    if (framework === 'laravel_php') {
        return ['php artisan migrate --force', 'php artisan storage:link', 'php artisan optimize'];
    }
    if (framework === 'laravel_rust') {
        return [`./${slug} migrate`];
    }
    return [];
}

export default function SitesIndex() {
    const [sites, setSites] = useState<MockSite[]>(MOCK_SITES);
    const [selectedSiteId, setSelectedSiteId] = useState<string>(MOCK_SITES[0]?.id ?? '');
    const [search, setSearch] = useState('');
    const [frameworkFilter, setFrameworkFilter] = useState<string>('all');
    const [serverFilter, setServerFilter] = useState<string>('all');

    // New Site wizard state
    const [createOpen, setCreateOpen] = useState(false);
    const [repoFullName, setRepoFullName] = useState(MOCK_GITHUB_REPOS[0].fullName);
    const [branch, setBranch] = useState(MOCK_GITHUB_REPOS[0].branches[0] ?? 'main');
    const [framework, setFramework] = useState<SiteFramework>(MOCK_GITHUB_REPOS[0].detectedFramework);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [serverId, setServerId] = useState(MOCK_SERVERS[0]?.id ?? 'pve-docker-01');
    const [databaseKind, setDatabaseKind] = useState<'none' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlite'>(
        'postgresql',
    );
    const [enableRedis, setEnableRedis] = useState(true);
    const [enableRabbitmq, setEnableRabbitmq] = useState(false);
    const [autoDeploy, setAutoDeploy] = useState(true);

    const selectedRepoTree = MOCK_GITHUB_REPOS.find((r) => r.fullName === repoFullName) ?? MOCK_GITHUB_REPOS[0];

    const handleRepoChange = (nextRepo: string) => {
        setRepoFullName(nextRepo);
        const tree = MOCK_GITHUB_REPOS.find((r) => r.fullName === nextRepo) ?? MOCK_GITHUB_REPOS[0];
        setBranch(tree.branches[0] ?? 'main');
        setFramework(tree.detectedFramework);
        const isBackend =
            tree.detectedFramework === 'laravel_php' ||
            tree.detectedFramework === 'laravel_rust' ||
            tree.detectedFramework === 'nextjs';
        setDatabaseKind(isBackend ? 'postgresql' : 'none');
        setEnableRedis(tree.detectedFramework === 'laravel_php' || tree.detectedFramework === 'laravel_rust');
        setEnableRabbitmq(false);
    };

    const filteredSites = sites.filter((site) => {
        const matchesFramework = frameworkFilter === 'all' || site.framework === frameworkFilter;
        const matchesServer = serverFilter === 'all' || site.serverId === serverFilter;
        const q = search.trim().toLowerCase();
        const matchesQuery =
            !q ||
            site.name.toLowerCase().includes(q) ||
            site.repoFullName.toLowerCase().includes(q) ||
            site.serverName.toLowerCase().includes(q) ||
            FRAMEWORK_META[site.framework].label.toLowerCase().includes(q) ||
            site.tags.some((t) => t.toLowerCase().includes(q));
        return matchesFramework && matchesServer && matchesQuery;
    });

    const selectedSite = filteredSites.find((s) => s.id === selectedSiteId) ?? filteredSites[0] ?? null;

    const handleCreateSite = () => {
        const server = MOCK_SERVERS.find((s) => s.id === serverId) ?? MOCK_SERVERS[0];
        const fallbackName = repoFullName.split('/')[1] ?? 'new-site';
        const siteName = name.trim() || `${fallbackName}-staging`;
        const slug = siteName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const meta = FRAMEWORK_META[framework];

        const services: MockSiteService[] = [];
        const envVars: MockSite['envVars'] = [];

        if (databaseKind !== 'none') {
            const dbVersion =
                databaseKind === 'postgresql'
                    ? '17-alpine'
                    : databaseKind === 'mysql'
                      ? '8.4'
                      : databaseKind === 'mariadb'
                        ? '11.4'
                        : 'embedded';
            const dbPassword = `db-${slug}-auto9xK2`;
            services.push({
                id: `ss-${slug}-db`,
                kind: databaseKind,
                version: dbVersion,
                enabled: true,
                autoWireEnv: true,
                databaseName: slug.replace(/-/g, '_'),
                username: slug.replace(/-/g, '_'),
                password: databaseKind === 'sqlite' ? undefined : dbPassword,
                volumeName: `labstead-site-${slug}-db`,
                status: 'pending',
                cpuPercent: 0,
                memMb: 0,
            });
            if (databaseKind !== 'sqlite') {
                envVars.push(
                    {
                        id: `sev-${slug}-db-host`,
                        key: 'DB_HOST',
                        value: 'db',
                        isSecret: false,
                        isBuildArg: false,
                        managedByService: databaseKind,
                    },
                    {
                        id: `sev-${slug}-db-pass`,
                        key: 'DB_PASSWORD',
                        value: dbPassword,
                        isSecret: true,
                        isBuildArg: false,
                        managedByService: databaseKind,
                    },
                );
            }
        }

        if (enableRedis) {
            const redisPassword = `rd-${slug}-auto4pW7`;
            services.push({
                id: `ss-${slug}-redis`,
                kind: 'redis',
                version: '7-alpine',
                enabled: true,
                autoWireEnv: true,
                password: redisPassword,
                volumeName: `labstead-site-${slug}-redis`,
                status: 'pending',
                cpuPercent: 0,
                memMb: 0,
            });
            envVars.push(
                {
                    id: `sev-${slug}-rd-host`,
                    key: 'REDIS_HOST',
                    value: 'redis',
                    isSecret: false,
                    isBuildArg: false,
                    managedByService: 'redis',
                },
                {
                    id: `sev-${slug}-rd-pass`,
                    key: 'REDIS_PASSWORD',
                    value: redisPassword,
                    isSecret: true,
                    isBuildArg: false,
                    managedByService: 'redis',
                },
            );
        }

        if (enableRabbitmq) {
            const rmqPassword = `rmq-${slug}-auto7zN3`;
            services.push({
                id: `ss-${slug}-rabbitmq`,
                kind: 'rabbitmq',
                version: '4-management-alpine',
                enabled: true,
                autoWireEnv: true,
                username: slug.replace(/-/g, '_'),
                password: rmqPassword,
                volumeName: `labstead-site-${slug}-rabbitmq`,
                status: 'pending',
                cpuPercent: 0,
                memMb: 0,
            });
            envVars.push({
                id: `sev-${slug}-rmq-url`,
                key: 'AMQP_URL',
                value: `amqp://${slug.replace(/-/g, '_')}:${rmqPassword}@rabbitmq:5672/`,
                isSecret: true,
                isBuildArg: false,
                managedByService: 'rabbitmq',
            });
        }

        const created: MockSite = {
            id: slug,
            slug,
            name: siteName,
            description: description.trim() || `${meta.label} site deployed from ${repoFullName}`,
            tags: [framework.replace('_', '-')],
            framework,
            serverId: server.id,
            serverName: server.name,
            status: 'pending',
            isPaused: false,
            repoFullName,
            branch,
            rootDirectory: '.',
            internalPort: meta.defaultPort,
            healthcheckPath: framework === 'laravel_php' || framework === 'laravel_rust' ? '/up' : undefined,
            autoDeploy,
            lastDeployAt: 'Not deployed yet',
            runtimeConfig: {
                phpVersion: framework === 'laravel_php' ? '8.4' : undefined,
                phpExtensions: framework === 'laravel_php' ? ['pdo_pgsql', 'redis', 'bcmath'] : undefined,
                nodeVersion: framework !== 'static' ? '22' : undefined,
                packageManager: 'npm',
                publicDir: framework === 'laravel_php' || framework === 'static' ? 'public' : undefined,
                outputDir: framework === 'vite' ? 'dist' : undefined,
                spaFallback: framework === 'vite',
                rustBinary: framework === 'laravel_rust' ? slug : undefined,
            },
            deployHooks: defaultHooksFor(framework, slug),
            webMetrics: {
                containerName: `labstead-site-${slug}-web`,
                image: `labstead-site-${slug}:pending`,
                statusText: 'Pending initial build',
                cpuPercent: 0,
                memMb: 0,
                runtimeLogs: [`[ready] Isolated environment labstead-site-${slug} queued for ${server.name}.`],
            },
            services,
            workers: defaultWorkersFor(framework, slug),
            envVars,
            domains: [],
            networks: [],
            deployments: [
                {
                    id: `sdep-${Date.now()}`,
                    trigger: 'manual',
                    status: 'pending',
                    imageRef: `labstead-site-${slug}:pending`,
                    startedAt: 'Pending',
                    duration: '—',
                    logs: [
                        `[ready] Site "${siteName}" (${meta.label}) assigned to ${server.name}. Open workspace and click Deploy Now.`,
                    ],
                },
            ],
        };

        setSites((prev) => [created, ...prev]);
        setSelectedSiteId(created.id);
        setName('');
        setDescription('');
        setCreateOpen(false);
        toast.success(`Created ${meta.label} site "${siteName}" on ${server.name}`);
    };

    const handleTogglePause = (site: MockSite) => {
        const nextPaused = !site.isPaused;
        setSites((prev) =>
            prev.map((s) =>
                s.id === site.id
                    ? {
                          ...s,
                          isPaused: nextPaused,
                          status: nextPaused ? 'paused' : 'running',
                          webMetrics: {
                              ...s.webMetrics,
                              statusText: nextPaused ? 'Paused (503 Maintenance)' : 'Up 2s (healthy)',
                              cpuPercent: nextPaused ? 0 : 1.4,
                              memMb: nextPaused ? 0 : 96,
                          },
                          workers: s.workers.map((w) =>
                              w.enabled ? { ...w, status: nextPaused ? 'paused' : 'running' } : w,
                          ),
                      }
                    : s,
            ),
        );
        toast.success(
            nextPaused
                ? `Paused ${site.name} (web & workers stopped; DB volumes preserved)`
                : `Resumed ${site.name} on ${site.serverName}`,
        );
    };

    const previewLogs = useMemo(() => {
        if (!selectedSite) {
            return [];
        }
        const workerLines = selectedSite.workers
            .filter((w) => w.enabled)
            .flatMap((w) => w.logs.slice(0, 2).map((line) => `[worker:${w.name}] ${line}`));
        return [...selectedSite.webMetrics.runtimeLogs.map((l) => `[web] ${l}`), ...workerLines];
    }, [selectedSite]);

    const serviceBadgeLabel = (kind: SiteServiceKind) => {
        switch (kind) {
            case 'postgresql':
                return 'PostgreSQL';
            case 'mysql':
                return 'MySQL';
            case 'mariadb':
                return 'MariaDB';
            case 'sqlite':
                return 'SQLite';
            case 'redis':
                return 'Redis';
            case 'rabbitmq':
                return 'RabbitMQ';
        }
    };

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Sites' }]}>
            <Head title="Sites · Labstead" />

            <PageHeader
                title="Sites"
                description="Deploy Git repositories (Laravel PHP, Laravel Rust, Next.js, Vite, Static) into isolated per-site Docker environments on any server with dedicated DB, Redis, RabbitMQ, and workers."
                actions={
                    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm">
                                <Plus data-icon="inline-start" />
                                New Site
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-xl">
                            <DialogHeader>
                                <DialogTitle>Deploy Git Site</DialogTitle>
                                <DialogDescription>
                                    Each site gets its own isolated Docker network, container image, and optional
                                    dedicated Database, Redis, and RabbitMQ on your chosen server.
                                </DialogDescription>
                            </DialogHeader>

                            <FieldGroup>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="site-repo">GitHub Repository</FieldLabel>
                                        <Select value={repoFullName} onValueChange={handleRepoChange}>
                                            <SelectTrigger id="site-repo">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    {MOCK_GITHUB_REPOS.map((repo) => (
                                                        <SelectItem key={repo.fullName} value={repo.fullName}>
                                                            {repo.fullName}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="site-branch">Branch</FieldLabel>
                                        <Select value={branch} onValueChange={setBranch}>
                                            <SelectTrigger id="site-branch">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    {selectedRepoTree.branches.map((b) => (
                                                        <SelectItem key={b} value={b}>
                                                            {b}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="site-framework">Framework Preset</FieldLabel>
                                        <Select
                                            value={framework}
                                            onValueChange={(v) => setFramework(v as SiteFramework)}
                                        >
                                            <SelectTrigger id="site-framework">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    {(Object.keys(FRAMEWORK_META) as SiteFramework[]).map((key) => (
                                                        <SelectItem key={key} value={key}>
                                                            {FRAMEWORK_META[key].label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                        <FieldDescription>
                                            Auto-detected: {FRAMEWORK_META[selectedRepoTree.detectedFramework].label} ·{' '}
                                            {FRAMEWORK_META[framework].runtimeSummary}
                                        </FieldDescription>
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="site-server">Target Server</FieldLabel>
                                        <Select value={serverId} onValueChange={setServerId}>
                                            <SelectTrigger id="site-server">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    {MOCK_SERVERS.map((srv) => (
                                                        <SelectItem key={srv.id} value={srv.id}>
                                                            {srv.name} ({srv.status})
                                                        </SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="site-name">Site Name</FieldLabel>
                                        <Input
                                            id="site-name"
                                            placeholder={repoFullName.split('/')[1] ?? 'acme-store'}
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="site-desc">Description</FieldLabel>
                                        <Input
                                            id="site-desc"
                                            placeholder="Optional short note"
                                            value={description}
                                            onChange={(e) => setDescription(e.target.value)}
                                        />
                                    </Field>
                                </div>

                                <div className="flex flex-col gap-3 rounded-md border p-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-medium">
                                            Isolated Per-Site Backing Services (auto-wired into .env)
                                        </span>
                                        <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                            Private network
                                        </Badge>
                                    </div>

                                    <Field>
                                        <FieldLabel htmlFor="site-db">Dedicated Database</FieldLabel>
                                        <Select
                                            value={databaseKind}
                                            onValueChange={(v) =>
                                                setDatabaseKind(
                                                    v as 'none' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlite',
                                                )
                                            }
                                        >
                                            <SelectTrigger id="site-db">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="none">None</SelectItem>
                                                    <SelectItem value="postgresql">PostgreSQL 17 (isolated)</SelectItem>
                                                    <SelectItem value="mysql">MySQL 8.4 (isolated)</SelectItem>
                                                    <SelectItem value="mariadb">MariaDB 11.4 (isolated)</SelectItem>
                                                    <SelectItem value="sqlite">SQLite (persistent volume)</SelectItem>
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </Field>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <Field orientation="horizontal">
                                            <Switch
                                                id="site-redis"
                                                checked={enableRedis}
                                                onCheckedChange={setEnableRedis}
                                            />
                                            <FieldLabel htmlFor="site-redis">Dedicated Redis 7</FieldLabel>
                                        </Field>
                                        <Field orientation="horizontal">
                                            <Switch
                                                id="site-rabbitmq"
                                                checked={enableRabbitmq}
                                                onCheckedChange={setEnableRabbitmq}
                                            />
                                            <FieldLabel htmlFor="site-rabbitmq">Dedicated RabbitMQ 4</FieldLabel>
                                        </Field>
                                    </div>
                                </div>

                                <Field orientation="horizontal">
                                    <Switch id="site-autodeploy" checked={autoDeploy} onCheckedChange={setAutoDeploy} />
                                    <FieldLabel htmlFor="site-autodeploy">
                                        Auto-deploy on GitHub push webhook
                                    </FieldLabel>
                                </Field>
                            </FieldGroup>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setCreateOpen(false)}>
                                    Cancel
                                </Button>
                                <Button onClick={handleCreateSite}>Create Site</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                }
            />

            {/* Macro Master-Detail Split Workbench */}
            <div className="bg-card grid min-h-[600px] overflow-hidden rounded-lg border lg:grid-cols-[340px_1fr]">
                {/* Left Site Selector Rail */}
                <aside className="bg-sidebar/50 flex flex-col border-b lg:border-r lg:border-b-0">
                    <div className="flex flex-col gap-2.5 border-b p-3">
                        <div className="relative">
                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                            <Input
                                placeholder="Filter sites, repo, framework..."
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
                                    <SelectItem value="all">All servers ({sites.length})</SelectItem>
                                    {MOCK_SERVERS.map((srv) => (
                                        <SelectItem key={srv.id} value={srv.id} className="font-mono text-xs">
                                            {srv.name}
                                        </SelectItem>
                                    ))}
                                </SelectGroup>
                            </SelectContent>
                        </Select>

                        <ToggleGroup
                            type="single"
                            value={frameworkFilter}
                            onValueChange={(v) => {
                                if (v) {
                                    setFrameworkFilter(v);
                                }
                            }}
                            variant="outline"
                            size="sm"
                            className="flex flex-wrap justify-start"
                        >
                            <ToggleGroupItem value="all" className="text-[11px]">
                                All
                            </ToggleGroupItem>
                            <ToggleGroupItem value="laravel_php" className="text-[11px]">
                                Laravel
                            </ToggleGroupItem>
                            <ToggleGroupItem value="laravel_rust" className="text-[11px]">
                                Rust
                            </ToggleGroupItem>
                            <ToggleGroupItem value="nextjs" className="text-[11px]">
                                Next.js
                            </ToggleGroupItem>
                            <ToggleGroupItem value="vite" className="text-[11px]">
                                Vite
                            </ToggleGroupItem>
                            <ToggleGroupItem value="static" className="text-[11px]">
                                Static
                            </ToggleGroupItem>
                        </ToggleGroup>
                    </div>

                    <ScrollArea className="flex-1">
                        <div className="flex flex-col gap-1 p-2">
                            {filteredSites.length > 0 ? (
                                filteredSites.map((site) => {
                                    const active = selectedSite?.id === site.id;
                                    const enabledServices = site.services.filter((s) => s.enabled).length;
                                    const enabledWorkers = site.workers.filter((w) => w.enabled).length;
                                    return (
                                        <button
                                            key={site.id}
                                            type="button"
                                            onClick={() => setSelectedSiteId(site.id)}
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
                                                            site.status === 'running'
                                                                ? 'bg-status-success size-1.5 shrink-0 rounded-full'
                                                                : site.status === 'paused'
                                                                  ? 'bg-status-warning size-1.5 shrink-0 rounded-full'
                                                                  : 'bg-muted-foreground size-1.5 shrink-0 rounded-full'
                                                        }
                                                    />
                                                    <span className="truncate">{site.name}</span>
                                                </span>
                                                <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                                                    {FRAMEWORK_META[site.framework].shortLabel}
                                                </Badge>
                                            </div>
                                            <div className="text-muted-foreground flex items-center justify-between gap-2 font-mono text-[11px]">
                                                <span className="truncate">{site.serverName}</span>
                                                <span className="shrink-0">
                                                    {enabledServices} svc · {enabledWorkers} wrk
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            ) : (
                                <div className="text-muted-foreground px-3 py-8 text-center text-xs">
                                    No matching sites.
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                </aside>

                {/* Right Operational Preview Pane */}
                {selectedSite ? (
                    <div className="flex min-w-0 flex-col">
                        <div className="flex flex-col justify-between gap-3 border-b px-5 py-4 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base font-semibold tracking-tight">{selectedSite.name}</h2>
                                    <StatusBadge status={selectedSite.status} />
                                    <Badge variant="outline" className="font-mono text-[11px] font-normal">
                                        {FRAMEWORK_META[selectedSite.framework].label}
                                    </Badge>
                                </div>
                                <p className="text-muted-foreground text-xs">{selectedSite.description}</p>
                                <div className="text-muted-foreground flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                    <Link
                                        href={`/servers/${selectedSite.serverId}`}
                                        className="inline-flex items-center gap-1 hover:underline"
                                    >
                                        <Server className="size-3" />
                                        {selectedSite.serverName}
                                    </Link>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1">
                                        <GitBranch className="size-3" />
                                        {selectedSite.repoFullName}@{selectedSite.branch}
                                    </span>
                                    <span>·</span>
                                    <span>Last deployed {selectedSite.lastDeployAt}</span>
                                </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Button variant="outline" size="sm" onClick={() => handleTogglePause(selectedSite)}>
                                    {selectedSite.isPaused ? (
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
                                    onClick={() => toast.info(`Queued Git deploy for ${selectedSite.name}`)}
                                >
                                    <Rocket data-icon="inline-start" />
                                    Deploy
                                </Button>
                                <Button size="sm" asChild>
                                    <Link href={`/sites/${selectedSite.id}`}>
                                        Open Workspace
                                        <ArrowUpRight data-icon="inline-end" />
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-5 p-5">
                            {/* Isolated Docker Environment Strip */}
                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
                                            Isolated Web Container
                                        </span>
                                        <Shield className="text-status-info size-3.5" />
                                    </div>
                                    <span className="truncate font-mono text-xs font-medium">
                                        {selectedSite.webMetrics.containerName}
                                    </span>
                                    <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                                        {selectedSite.webMetrics.cpuPercent.toFixed(1)}% CPU ·{' '}
                                        {selectedSite.webMetrics.memMb} MiB
                                    </span>
                                </div>

                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
                                            Per-Site Services
                                        </span>
                                        <Database className="text-muted-foreground size-3.5" />
                                    </div>
                                    {selectedSite.services.filter((s) => s.enabled).length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                            {selectedSite.services
                                                .filter((s) => s.enabled)
                                                .map((svc) => (
                                                    <Badge
                                                        key={svc.id}
                                                        variant="secondary"
                                                        className="font-mono text-[10px] font-normal"
                                                    >
                                                        {serviceBadgeLabel(svc.kind)}
                                                    </Badge>
                                                ))}
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">Stateless (none enabled)</span>
                                    )}
                                    <span className="text-muted-foreground font-mono text-[10px]">
                                        Net: labstead-site-{selectedSite.slug}
                                    </span>
                                </div>

                                <div className="bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
                                            Managed Workers
                                        </span>
                                        <Cog className="text-muted-foreground size-3.5" />
                                    </div>
                                    {selectedSite.workers.filter((w) => w.enabled).length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                            {selectedSite.workers
                                                .filter((w) => w.enabled)
                                                .map((w) => (
                                                    <Badge
                                                        key={w.id}
                                                        variant="outline"
                                                        className="font-mono text-[10px] font-normal"
                                                    >
                                                        {w.name}
                                                        {w.replicas > 1 ? ` ×${w.replicas}` : ''}
                                                    </Badge>
                                                ))}
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">No active workers</span>
                                    )}
                                    <span className="text-muted-foreground font-mono text-[10px]">
                                        {selectedSite.deployHooks.length} deploy hook
                                        {selectedSite.deployHooks.length === 1 ? '' : 's'}
                                    </span>
                                </div>
                            </div>

                            {/* Domains & Runtime Config */}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-2 rounded-md border p-3">
                                    <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                        Domains &amp; Ingress ({selectedSite.domains.length})
                                    </span>
                                    {selectedSite.domains.length > 0 ? (
                                        <div className="flex flex-col gap-1.5">
                                            {selectedSite.domains.map((dom) => (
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
                                                        {dom.targetService ?? 'web'}:{dom.targetPort}
                                                    </Badge>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-xs">No domains attached yet</span>
                                    )}
                                </div>

                                <div className="flex flex-col gap-2 rounded-md border p-3">
                                    <span className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
                                        Runtime &amp; Isolation
                                    </span>
                                    <div className="text-muted-foreground flex flex-col gap-1 font-mono text-[11px]">
                                        <span>Image: {selectedSite.webMetrics.image}</span>
                                        <span>
                                            Port: :{selectedSite.internalPort}
                                            {selectedSite.healthcheckPath
                                                ? ` · Health ${selectedSite.healthcheckPath}`
                                                : ''}
                                        </span>
                                        <span>
                                            Auto-deploy: {selectedSite.autoDeploy ? 'Enabled (GitHub push)' : 'Manual'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {previewLogs.length > 0 ? (
                                <LogConsole
                                    title={`Live Logs · ${selectedSite.name} (Isolated Stack)`}
                                    badge={selectedSite.isPaused ? 'Paused' : 'Reverb'}
                                    lines={previewLogs}
                                    heightClass="h-44"
                                />
                            ) : null}
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-center p-8">
                        <EmptyState
                            icon={<Globe className="size-4" />}
                            title="No matching sites"
                            description="Clear your filters or deploy a new Git repository site."
                            action={
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setSearch('');
                                        setFrameworkFilter('all');
                                        setServerFilter('all');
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
