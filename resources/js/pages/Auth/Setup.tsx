import { Head, useForm } from '@inertiajs/react';
import { Box, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Toaster } from '@/components/ui/sonner';
import { useTheme } from '@/hooks/use-theme';

interface SetupProps {
    instance_name: string;
    public_url: string;
}

export default function Setup({ instance_name, public_url }: SetupProps) {
    const { theme, toggleTheme } = useTheme();
    const form = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        instance_name: instance_name || 'Labstead',
        public_url: public_url || 'http://localhost:8000',
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/setup');
    };

    return (
        <div className="bg-background text-foreground relative flex min-h-screen flex-col items-center justify-center p-6">
            <Head title="Initial Setup · Labstead" />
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

            <div className="flex w-full max-w-[440px] flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <div className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-md">
                        <Box className="size-4" />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <h1 className="text-lg font-semibold tracking-tight">Initialize Labstead</h1>
                        <p className="text-muted-foreground font-mono text-xs">first-run homelab admin setup</p>
                    </div>
                </div>

                <Card>
                    <CardHeader className="pb-4">
                        <CardTitle className="text-sm font-semibold">Create Administrator Account</CardTitle>
                        <CardDescription className="text-xs">
                            This creates the sole admin account for your homelab control plane. Public registration
                            locks automatically once setup completes.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                            <FieldGroup>
                                <Field>
                                    <FieldLabel htmlFor="setup-name">Admin Name</FieldLabel>
                                    <Input
                                        id="setup-name"
                                        placeholder="Homelab Admin"
                                        value={form.data.name}
                                        onChange={(e) => form.setData('name', e.target.value)}
                                        required
                                    />
                                    {form.errors.name ? <FieldError>{form.errors.name}</FieldError> : null}
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="setup-email">Email</FieldLabel>
                                    <Input
                                        id="setup-email"
                                        type="email"
                                        placeholder="admin@homelab.local"
                                        value={form.data.email}
                                        onChange={(e) => form.setData('email', e.target.value)}
                                        required
                                    />
                                    {form.errors.email ? <FieldError>{form.errors.email}</FieldError> : null}
                                </Field>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="setup-password">Password</FieldLabel>
                                        <Input
                                            id="setup-password"
                                            type="password"
                                            placeholder="Min 8 characters"
                                            value={form.data.password}
                                            onChange={(e) => form.setData('password', e.target.value)}
                                            required
                                        />
                                        {form.errors.password ? <FieldError>{form.errors.password}</FieldError> : null}
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="setup-password-confirm">Confirm Password</FieldLabel>
                                        <Input
                                            id="setup-password-confirm"
                                            type="password"
                                            placeholder="Repeat password"
                                            value={form.data.password_confirmation}
                                            onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                            required
                                        />
                                    </Field>
                                </div>
                            </FieldGroup>

                            <Separator />

                            <FieldGroup>
                                <Field>
                                    <FieldLabel htmlFor="setup-instance-name">Instance Name</FieldLabel>
                                    <Input
                                        id="setup-instance-name"
                                        value={form.data.instance_name}
                                        onChange={(e) => form.setData('instance_name', e.target.value)}
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="setup-public-url">Control Plane URL</FieldLabel>
                                    <Input
                                        id="setup-public-url"
                                        value={form.data.public_url}
                                        onChange={(e) => form.setData('public_url', e.target.value)}
                                        className="font-mono text-xs"
                                    />
                                    <FieldDescription>
                                        Used for OAuth callbacks and agent enrollment commands.
                                    </FieldDescription>
                                </Field>
                            </FieldGroup>

                            <Button type="submit" size="sm" className="w-full" disabled={form.processing}>
                                {form.processing ? 'Creating Admin Account…' : 'Complete Setup & Sign In'}
                            </Button>
                        </form>
                    </CardContent>
                    <CardFooter className="border-t py-3 text-center">
                        <p className="text-muted-foreground mx-auto flex items-center justify-center gap-1.5 text-[11px]">
                            <ShieldCheck className="size-3" />
                            Single-admin homelab lock activates immediately after creation
                        </p>
                    </CardFooter>
                </Card>
            </div>
        </div>
    );
}
