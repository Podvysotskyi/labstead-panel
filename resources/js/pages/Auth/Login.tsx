import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Box, Lock, Moon, Sun } from 'lucide-react';
import { type FormEvent, useEffect } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Toaster } from '@/components/ui/sonner';
import { useTheme } from '@/hooks/use-theme';
import type { LoginOAuthProvider, SharedPageProps } from '@/types/labstead';

function GoogleIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" data-icon="inline-start">
            <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.47-1.69 4.31-5.27 4.31-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.27s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.37Z"
            />
        </svg>
    );
}

function GitHubIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" data-icon="inline-start">
            <path
                fill="currentColor"
                d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"
            />
        </svg>
    );
}

interface LoginProps {
    instance_name?: string;
    oauth_providers?: LoginOAuthProvider[];
}

export default function Login({ instance_name = 'Labstead', oauth_providers = [] }: LoginProps) {
    const { props } = usePage<SharedPageProps>();
    const { theme, toggleTheme } = useTheme();
    const form = useForm({
        email: '',
        password: '',
        remember: true,
    });

    useEffect(() => {
        if (typeof props.status === 'string' && props.status.length > 0) {
            toast.info(props.status);
        }
    }, [props.status]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/login', {
            onFinish: () => form.reset('password'),
        });
    };

    return (
        <div className="bg-background text-foreground relative flex min-h-screen flex-col items-center justify-center p-6">
            <Head title={`Sign In · ${instance_name}`} />
            <Toaster position="bottom-right" />

            <Button
                variant="ghost"
                size="icon"
                className="absolute top-4 right-4 size-8"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
                {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <div className="flex w-full max-w-[380px] flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <div className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-md">
                        <Box className="size-4" />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <h1 className="text-lg font-semibold tracking-tight">Sign in to {instance_name}</h1>
                        <p className="text-muted-foreground font-mono text-xs">homelab control plane</p>
                    </div>
                </div>

                {typeof props.status === 'string' && props.status.length > 0 ? (
                    <Alert>
                        <AlertDescription className="text-xs">{props.status}</AlertDescription>
                    </Alert>
                ) : null}

                <Card>
                    <CardHeader className="pb-4">
                        <CardTitle className="text-sm font-semibold">Admin Authentication</CardTitle>
                        <CardDescription className="text-xs">
                            Use your local admin credentials
                            {oauth_providers.length > 0 ? ' or an attached social login provider.' : '.'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                        {oauth_providers.length > 0 ? (
                            <>
                                <div
                                    className={
                                        oauth_providers.length > 1 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'
                                    }
                                >
                                    {oauth_providers.map((item) => (
                                        <Button key={item.provider} variant="outline" size="sm" asChild>
                                            <Link href={item.redirect_url}>
                                                {item.provider === 'google' ? <GoogleIcon /> : <GitHubIcon />}
                                                {item.display_name}
                                            </Link>
                                        </Button>
                                    ))}
                                </div>

                                <div className="relative flex items-center">
                                    <Separator className="flex-1" />
                                    <span className="text-muted-foreground px-3 text-[11px]">
                                        or email &amp; password
                                    </span>
                                    <Separator className="flex-1" />
                                </div>
                            </>
                        ) : null}

                        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                            <FieldGroup>
                                <Field>
                                    <FieldLabel htmlFor="login-email">Email</FieldLabel>
                                    <Input
                                        id="login-email"
                                        type="email"
                                        autoComplete="email"
                                        value={form.data.email}
                                        onChange={(e) => form.setData('email', e.target.value)}
                                        required
                                    />
                                    {form.errors.email ? <FieldError>{form.errors.email}</FieldError> : null}
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="login-password">Password</FieldLabel>
                                    <Input
                                        id="login-password"
                                        type="password"
                                        autoComplete="current-password"
                                        placeholder="••••••••••••"
                                        value={form.data.password}
                                        onChange={(e) => form.setData('password', e.target.value)}
                                        required
                                    />
                                    {form.errors.password ? <FieldError>{form.errors.password}</FieldError> : null}
                                </Field>
                            </FieldGroup>

                            <label className="flex items-center gap-2 text-xs">
                                <Checkbox
                                    checked={form.data.remember}
                                    onCheckedChange={(checked) => form.setData('remember', Boolean(checked))}
                                />
                                <span className="text-muted-foreground">Keep this browser signed in</span>
                            </label>

                            <Button type="submit" size="sm" className="w-full" disabled={form.processing}>
                                {form.processing ? 'Signing in…' : 'Continue'}
                            </Button>
                        </form>
                    </CardContent>
                    <CardFooter className="flex flex-col gap-2 border-t py-3 text-center">
                        <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-[11px]">
                            <Lock className="size-3" />
                            Single-admin mode · unlinked OAuth accounts are rejected
                        </p>
                    </CardFooter>
                </Card>
            </div>
        </div>
    );
}
