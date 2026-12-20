import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowUpRight, CheckCircle2, Link2, Lock, Moon, Palette, ShieldCheck, Sun, Unlink, User } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/workspace/PageHeader';
import { useTheme } from '@/hooks/use-theme';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';
import type { OAuthProviderKind, OAuthProviderSummary, UserSocialAccountSummary, UserSummary } from '@/types/labstead';

type AccountSection = 'profile' | 'connections' | 'appearance';

interface AccountIndexProps {
    initialSection?: AccountSection;
    user: UserSummary;
    social_accounts: UserSocialAccountSummary[];
    oauth_providers: OAuthProviderSummary[];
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

const ACCOUNT_NAV: Array<{ id: AccountSection; label: string; hint: string; icon: ReactNode }> = [
    {
        id: 'profile',
        label: 'Profile & Password',
        hint: 'Name, email & break-glass login',
        icon: <User className="size-3.5" />,
    },
    {
        id: 'connections',
        label: 'Connected Accounts',
        hint: 'Linked Google & GitHub sign-in',
        icon: <ShieldCheck className="size-3.5" />,
    },
    {
        id: 'appearance',
        label: 'Appearance',
        hint: 'Theme preference on this device',
        icon: <Palette className="size-3.5" />,
    },
];

export default function AccountIndex({
    initialSection = 'profile',
    user,
    social_accounts,
    oauth_providers,
}: AccountIndexProps) {
    const { theme, setTheme } = useTheme();
    const [section, setSection] = useState<AccountSection>(initialSection);

    useEffect(() => {
        setSection(initialSection);
    }, [initialSection]);

    const profileForm = useForm({
        name: user.name,
        email: user.email,
    });

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handleSaveProfile = (e: FormEvent) => {
        e.preventDefault();
        profileForm.patch('/account', { preserveScroll: true });
    };

    const handleUpdatePassword = (e: FormEvent) => {
        e.preventDefault();
        passwordForm.patch('/account/password', {
            preserveScroll: true,
            onSuccess: () => passwordForm.reset(),
        });
    };

    const handleDetachAccount = (provider: OAuthProviderKind) => {
        router.delete(`/account/social-accounts/${provider}`, { preserveScroll: true });
    };

    const initials = profileForm.data.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Account Settings' }]}>
            <Head title="Account Settings · Labstead" />

            <PageHeader
                title="Account Settings"
                description="Manage your personal admin profile, password, attached social logins, and local interface preferences."
                actions={
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/settings">
                            Service Settings
                            <ArrowUpRight data-icon="inline-end" />
                        </Link>
                    </Button>
                }
            />

            <div className="grid items-start gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
                <nav
                    aria-label="Account sections"
                    className="flex flex-row gap-1 overflow-x-auto pb-1 lg:flex-col lg:pb-0"
                >
                    <span className="text-muted-foreground hidden px-3 pb-1 text-[10px] font-semibold tracking-wider uppercase lg:block">
                        Personal
                    </span>
                    {ACCOUNT_NAV.map((item) => {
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
                </nav>

                <div className="flex max-w-2xl flex-col gap-8">
                    {section === 'profile' ? (
                        <>
                            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4 border-b pb-7">
                                <div className="flex items-center gap-3.5">
                                    <Avatar className="size-11 rounded-md border">
                                        <AvatarFallback className="rounded-md font-mono text-sm font-semibold">
                                            {initials || 'AD'}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex flex-col gap-0.5">
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-sm font-semibold">Admin Profile</h2>
                                            <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                                Sole Admin
                                            </Badge>
                                        </div>
                                        <p className="text-muted-foreground text-xs">
                                            Update your display name and primary email address.
                                        </p>
                                    </div>
                                </div>

                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="account-name">Display Name</FieldLabel>
                                        <Input
                                            id="account-name"
                                            value={profileForm.data.name}
                                            onChange={(e) => profileForm.setData('name', e.target.value)}
                                            required
                                        />
                                        {profileForm.errors.name ? (
                                            <FieldError>{profileForm.errors.name}</FieldError>
                                        ) : null}
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="account-email">Email Address</FieldLabel>
                                        <Input
                                            id="account-email"
                                            type="email"
                                            value={profileForm.data.email}
                                            onChange={(e) => profileForm.setData('email', e.target.value)}
                                            required
                                        />
                                        {profileForm.errors.email ? (
                                            <FieldError>{profileForm.errors.email}</FieldError>
                                        ) : null}
                                    </Field>
                                </FieldGroup>

                                <div>
                                    <Button type="submit" size="sm" disabled={profileForm.processing}>
                                        {profileForm.processing ? 'Saving…' : 'Save Profile'}
                                    </Button>
                                </div>
                            </form>

                            <form onSubmit={handleUpdatePassword} className="flex flex-col gap-4">
                                <div className="flex flex-col gap-0.5">
                                    <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                                        <Lock className="text-muted-foreground size-3.5" />
                                        Password
                                    </h2>
                                    <p className="text-muted-foreground text-xs">
                                        Always kept active as break-glass authentication even when social login is
                                        linked. Changing your password signs out all other sessions.
                                    </p>
                                </div>

                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="acct-cur-pw">Current Password</FieldLabel>
                                        <Input
                                            id="acct-cur-pw"
                                            type="password"
                                            value={passwordForm.data.current_password}
                                            onChange={(e) => passwordForm.setData('current_password', e.target.value)}
                                            required
                                        />
                                        {passwordForm.errors.current_password ? (
                                            <FieldError>{passwordForm.errors.current_password}</FieldError>
                                        ) : null}
                                    </Field>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <Field>
                                            <FieldLabel htmlFor="acct-new-pw">New Password</FieldLabel>
                                            <Input
                                                id="acct-new-pw"
                                                type="password"
                                                value={passwordForm.data.password}
                                                onChange={(e) => passwordForm.setData('password', e.target.value)}
                                                required
                                            />
                                            {passwordForm.errors.password ? (
                                                <FieldError>{passwordForm.errors.password}</FieldError>
                                            ) : null}
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="acct-confirm-pw">Confirm New Password</FieldLabel>
                                            <Input
                                                id="acct-confirm-pw"
                                                type="password"
                                                value={passwordForm.data.password_confirmation}
                                                onChange={(e) =>
                                                    passwordForm.setData('password_confirmation', e.target.value)
                                                }
                                                required
                                            />
                                        </Field>
                                    </div>
                                </FieldGroup>

                                <div>
                                    <Button type="submit" size="sm" disabled={passwordForm.processing}>
                                        {passwordForm.processing ? 'Updating…' : 'Update Password'}
                                    </Button>
                                </div>
                            </form>
                        </>
                    ) : null}

                    {section === 'connections' ? (
                        <div className="flex flex-col gap-5">
                            <div className="flex flex-col gap-0.5 border-b pb-4">
                                <h2 className="text-sm font-semibold">Connected Social Accounts</h2>
                                <p className="text-muted-foreground text-xs">
                                    Attach your personal Google and/or GitHub accounts for one-click sign-in. OAuth
                                    client credentials are managed in{' '}
                                    <Link href="/settings" className="text-foreground underline underline-offset-4">
                                        Service Settings → OAuth Providers
                                    </Link>
                                    .
                                </p>
                            </div>

                            <div className="flex flex-col gap-3">
                                {(['google', 'github'] as OAuthProviderKind[]).map((provider) => {
                                    const providerConfig = oauth_providers.find((p) => p.provider === provider);
                                    const linked = social_accounts.find((a) => a.provider === provider) ?? null;
                                    const label = provider === 'google' ? 'Google' : 'GitHub';
                                    const isReady = Boolean(providerConfig?.is_ready);

                                    return (
                                        <div
                                            key={provider}
                                            className="bg-card flex flex-wrap items-center justify-between gap-4 rounded-lg border px-4 py-3.5"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="bg-muted flex size-9 items-center justify-center rounded-md border">
                                                    {provider === 'google' ? <GoogleIcon /> : <GitHubIcon />}
                                                </div>
                                                <div className="flex flex-col gap-0.5">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-semibold">{label}</span>
                                                        {linked ? (
                                                            <StatusBadge status="healthy" label="Connected" />
                                                        ) : isReady ? (
                                                            <Badge variant="outline" className="text-[10px]">
                                                                Available
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="secondary" className="text-[10px]">
                                                                Not configured
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    {linked ? (
                                                        <span className="text-muted-foreground font-mono text-[11px]">
                                                            {linked.email ?? linked.nickname ?? 'Linked account'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-muted-foreground text-[11px]">
                                                            {isReady
                                                                ? `Connect your ${label} account to sign in without typing your password.`
                                                                : `Configure ${label} OAuth credentials in Service Settings first.`}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {linked ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleDetachAccount(provider)}
                                                >
                                                    <Unlink data-icon="inline-start" />
                                                    Disconnect
                                                </Button>
                                            ) : isReady ? (
                                                <Button size="sm" asChild>
                                                    <Link href={`/auth/${provider}/redirect`}>
                                                        <Link2 data-icon="inline-start" />
                                                        Connect {label}
                                                    </Link>
                                                </Button>
                                            ) : (
                                                <Button variant="outline" size="sm" asChild>
                                                    <Link href="/settings">Configure</Link>
                                                </Button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ) : null}

                    {section === 'appearance' ? (
                        <div className="flex flex-col gap-5">
                            <div className="flex flex-col gap-0.5 border-b pb-4">
                                <h2 className="text-sm font-semibold">Appearance</h2>
                                <p className="text-muted-foreground text-xs">
                                    Stored locally in this browser. Defaults to Obsidian Dark for low-glare homelab
                                    monitoring.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <button
                                    type="button"
                                    onClick={() => setTheme('dark')}
                                    className={cn(
                                        'bg-card flex flex-col gap-2 rounded-lg border p-4 text-left transition-colors',
                                        theme === 'dark' ? 'border-foreground ring-1 ring-foreground/20' : '',
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="flex items-center gap-2 text-xs font-semibold">
                                            <Moon className="size-3.5" />
                                            Obsidian Dark
                                        </span>
                                        {theme === 'dark' ? (
                                            <CheckCircle2 className="text-status-success size-4" />
                                        ) : null}
                                    </div>
                                    <FieldDescription>
                                        High-contrast dark surface tailored for terminals and logs.
                                    </FieldDescription>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setTheme('light')}
                                    className={cn(
                                        'bg-card flex flex-col gap-2 rounded-lg border p-4 text-left transition-colors',
                                        theme === 'light' ? 'border-foreground ring-1 ring-foreground/20' : '',
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="flex items-center gap-2 text-xs font-semibold">
                                            <Sun className="size-3.5" />
                                            Crisp Light
                                        </span>
                                        {theme === 'light' ? (
                                            <CheckCircle2 className="text-status-success size-4" />
                                        ) : null}
                                    </div>
                                    <FieldDescription>
                                        Clean daylight surface with subtle warm-slate borders.
                                    </FieldDescription>
                                </button>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </AppLayout>
    );
}
