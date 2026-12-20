import { Head, Link, useForm } from '@inertiajs/react';
import {
    ArrowUpRight,
    Cloud,
    Copy,
    Database,
    GitBranch,
    KeyRound,
    Server,
    ShieldCheck,
    SlidersHorizontal,
} from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { CloudflareIntegrationSection } from '@/components/settings/CloudflareIntegrationSection';
import { GitHubIntegrationSection } from '@/components/settings/GitHubIntegrationSection';
import { SshKeysSection } from '@/components/settings/SshKeysSection';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/workspace/PageHeader';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';
import type { GeneralSettings, OAuthProviderKind, OAuthProviderSummary, SshKeySummary } from '@/types/labstead';

type SettingsSection = 'general' | 'oauth' | 'github' | 'cloudflare' | 'ssh-keys' | 'system' | 'backup';

interface SettingsIndexProps {
    initialSection?: SettingsSection;
    general: GeneralSettings;
    oauth_providers: OAuthProviderSummary[];
    ssh_keys: SshKeySummary[];
}

function GoogleIcon({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className ?? 'size-4'}>
            <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.47-1.69 4.31-5.27 4.31-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.27s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.37Z"
            />
        </svg>
    );
}

function GitHubIcon({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className ?? 'size-4'}>
            <path
                fill="currentColor"
                d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"
            />
        </svg>
    );
}

const SETTINGS_GROUPS: Array<{
    label: string;
    items: Array<{ id: SettingsSection; label: string; hint: string; icon: ReactNode }>;
}> = [
    {
        label: 'Control Plane',
        items: [
            {
                id: 'general',
                label: 'General',
                hint: 'Instance URL & agent endpoint',
                icon: <SlidersHorizontal className="size-3.5" />,
            },
            {
                id: 'oauth',
                label: 'OAuth Providers',
                hint: 'Google & GitHub SSO apps',
                icon: <ShieldCheck className="size-3.5" />,
            },
        ],
    },
    {
        label: 'Integrations',
        items: [
            {
                id: 'github',
                label: 'GitHub App',
                hint: 'Repos & push webhooks',
                icon: <GitBranch className="size-3.5" />,
            },
            {
                id: 'cloudflare',
                label: 'Cloudflare',
                hint: 'Domains, DNS-01 & tunnels',
                icon: <Cloud className="size-3.5" />,
            },
        ],
    },
    {
        label: 'Security & Ops',
        items: [
            {
                id: 'ssh-keys',
                label: 'SSH Keys',
                hint: 'Encrypted Ansible keys',
                icon: <KeyRound className="size-3.5" />,
            },
            {
                id: 'system',
                label: 'System & Updates',
                hint: 'Host 0 stack & self-update',
                icon: <Server className="size-3.5" />,
            },
            {
                id: 'backup',
                label: 'Backup & Recovery',
                hint: 'SQLite & APP_KEY',
                icon: <Database className="size-3.5" />,
            },
        ],
    },
];

function OAuthProviderCard({ provider }: { provider: OAuthProviderSummary }) {
    const form = useForm({
        enabled: provider.enabled,
        client_id: provider.client_id,
        client_secret: '',
        clear_client_secret: false,
    });

    useEffect(() => {
        form.setData({
            enabled: provider.enabled,
            client_id: provider.client_id,
            client_secret: '',
            clear_client_secret: false,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [provider.enabled, provider.client_id, provider.has_client_secret]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.patch(`/settings/oauth/${provider.provider}`, {
            preserveScroll: true,
            onSuccess: () => form.setData('client_secret', ''),
        });
    };

    const copyCallback = () => {
        void navigator.clipboard?.writeText(provider.callback_url);
        toast.success(`Copied ${provider.display_name} callback URL`);
    };

    return (
        <form onSubmit={handleSubmit} className="bg-card flex flex-col gap-5 rounded-lg border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                <div className="flex items-center gap-3">
                    <div className="bg-muted flex size-9 items-center justify-center rounded-md border">
                        {provider.provider === 'google' ? <GoogleIcon /> : <GitHubIcon />}
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold">{provider.display_name} OAuth</h3>
                            {provider.is_ready ? (
                                <StatusBadge status="healthy" label="Ready" />
                            ) : (
                                <Badge variant="secondary" className="text-[10px]">
                                    Disabled
                                </Badge>
                            )}
                        </div>
                        <span className="text-muted-foreground text-xs">
                            Credentials are stored encrypted in SQLite via{' '}
                            <code className="font-mono">laravel::crypt</code>.
                        </span>
                    </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium">
                    <span>Enable on Login</span>
                    <Switch
                        checked={form.data.enabled}
                        onCheckedChange={(checked) => form.setData('enabled', checked)}
                    />
                </label>
            </div>

            <FieldGroup>
                <Field>
                    <FieldLabel>Authorized Callback URL</FieldLabel>
                    <div className="flex items-center gap-2">
                        <Input readOnly value={provider.callback_url} className="bg-muted/40 font-mono text-xs" />
                        <Button type="button" variant="outline" size="sm" onClick={copyCallback}>
                            <Copy data-icon="inline-start" />
                            Copy
                        </Button>
                    </div>
                    <FieldDescription>
                        Register this exact redirect URI in your {provider.display_name} OAuth app settings.
                    </FieldDescription>
                </Field>

                <Field>
                    <FieldLabel htmlFor={`oauth-cid-${provider.provider}`}>Client ID</FieldLabel>
                    <Input
                        id={`oauth-cid-${provider.provider}`}
                        value={form.data.client_id}
                        onChange={(e) => form.setData('client_id', e.target.value)}
                        placeholder={
                            provider.provider === 'google'
                                ? '1234567890-xxxx.apps.googleusercontent.com'
                                : 'Ov23liXXXXXXXX'
                        }
                        className="font-mono text-xs"
                    />
                </Field>

                <Field>
                    <div className="flex items-center justify-between">
                        <FieldLabel htmlFor={`oauth-secret-${provider.provider}`}>Client Secret</FieldLabel>
                        {provider.has_client_secret ? (
                            <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                Secret stored (encrypted)
                            </Badge>
                        ) : null}
                    </div>
                    <Input
                        id={`oauth-secret-${provider.provider}`}
                        type="password"
                        value={form.data.client_secret}
                        onChange={(e) => form.setData('client_secret', e.target.value)}
                        placeholder={
                            provider.has_client_secret
                                ? 'Leave blank to keep existing encrypted secret'
                                : 'Paste OAuth client secret'
                        }
                        className="font-mono text-xs"
                    />
                </Field>
            </FieldGroup>

            <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="submit" size="sm" disabled={form.processing}>
                    {form.processing ? 'Saving…' : `Save ${provider.display_name} Settings`}
                </Button>
                <Button variant="ghost" size="sm" asChild>
                    <Link href="/account">
                        Link Account
                        <ArrowUpRight data-icon="inline-end" />
                    </Link>
                </Button>
            </div>
        </form>
    );
}

export default function SettingsIndex({
    initialSection = 'general',
    general,
    oauth_providers,
    ssh_keys,
}: SettingsIndexProps) {
    const [section, setSection] = useState<SettingsSection>(initialSection);
    const [activeOAuthTab, setActiveOAuthTab] = useState<OAuthProviderKind>('google');

    useEffect(() => {
        setSection(initialSection);
    }, [initialSection]);

    const generalForm = useForm({
        instance_name: general.instance_name,
        public_url: general.public_url,
    });

    const handleSaveGeneral = (e: FormEvent) => {
        e.preventDefault();
        generalForm.patch('/settings', { preserveScroll: true });
    };

    const normalizedUrl = generalForm.data.public_url.trim().replace(/\/+$/, '') || 'http://localhost:8000';
    const agentWsEndpoint = normalizedUrl.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/ws/agent';
    const selectedOAuth = oauth_providers.find((p) => p.provider === activeOAuthTab) ?? oauth_providers[0];

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Service Settings' }]}>
            <Head title="Service Settings · Labstead" />

            <PageHeader
                title="Service Settings"
                description="Instance-wide control plane configuration, OAuth providers, SSH keys, and integrations."
                actions={
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/account">
                            Account Settings
                            <ArrowUpRight data-icon="inline-end" />
                        </Link>
                    </Button>
                }
            />

            <div className="grid items-start gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
                <nav
                    aria-label="Service settings sections"
                    className="flex flex-row gap-4 overflow-x-auto pb-1 lg:flex-col lg:gap-5 lg:pb-0"
                >
                    {SETTINGS_GROUPS.map((group) => (
                        <div key={group.label} className="flex shrink-0 flex-row gap-1 lg:flex-col">
                            <span className="text-muted-foreground hidden px-3 pb-1 text-[10px] font-semibold tracking-wider uppercase lg:block">
                                {group.label}
                            </span>
                            {group.items.map((item) => {
                                const active = section === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setSection(item.id)}
                                        className={cn(
                                            'flex shrink-0 items-center gap-2.5 rounded-md border px-3 py-2 text-left transition-colors',
                                            active
                                                ? 'bg-accent border-foreground/15 text-foreground'
                                                : 'text-muted-foreground border-transparent hover:bg-accent/50 hover:text-foreground',
                                        )}
                                    >
                                        <span className={active ? 'text-foreground' : 'text-muted-foreground'}>
                                            {item.icon}
                                        </span>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-medium">{item.label}</span>
                                            <span className="text-muted-foreground hidden text-[11px] lg:inline">
                                                {item.hint}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                <div className="flex max-w-3xl flex-col gap-8">
                    {section === 'general' ? (
                        <form onSubmit={handleSaveGeneral} className="flex flex-col gap-5">
                            <div className="flex flex-col gap-0.5 border-b pb-4">
                                <h2 className="text-sm font-semibold">General Instance Settings</h2>
                                <p className="text-muted-foreground text-xs">
                                    Saved directly in SQLite (<code className="font-mono">app_settings</code>) without
                                    editing <code className="font-mono">.env</code>.
                                </p>
                            </div>

                            <FieldGroup>
                                <Field>
                                    <FieldLabel htmlFor="settings-instance-name">Instance Name</FieldLabel>
                                    <Input
                                        id="settings-instance-name"
                                        value={generalForm.data.instance_name}
                                        onChange={(e) => generalForm.setData('instance_name', e.target.value)}
                                        required
                                    />
                                    {generalForm.errors.instance_name ? (
                                        <FieldError>{generalForm.errors.instance_name}</FieldError>
                                    ) : null}
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="settings-public-url">
                                        Control Plane Public / LAN URL
                                    </FieldLabel>
                                    <Input
                                        id="settings-public-url"
                                        value={generalForm.data.public_url}
                                        onChange={(e) => generalForm.setData('public_url', e.target.value)}
                                        className="font-mono text-xs"
                                        required
                                    />
                                    {generalForm.errors.public_url ? (
                                        <FieldError>{generalForm.errors.public_url}</FieldError>
                                    ) : null}
                                    <FieldDescription>
                                        Agent WebSocket endpoint: <code className="font-mono">{agentWsEndpoint}</code>
                                    </FieldDescription>
                                </Field>
                            </FieldGroup>

                            <div>
                                <Button type="submit" size="sm" disabled={generalForm.processing}>
                                    {generalForm.processing ? 'Saving…' : 'Save General Settings'}
                                </Button>
                            </div>
                        </form>
                    ) : null}

                    {section === 'oauth' ? (
                        <div className="flex flex-col gap-5">
                            <div className="flex flex-col gap-0.5 border-b pb-4">
                                <h2 className="text-sm font-semibold">OAuth Providers (Social Login)</h2>
                                <p className="text-muted-foreground text-xs">
                                    Configure Google and GitHub OAuth credentials for single-admin sign-in. Unlinked
                                    accounts are always rejected.
                                </p>
                            </div>

                            <div className="flex gap-2">
                                {(['google', 'github'] as OAuthProviderKind[]).map((key) => {
                                    const active = activeOAuthTab === key;
                                    return (
                                        <Button
                                            key={key}
                                            type="button"
                                            size="sm"
                                            variant={active ? 'default' : 'outline'}
                                            onClick={() => setActiveOAuthTab(key)}
                                        >
                                            {key === 'google' ? (
                                                <GoogleIcon className="size-3.5" />
                                            ) : (
                                                <GitHubIcon className="size-3.5" />
                                            )}
                                            {key === 'google' ? 'Google' : 'GitHub'}
                                        </Button>
                                    );
                                })}
                            </div>

                            {selectedOAuth ? (
                                <OAuthProviderCard key={selectedOAuth.provider} provider={selectedOAuth} />
                            ) : null}
                        </div>
                    ) : null}

                    {section === 'github' ? <GitHubIntegrationSection /> : null}
                    {section === 'cloudflare' ? <CloudflareIntegrationSection /> : null}
                    {section === 'ssh-keys' ? <SshKeysSection sshKeys={ssh_keys} /> : null}

                    {section === 'system' ? (
                        <Alert>
                            <Server className="size-4" />
                            <AlertTitle className="text-xs font-semibold">Control Plane Stack (Host 0)</AlertTitle>
                            <AlertDescription className="text-xs">
                                Atomic self-updates via Host 0&apos;s native{' '}
                                <code className="font-mono">labstead-agent</code> and Docker Compose management arrive
                                in Phase 3 &amp; Phase 7.
                            </AlertDescription>
                        </Alert>
                    ) : null}

                    {section === 'backup' ? (
                        <Alert>
                            <Database className="size-4" />
                            <AlertTitle className="text-xs font-semibold">SQLite + APP_KEY Backup</AlertTitle>
                            <AlertDescription className="text-xs">
                                Always back up <code className="font-mono">database.sqlite</code> alongside{' '}
                                <code className="font-mono">APP_KEY</code> using{' '}
                                <code className="font-mono">sqlite3 ... &quot;.backup ...&quot;</code> so encrypted
                                secrets remain recoverable.
                            </AlertDescription>
                        </Alert>
                    ) : null}
                </div>
            </div>
        </AppLayout>
    );
}
