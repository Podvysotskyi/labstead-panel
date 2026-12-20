import { Head } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Copy,
    Globe,
    HardDrive,
    KeyRound,
    Package,
    Plus,
    RefreshCw,
    Search,
    Settings2,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import { MOCK_CLOUDFLARE_ACCOUNTS } from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';

interface ZotTag {
    id: string;
    repository: string;
    tag: string;
    digest: string;
    platforms: string[];
    sizeMb: number;
    pushedAt: string;
    cachedMirror?: boolean;
}

interface RegistryToken {
    id: string;
    name: string;
    username: string;
    scope: 'pull' | 'pull_push';
    pathPrefix: string;
    lastUsed: string;
    system?: boolean;
}

interface ExternalRegistry {
    id: string;
    name: string;
    kind: 'ghcr' | 'docker_hub' | 'gitlab' | 'custom';
    url: string;
    username: string;
    lastVerified: string;
}

const INITIAL_TAGS: ZotTag[] = [
    {
        id: 't-1',
        repository: 'apps/homelab-api',
        tag: '01jh92k',
        digest: 'sha256:c410ab77e891',
        platforms: ['amd64', 'arm64'],
        sizeMb: 42,
        pushedAt: '3h ago',
    },
    {
        id: 't-2',
        repository: 'apps/homelab-api',
        tag: '01jh81a',
        digest: 'sha256:0091deadbeef',
        platforms: ['amd64'],
        sizeMb: 41,
        pushedAt: '5d ago',
    },
    {
        id: 't-3',
        repository: 'apps/edge-webhook-worker',
        tag: 'v1.4.2',
        digest: 'sha256:7f3a11cc9021',
        platforms: ['arm64'],
        sizeMb: 28,
        pushedAt: '2d ago',
    },
    {
        id: 't-4',
        repository: 'homelab/ffmpeg-vaapi',
        tag: '7.1-intel',
        digest: 'sha256:b819ee0244a1',
        platforms: ['amd64'],
        sizeMb: 318,
        pushedAt: '1w ago',
    },
    {
        id: 't-5',
        repository: 'dockerhub/library/postgres',
        tag: '17-alpine',
        digest: 'sha256:77b21099fa01',
        platforms: ['amd64', 'arm64'],
        sizeMb: 94,
        pushedAt: '4d ago',
        cachedMirror: true,
    },
];

const INITIAL_TOKENS: RegistryToken[] = [
    {
        id: 'tok-sys',
        name: 'Labstead Agents (Internal)',
        username: 'labstead-agent',
        scope: 'pull_push',
        pathPrefix: '*',
        lastUsed: '14m ago',
        system: true,
    },
    {
        id: 'tok-ci',
        name: 'GitHub Actions CI',
        username: 'ci-builder',
        scope: 'pull_push',
        pathPrefix: 'apps/*',
        lastUsed: '3h ago',
    },
    {
        id: 'tok-mac',
        name: 'Serg MacBook',
        username: 'serg',
        scope: 'pull_push',
        pathPrefix: '*',
        lastUsed: '2d ago',
    },
];

const INITIAL_EXTERNAL: ExternalRegistry[] = [
    {
        id: 'ext-ghcr',
        name: 'GitHub Container Registry',
        kind: 'ghcr',
        url: 'ghcr.io',
        username: 'serg',
        lastVerified: 'Verified 2h ago',
    },
    {
        id: 'ext-dh',
        name: 'Docker Hub',
        kind: 'docker_hub',
        url: 'docker.io',
        username: 'serghomelab',
        lastVerified: 'Verified 1d ago',
    },
];

export default function RegistriesIndex() {
    const enabledZones = MOCK_CLOUDFLARE_ACCOUNTS.flatMap((acc) => acc.zones.filter((z) => z.enabled));

    // Master-detail selection ('builtin-zot' or an ExternalRegistry id)
    const [selectedId, setSelectedId] = useState<string>('builtin-zot');

    // Built-in Project Zot config (edited via focused slide-over Sheet)
    const [zotEnabled, setZotEnabled] = useState(true);
    const [zotSubdomain, setZotSubdomain] = useState('registry');
    const [zotZoneId, setZotZoneId] = useState(enabledZones[1]?.id ?? enabledZones[0]?.id ?? '');
    const [zotRoutingMode, setZotRoutingMode] = useState<'local_traefik' | 'cloudflare_tunnel'>('local_traefik');
    const [zotStorage, setZotStorage] = useState<'local_volume' | 's3'>('local_volume');
    const [s3Endpoint, setS3Endpoint] = useState('https://<account>.r2.cloudflarestorage.com');
    const [s3Bucket, setS3Bucket] = useState('labstead-oci-registry');
    const [keepLastTags, setKeepLastTags] = useState('10');
    const [gcHours, setGcHours] = useState('24');
    const [mirrorDockerHub, setMirrorDockerHub] = useState(true);
    const [mirrorGhcr, setMirrorGhcr] = useState(false);

    const [zotConfigOpen, setZotConfigOpen] = useState(false);
    const [tokensSheetOpen, setTokensSheetOpen] = useState(false);

    // Zot image catalog state
    const [tags, setTags] = useState<ZotTag[]>(INITIAL_TAGS);
    const [repoSearch, setRepoSearch] = useState('');
    const [repoFilter, setRepoFilter] = useState<'all' | 'builds' | 'mirrors'>('all');
    const [pendingDeleteTag, setPendingDeleteTag] = useState<ZotTag | null>(null);

    // Zot tokens state
    const [tokens, setTokens] = useState<RegistryToken[]>(INITIAL_TOKENS);
    const [tokenName, setTokenName] = useState('');
    const [tokenUser, setTokenUser] = useState('');
    const [tokenScope, setTokenScope] = useState<'pull' | 'pull_push'>('pull_push');
    const [tokenPrefix, setTokenPrefix] = useState('apps/*');
    const [mintedSecret, setMintedSecret] = useState<string | null>(null);

    // External registries state
    const [externals, setExternals] = useState<ExternalRegistry[]>(INITIAL_EXTERNAL);
    const [addExtOpen, setAddExtOpen] = useState(false);
    const [extKind, setExtKind] = useState<'ghcr' | 'docker_hub' | 'gitlab' | 'custom'>('ghcr');
    const [extName, setExtName] = useState('');
    const [extUrl, setExtUrl] = useState('ghcr.io');
    const [extUser, setExtUser] = useState('');
    const [extSecret, setExtSecret] = useState('');
    const [rotateSecretDraft, setRotateSecretDraft] = useState('');

    const activeZone = enabledZones.find((z) => z.id === zotZoneId) ?? enabledZones[0];
    const zotFqdn = activeZone
        ? zotSubdomain.trim()
            ? `${zotSubdomain.trim().toLowerCase()}.${activeZone.name}`
            : activeZone.name
        : 'registry.homelab.local';

    const selectedExternal = externals.find((e) => e.id === selectedId) ?? null;

    const filteredTags = tags.filter((item) => {
        if (repoFilter === 'builds' && item.cachedMirror) {
            return false;
        }
        if (repoFilter === 'mirrors' && !item.cachedMirror) {
            return false;
        }
        const q = repoSearch.trim().toLowerCase();
        if (!q) {
            return true;
        }
        return (
            item.repository.toLowerCase().includes(q) ||
            item.tag.toLowerCase().includes(q) ||
            item.digest.toLowerCase().includes(q)
        );
    });

    const totalSizeMb = tags.reduce((sum, item) => sum + item.sizeMb, 0);
    const repoCount = new Set(tags.map((item) => item.repository)).size;

    const copyText = (value: string, label: string) => {
        void navigator.clipboard?.writeText(value);
        toast.success(`Copied ${label}`);
    };

    const handleDeleteTag = (tag: ZotTag) => {
        setTags((prev) => prev.filter((item) => item.id !== tag.id));
        setPendingDeleteTag(null);
        toast.success(`Deleted ${tag.repository}:${tag.tag} — Zot online GC will reclaim orphaned blobs`);
    };

    const handleCreateToken = () => {
        const username =
            tokenUser
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_-]+/g, '-') || 'ci-token';
        const secret = `zot_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
        setTokens((prev) => [
            {
                id: `tok-${Date.now()}`,
                name: tokenName.trim() || username,
                username,
                scope: tokenScope,
                pathPrefix: tokenPrefix.trim() || '*',
                lastUsed: 'Never',
            },
            ...prev,
        ]);
        setMintedSecret(secret);
        setTokenName('');
        setTokenUser('');
        toast.success(`Minted Zot token "${username}" and synced /app/storage/registry/htpasswd`);
    };

    const handleAddExternal = () => {
        const url = extUrl.trim() || 'ghcr.io';
        const id = `ext-${Date.now()}`;
        setExternals((prev) => [
            ...prev,
            {
                id,
                name: extName.trim() || url,
                kind: extKind,
                url,
                username: extUser.trim() || 'robot',
                lastVerified: 'Verified just now',
            },
        ]);
        setSelectedId(id);
        setExtName('');
        setExtUser('');
        setExtSecret('');
        setAddExtOpen(false);
        toast.success(`Encrypted & saved credentials for ${url}`);
    };

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Registries' }]}>
            <Head title="Container Registries · Labstead" />

            <PageHeader
                title="Container Registries"
                description="Browse images in Labstead's co-located Project Zot registry and manage encrypted external registry credentials."
                actions={
                    <Dialog open={addExtOpen} onOpenChange={setAddExtOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm">
                                <Plus data-icon="inline-start" />
                                Add External Registry
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Connect External Registry</DialogTitle>
                                <DialogDescription>
                                    Credentials are encrypted at rest via laravel::crypt and passed ephemerally to
                                    labstead-agent per pull/deploy.
                                </DialogDescription>
                            </DialogHeader>
                            <FieldGroup>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="ext-kind">Provider</FieldLabel>
                                        <Select
                                            value={extKind}
                                            onValueChange={(v) => {
                                                const next = v as 'ghcr' | 'docker_hub' | 'gitlab' | 'custom';
                                                setExtKind(next);
                                                if (next === 'ghcr') {
                                                    setExtUrl('ghcr.io');
                                                } else if (next === 'docker_hub') {
                                                    setExtUrl('docker.io');
                                                } else if (next === 'gitlab') {
                                                    setExtUrl('registry.gitlab.com');
                                                } else {
                                                    setExtUrl('');
                                                }
                                            }}
                                        >
                                            <SelectTrigger id="ext-kind">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectGroup>
                                                    <SelectItem value="ghcr">GitHub Container Registry</SelectItem>
                                                    <SelectItem value="docker_hub">Docker Hub</SelectItem>
                                                    <SelectItem value="gitlab">GitLab Registry</SelectItem>
                                                    <SelectItem value="custom">Custom OCI Registry</SelectItem>
                                                </SelectGroup>
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="ext-name">Label</FieldLabel>
                                        <Input
                                            id="ext-name"
                                            placeholder="GHCR Personal"
                                            value={extName}
                                            onChange={(e) => setExtName(e.target.value)}
                                        />
                                    </Field>
                                </div>
                                <Field>
                                    <FieldLabel htmlFor="ext-url">Registry Host</FieldLabel>
                                    <Input
                                        id="ext-url"
                                        placeholder="ghcr.io"
                                        value={extUrl}
                                        onChange={(e) => setExtUrl(e.target.value)}
                                        className="font-mono text-xs"
                                    />
                                </Field>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="ext-user">Username</FieldLabel>
                                        <Input
                                            id="ext-user"
                                            placeholder="serg"
                                            value={extUser}
                                            onChange={(e) => setExtUser(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="ext-secret">Access Token / Password</FieldLabel>
                                        <Input
                                            id="ext-secret"
                                            type="password"
                                            placeholder="ghp_... or dckr_pat_..."
                                            value={extSecret}
                                            onChange={(e) => setExtSecret(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                </div>
                            </FieldGroup>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setAddExtOpen(false)}>
                                    Cancel
                                </Button>
                                <Button onClick={handleAddExternal}>Save Credentials</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                }
            />

            <div className="bg-card grid min-h-[560px] overflow-hidden rounded-lg border lg:grid-cols-[260px_1fr]">
                {/* Left Macro Master Rail */}
                <aside className="bg-sidebar/50 flex flex-col gap-4 border-b p-3 lg:border-r lg:border-b-0">
                    <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground px-2 py-1 text-[10px] font-medium tracking-wider uppercase">
                            Built-In Registry
                        </span>
                        <button
                            type="button"
                            onClick={() => setSelectedId('builtin-zot')}
                            className={cn(
                                'flex w-full items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
                                selectedId === 'builtin-zot'
                                    ? 'bg-accent border-foreground/15 text-foreground'
                                    : 'border-transparent hover:bg-accent/50',
                            )}
                        >
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="flex items-center gap-1.5 text-xs font-medium">
                                    <span
                                        className={
                                            zotEnabled
                                                ? 'bg-status-success size-1.5 shrink-0 rounded-full'
                                                : 'bg-muted-foreground size-1.5 shrink-0 rounded-full'
                                        }
                                    />
                                    <span className="truncate">Project Zot</span>
                                </span>
                                <span className="text-muted-foreground truncate font-mono text-[11px]">{zotFqdn}</span>
                            </div>
                            <Badge variant="secondary" className="shrink-0 font-mono text-[10px] font-normal">
                                {tags.length}
                            </Badge>
                        </button>
                    </div>

                    <Separator />

                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex items-center justify-between px-2 py-1">
                            <span className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
                                External ({externals.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => setAddExtOpen(true)}
                                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px]"
                            >
                                <Plus className="size-3" />
                                Add
                            </button>
                        </div>

                        {externals.length > 0 ? (
                            externals.map((ext) => {
                                const active = selectedId === ext.id;
                                return (
                                    <button
                                        key={ext.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedId(ext.id);
                                            setRotateSecretDraft('');
                                        }}
                                        className={cn(
                                            'flex w-full items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
                                            active
                                                ? 'bg-accent border-foreground/15 text-foreground'
                                                : 'border-transparent hover:bg-accent/50',
                                        )}
                                    >
                                        <div className="flex min-w-0 flex-col gap-0.5">
                                            <span className="flex items-center gap-1.5 text-xs font-medium">
                                                <Globe className="text-muted-foreground size-3 shrink-0" />
                                                <span className="truncate">{ext.name}</span>
                                            </span>
                                            <span className="text-muted-foreground truncate font-mono text-[11px]">
                                                {ext.url} · @{ext.username}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })
                        ) : (
                            <p className="text-muted-foreground px-2 py-3 text-xs">No external registries yet.</p>
                        )}
                    </div>
                </aside>

                {/* Right Detail Workspace Pane */}
                {selectedId === 'builtin-zot' ? (
                    <div className="flex min-w-0 flex-col">
                        <div className="flex flex-col justify-between gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="font-mono text-sm font-semibold">{zotFqdn}</h2>
                                    <StatusBadge
                                        status={zotEnabled ? 'healthy' : 'inactive'}
                                        label={zotEnabled ? 'Running' : 'Disabled'}
                                    />
                                    <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                        {zotRoutingMode === 'local_traefik' ? 'Traefik DNS-01' : 'CF Tunnel'}
                                    </Badge>
                                </div>
                                <div className="text-muted-foreground flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                    <span>
                                        {repoCount} repos · {tags.length} tags · {totalSizeMb} MiB
                                    </span>
                                    <span>·</span>
                                    <span>
                                        {zotStorage === 'local_volume' ? 'Local Volume' : 'S3 / R2'} · GC {gcHours}h
                                    </span>
                                    <span>·</span>
                                    <span>http://registry:5000</span>
                                </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => copyText(`docker login ${zotFqdn}`, 'docker login command')}
                                >
                                    <Copy data-icon="inline-start" />
                                    Copy Login
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setTokensSheetOpen(true)}>
                                    <KeyRound data-icon="inline-start" />
                                    Tokens ({tokens.length})
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setZotConfigOpen(true)}>
                                    <Settings2 data-icon="inline-start" />
                                    Configure
                                </Button>
                            </div>
                        </div>

                        <div className="flex flex-col justify-between gap-2.5 border-b px-5 py-2.5 sm:flex-row sm:items-center">
                            <div className="relative max-w-xs flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                                <Input
                                    placeholder="Filter repositories, tags, digests..."
                                    value={repoSearch}
                                    onChange={(e) => setRepoSearch(e.target.value)}
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                            <ToggleGroup
                                type="single"
                                value={repoFilter}
                                onValueChange={(v) => {
                                    if (v) {
                                        setRepoFilter(v as 'all' | 'builds' | 'mirrors');
                                    }
                                }}
                                variant="outline"
                                size="sm"
                            >
                                <ToggleGroupItem value="all">All ({tags.length})</ToggleGroupItem>
                                <ToggleGroupItem value="builds">
                                    App Builds ({tags.filter((t) => !t.cachedMirror).length})
                                </ToggleGroupItem>
                                <ToggleGroupItem value="mirrors">
                                    Mirror Cache ({tags.filter((t) => t.cachedMirror).length})
                                </ToggleGroupItem>
                            </ToggleGroup>
                        </div>

                        {filteredTags.length > 0 ? (
                            <div className="flex-1 overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="pl-5">Repository : Tag</TableHead>
                                            <TableHead>Arch</TableHead>
                                            <TableHead>Digest</TableHead>
                                            <TableHead>Size</TableHead>
                                            <TableHead>Pushed</TableHead>
                                            <TableHead className="pr-5 text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredTags.map((item) => {
                                            const fullRef = `${zotFqdn}/${item.repository}:${item.tag}`;
                                            return (
                                                <TableRow key={item.id}>
                                                    <TableCell className="pl-5">
                                                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                                                            <span className="font-medium">{item.repository}</span>
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-[11px] font-normal"
                                                            >
                                                                :{item.tag}
                                                            </Badge>
                                                            {item.cachedMirror ? (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="text-[10px] font-normal"
                                                                >
                                                                    mirror
                                                                </Badge>
                                                            ) : null}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex flex-wrap gap-1">
                                                            {item.platforms.map((p) => (
                                                                <Badge
                                                                    key={p}
                                                                    variant="outline"
                                                                    className="font-mono text-[10px] font-normal"
                                                                >
                                                                    {p}
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-muted-foreground font-mono text-[11px]">
                                                        {item.digest}
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs tabular-nums">
                                                        {item.sizeMb} MiB
                                                    </TableCell>
                                                    <TableCell className="text-muted-foreground text-xs">
                                                        {item.pushedAt}
                                                    </TableCell>
                                                    <TableCell className="pr-5 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="size-7"
                                                                aria-label={`Copy pull command for ${fullRef}`}
                                                                onClick={() =>
                                                                    copyText(`docker pull ${fullRef}`, 'pull command')
                                                                }
                                                            >
                                                                <Copy className="size-3.5" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="size-7"
                                                                aria-label={`Delete ${item.repository}:${item.tag}`}
                                                                onClick={() => setPendingDeleteTag(item)}
                                                            >
                                                                <Trash2 className="size-3.5" />
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        ) : (
                            <div className="p-6">
                                <EmptyState
                                    icon={<Package className="size-4" />}
                                    title="No matching OCI images"
                                    description="Clear your filter or push an image to your private Project Zot registry."
                                    action={
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setRepoSearch('');
                                                setRepoFilter('all');
                                            }}
                                        >
                                            Reset Filters
                                        </Button>
                                    }
                                />
                            </div>
                        )}
                    </div>
                ) : selectedExternal ? (
                    <div className="flex min-w-0 flex-col">
                        <div className="flex flex-col justify-between gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center">
                            <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-semibold">{selectedExternal.name}</h2>
                                    <StatusBadge status="active" label="Configured" />
                                </div>
                                <span className="text-muted-foreground font-mono text-[11px]">
                                    {selectedExternal.url} · @{selectedExternal.username} ·{' '}
                                    {selectedExternal.lastVerified}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        toast.success(`Authenticated cleanly against ${selectedExternal.url}`)
                                    }
                                >
                                    <CheckCircle2 data-icon="inline-start" />
                                    Test Auth
                                </Button>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" aria-label="Remove registry">
                                            <Trash2 />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Remove {selectedExternal.name}?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                Deletes the encrypted credentials for {selectedExternal.url}. Running
                                                containers keep running, but future private image pulls will require
                                                re-adding credentials.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction
                                                onClick={() => {
                                                    setExternals((prev) =>
                                                        prev.filter((e) => e.id !== selectedExternal.id),
                                                    );
                                                    setSelectedId('builtin-zot');
                                                    toast.success(`Removed ${selectedExternal.url}`);
                                                }}
                                            >
                                                Remove Registry
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        </div>

                        <div className="flex max-w-xl flex-col gap-5 p-5">
                            <div className="bg-muted/40 flex items-start gap-2.5 rounded-md border p-3 text-xs">
                                <ShieldCheck className="text-status-success mt-0.5 size-4 shrink-0" />
                                <div className="flex flex-col gap-0.5">
                                    <span className="font-medium">Zero-Sprawl Ephemeral Agent Auth</span>
                                    <span className="text-muted-foreground">
                                        Passed in-memory to Bollard on pulls and materialized into an RAII 0600
                                        DOCKER_CONFIG directory during Compose deploys—never persisted to worker
                                        servers.
                                    </span>
                                </div>
                            </div>

                            <FieldGroup>
                                <Field>
                                    <FieldLabel htmlFor="sel-ext-url">Registry Host</FieldLabel>
                                    <Input
                                        id="sel-ext-url"
                                        value={selectedExternal.url}
                                        readOnly
                                        disabled
                                        className="font-mono text-xs"
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="sel-ext-user">Username</FieldLabel>
                                    <Input
                                        id="sel-ext-user"
                                        value={selectedExternal.username}
                                        onChange={(e) =>
                                            setExternals((prev) =>
                                                prev.map((item) =>
                                                    item.id === selectedExternal.id
                                                        ? { ...item, username: e.target.value }
                                                        : item,
                                                ),
                                            )
                                        }
                                        className="font-mono text-xs"
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="sel-ext-secret">Rotate Access Token / Password</FieldLabel>
                                    <Input
                                        id="sel-ext-secret"
                                        type="password"
                                        value={rotateSecretDraft}
                                        onChange={(e) => setRotateSecretDraft(e.target.value)}
                                        placeholder="•••••••• (stored encrypted — leave blank to keep)"
                                        className="font-mono text-xs"
                                    />
                                </Field>
                            </FieldGroup>

                            <div className="flex justify-end">
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setRotateSecretDraft('');
                                        toast.success(`Updated encrypted credentials for ${selectedExternal.url}`);
                                    }}
                                >
                                    Save Changes
                                </Button>
                            </div>
                        </div>
                    </div>
                ) : null}
            </div>

            {/* Project Zot Configuration Slide-Over Sheet */}
            <Sheet open={zotConfigOpen} onOpenChange={setZotConfigOpen}>
                <SheetContent size="lg">
                    <SheetHeader>
                        <SheetTitle>Configure Project Zot</SheetTitle>
                        <SheetDescription>
                            Co-located &ldquo;registry&rdquo; service inside Host 0 /opt/labstead/docker-compose.yml.
                            Writes /app/storage/registry/config.json and reloads automatically.
                        </SheetDescription>
                    </SheetHeader>

                    <SheetBody>
                        <FieldGroup>
                            <Field orientation="horizontal">
                                <Switch id="zot-enabled" checked={zotEnabled} onCheckedChange={setZotEnabled} />
                                <div className="flex flex-col gap-0.5">
                                    <FieldLabel htmlFor="zot-enabled">Enable Project Zot Registry</FieldLabel>
                                    <FieldDescription>
                                        Powers centralized Dockerfile builds and 1-click tag rollbacks.
                                    </FieldDescription>
                                </div>
                            </Field>

                            <Separator />

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field>
                                    <FieldLabel htmlFor="zot-sub">Subdomain</FieldLabel>
                                    <Input
                                        id="zot-sub"
                                        value={zotSubdomain}
                                        onChange={(e) => setZotSubdomain(e.target.value)}
                                        className="font-mono text-xs"
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="zot-zone">Cloudflare Domain</FieldLabel>
                                    <Select value={zotZoneId} onValueChange={setZotZoneId}>
                                        <SelectTrigger id="zot-zone">
                                            <SelectValue />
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
                                </Field>
                            </div>

                            <Field>
                                <FieldLabel htmlFor="zot-routing">Ingress Routing</FieldLabel>
                                <Select
                                    value={zotRoutingMode}
                                    onValueChange={(v) => setZotRoutingMode(v as 'local_traefik' | 'cloudflare_tunnel')}
                                >
                                    <SelectTrigger id="zot-routing">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectGroup>
                                            <SelectItem value="local_traefik">
                                                Local Traefik · Cloudflare DNS-01 HTTPS (Recommended)
                                            </SelectItem>
                                            <SelectItem value="cloudflare_tunnel">
                                                Cloudflare Tunnel (Public)
                                            </SelectItem>
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                            </Field>

                            {zotRoutingMode === 'cloudflare_tunnel' ? (
                                <Alert>
                                    <AlertTriangle />
                                    <AlertTitle>100 MB Cloudflare Upload Cap</AlertTitle>
                                    <AlertDescription>
                                        Cloudflare caps single HTTP uploads at 100 MB on Free/Pro plans. Use Local
                                        Traefik (DNS-01 HTTPS) over LAN/Tailscale for unlimited layer pushes.
                                    </AlertDescription>
                                </Alert>
                            ) : null}

                            <Separator />

                            <Field>
                                <FieldLabel htmlFor="zot-storage">Storage Backend</FieldLabel>
                                <Select
                                    value={zotStorage}
                                    onValueChange={(v) => setZotStorage(v as 'local_volume' | 's3')}
                                >
                                    <SelectTrigger id="zot-storage">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectGroup>
                                            <SelectItem value="local_volume">
                                                Local Docker Volume (labstead-registry-data)
                                            </SelectItem>
                                            <SelectItem value="s3">S3 / Cloudflare R2 Bucket</SelectItem>
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                            </Field>

                            {zotStorage === 's3' ? (
                                <div className="bg-card grid gap-3 rounded-lg border p-3.5">
                                    <Field>
                                        <FieldLabel htmlFor="zot-s3-endpoint">S3 / R2 Endpoint</FieldLabel>
                                        <Input
                                            id="zot-s3-endpoint"
                                            value={s3Endpoint}
                                            onChange={(e) => setS3Endpoint(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="zot-s3-bucket">Bucket Name</FieldLabel>
                                        <Input
                                            id="zot-s3-bucket"
                                            value={s3Bucket}
                                            onChange={(e) => setS3Bucket(e.target.value)}
                                            className="font-mono text-xs"
                                        />
                                    </Field>
                                </div>
                            ) : null}

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field>
                                    <FieldLabel htmlFor="zot-keep">Keep Last N Tags</FieldLabel>
                                    <Input
                                        id="zot-keep"
                                        type="number"
                                        value={keepLastTags}
                                        onChange={(e) => setKeepLastTags(e.target.value)}
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="zot-gc">Online GC Interval (h)</FieldLabel>
                                    <Input
                                        id="zot-gc"
                                        type="number"
                                        value={gcHours}
                                        onChange={(e) => setGcHours(e.target.value)}
                                    />
                                </Field>
                            </div>

                            <div className="bg-card flex flex-col gap-3 rounded-lg border p-4">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <HardDrive className="size-3.5" />
                                    Pull-Through Mirror Cache
                                </span>
                                <Field orientation="horizontal">
                                    <Switch
                                        id="mirror-dh"
                                        checked={mirrorDockerHub}
                                        onCheckedChange={setMirrorDockerHub}
                                    />
                                    <FieldLabel htmlFor="mirror-dh">Cache Docker Hub (dockerhub/*)</FieldLabel>
                                </Field>
                                <Field orientation="horizontal">
                                    <Switch id="mirror-ghcr" checked={mirrorGhcr} onCheckedChange={setMirrorGhcr} />
                                    <FieldLabel htmlFor="mirror-ghcr">Cache GHCR Public (ghcr/*)</FieldLabel>
                                </Field>
                            </div>
                        </FieldGroup>
                    </SheetBody>

                    <SheetFooter>
                        <Button variant="outline" size="sm" onClick={() => setZotConfigOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => {
                                setZotConfigOpen(false);
                                toast.success(`Wrote /app/storage/registry/config.json and reloaded Zot (${zotFqdn})`);
                            }}
                        >
                            <RefreshCw data-icon="inline-start" />
                            Save &amp; Reload
                        </Button>
                    </SheetFooter>
                </SheetContent>
            </Sheet>

            {/* Project Zot Scoped Access Tokens Slide-Over Sheet */}
            <Sheet
                open={tokensSheetOpen}
                onOpenChange={(open) => {
                    setTokensSheetOpen(open);
                    if (!open) {
                        setMintedSecret(null);
                    }
                }}
            >
                <SheetContent size="xl">
                    <SheetHeader>
                        <SheetTitle>Project Zot Access Tokens</SheetTitle>
                        <SheetDescription>
                            Bcrypt hashes synced directly into /app/storage/registry/htpasswd with path-scoped ACLs.
                        </SheetDescription>
                    </SheetHeader>

                    <SheetBody>
                        {mintedSecret ? (
                            <Alert>
                                <ShieldCheck />
                                <AlertTitle>One-Time Token Secret — Copy Now</AlertTitle>
                                <AlertDescription className="flex flex-col gap-2 pt-1">
                                    <div className="bg-console text-console-foreground flex items-center justify-between gap-2 rounded border px-3 py-1.5 font-mono text-xs">
                                        <span className="truncate">{mintedSecret}</span>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-6"
                                            aria-label="Copy secret"
                                            onClick={() => copyText(mintedSecret, 'token password')}
                                        >
                                            <Copy className="size-3" />
                                        </Button>
                                    </div>
                                </AlertDescription>
                            </Alert>
                        ) : null}

                        <div className="bg-card flex flex-col gap-3 rounded-lg border p-4">
                            <span className="text-xs font-semibold">Mint New Scoped Token</span>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                <Input
                                    placeholder="Label (e.g. GitHub Actions)"
                                    value={tokenName}
                                    onChange={(e) => setTokenName(e.target.value)}
                                    className="h-8 text-xs"
                                />
                                <Input
                                    placeholder="Username (e.g. ci-deploy)"
                                    value={tokenUser}
                                    onChange={(e) => setTokenUser(e.target.value)}
                                    className="h-8 font-mono text-xs"
                                />
                                <Select
                                    value={tokenScope}
                                    onValueChange={(v) => setTokenScope(v as 'pull' | 'pull_push')}
                                >
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectGroup>
                                            <SelectItem value="pull">Pull only</SelectItem>
                                            <SelectItem value="pull_push">Pull &amp; Push</SelectItem>
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="apps/*"
                                        value={tokenPrefix}
                                        onChange={(e) => setTokenPrefix(e.target.value)}
                                        className="h-8 font-mono text-xs"
                                    />
                                    <Button size="sm" onClick={handleCreateToken}>
                                        Mint
                                    </Button>
                                </div>
                            </div>
                        </div>

                        <div className="bg-card overflow-hidden rounded-lg border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="pl-4">Token</TableHead>
                                        <TableHead>Scope</TableHead>
                                        <TableHead>Prefix</TableHead>
                                        <TableHead className="pr-4 text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {tokens.map((tok) => (
                                        <TableRow key={tok.id}>
                                            <TableCell className="pl-4">
                                                <div className="flex flex-col">
                                                    <span className="text-xs font-medium">{tok.name}</span>
                                                    <span className="text-muted-foreground font-mono text-[11px]">
                                                        {tok.username} · {tok.lastUsed}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="text-[10px] font-normal">
                                                    {tok.scope === 'pull_push' ? 'Pull & Push' : 'Pull'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="font-mono text-xs">{tok.pathPrefix}</TableCell>
                                            <TableCell className="pr-4 text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    disabled={tok.system}
                                                    aria-label={`Revoke ${tok.name}`}
                                                    onClick={() => {
                                                        setTokens((prev) => prev.filter((t) => t.id !== tok.id));
                                                        toast.success(`Revoked token "${tok.username}"`);
                                                    }}
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </SheetBody>

                    <SheetFooter>
                        <Button variant="outline" size="sm" onClick={() => setTokensSheetOpen(false)}>
                            Done
                        </Button>
                    </SheetFooter>
                </SheetContent>
            </Sheet>

            {/* Delete Tag Confirmation */}
            <AlertDialog open={Boolean(pendingDeleteTag)} onOpenChange={(o) => !o && setPendingDeleteTag(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete tag{' '}
                            <span className="font-mono">
                                {pendingDeleteTag?.repository}:{pendingDeleteTag?.tag}
                            </span>
                            ?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Removes the tag manifest from Project Zot. Orphaned image layers will be reclaimed
                            automatically during the next online Garbage Collection sweep.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => pendingDeleteTag && handleDeleteTag(pendingDeleteTag)}>
                            Delete Tag
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
