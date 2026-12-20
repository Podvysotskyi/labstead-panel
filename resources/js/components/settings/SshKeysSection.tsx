import { router, useForm } from '@inertiajs/react';
import { Copy, KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/workspace/EmptyState';
import type { SshKeySummary } from '@/types/labstead';

interface SshKeysSectionProps {
    sshKeys: SshKeySummary[];
}

export function SshKeysSection({ sshKeys }: SshKeysSectionProps) {
    const [open, setOpen] = useState(false);
    const [pendingDeleteKey, setPendingDeleteKey] = useState<SshKeySummary | null>(null);

    const form = useForm({
        name: '',
        mode: 'generate' as 'generate' | 'import',
        private_key: '',
        public_key: '',
        passphrase: '',
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/ssh-keys', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setOpen(false);
            },
        });
    };

    const handleDelete = (key: SshKeySummary) => {
        router.delete(`/ssh-keys/${key.id}`, {
            preserveScroll: true,
            onFinish: () => setPendingDeleteKey(null),
        });
    };

    const copyPublicKey = (pubKey: string, name: string) => {
        void navigator.clipboard?.writeText(pubKey);
        toast.success(`Copied public key for "${name}"`);
    };

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col justify-between gap-3 border-b pb-5 sm:flex-row sm:items-center">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-sm font-semibold">SSH Keys</h2>
                    <p className="text-muted-foreground text-xs">
                        Encrypted at rest via <code className="font-mono">laravel::crypt</code> and materialized with{' '}
                        <code className="font-mono">0600</code> permissions inside ephemeral RAII directories during
                        Ansible runs. Private keys are never returned to the browser.
                    </p>
                </div>

                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="w-fit shrink-0">
                            <Plus data-icon="inline-start" />
                            Add SSH Key
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-lg">
                        <DialogHeader>
                            <DialogTitle>Add SSH Keypair</DialogTitle>
                            <DialogDescription>
                                Private keys are encrypted with APP_KEY and never serialized back to the frontend.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                            <Tabs
                                value={form.data.mode}
                                onValueChange={(v) => form.setData('mode', v as 'generate' | 'import')}
                                className="flex flex-col gap-4"
                            >
                                <TabsList className="w-full">
                                    <TabsTrigger value="generate" className="flex-1">
                                        Generate Ed25519
                                    </TabsTrigger>
                                    <TabsTrigger value="import" className="flex-1">
                                        Import Private Key
                                    </TabsTrigger>
                                </TabsList>

                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="ssh-key-name">Key Name</FieldLabel>
                                        <Input
                                            id="ssh-key-name"
                                            placeholder={
                                                form.data.mode === 'generate' ? 'edge-ed25519' : 'homelab-root-key'
                                            }
                                            value={form.data.name}
                                            onChange={(e) => form.setData('name', e.target.value)}
                                            required
                                        />
                                        {form.errors.name ? <FieldError>{form.errors.name}</FieldError> : null}
                                    </Field>

                                    <TabsContent value="generate" className="mt-0">
                                        <FieldDescription>
                                            Runs <code className="font-mono">ssh-keygen -t ed25519</code> via{' '}
                                            <code className="font-mono">laravel::process</code>. Copy the generated
                                            public key to <code className="font-mono">~/.ssh/authorized_keys</code> on
                                            target servers.
                                        </FieldDescription>
                                    </TabsContent>

                                    <TabsContent value="import" className="mt-0 flex flex-col gap-4">
                                        <Field>
                                            <FieldLabel htmlFor="ssh-pub">Public Key</FieldLabel>
                                            <Input
                                                id="ssh-pub"
                                                placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... admin@homelab"
                                                value={form.data.public_key}
                                                onChange={(e) => form.setData('public_key', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                            {form.errors.public_key ? (
                                                <FieldError>{form.errors.public_key}</FieldError>
                                            ) : null}
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="ssh-pem">OpenSSH Private Key</FieldLabel>
                                            <Textarea
                                                id="ssh-pem"
                                                rows={5}
                                                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                                                value={form.data.private_key}
                                                onChange={(e) => form.setData('private_key', e.target.value)}
                                                className="font-mono text-xs"
                                            />
                                            {form.errors.private_key ? (
                                                <FieldError>{form.errors.private_key}</FieldError>
                                            ) : null}
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="ssh-pass">Passphrase (optional)</FieldLabel>
                                            <Input
                                                id="ssh-pass"
                                                type="password"
                                                placeholder="Leave blank if unencrypted"
                                                value={form.data.passphrase}
                                                onChange={(e) => form.setData('passphrase', e.target.value)}
                                            />
                                        </Field>
                                    </TabsContent>
                                </FieldGroup>
                            </Tabs>

                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={form.processing}>
                                    {form.processing
                                        ? 'Saving…'
                                        : form.data.mode === 'generate'
                                          ? 'Generate Keypair'
                                          : 'Encrypt & Import'}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>

            {sshKeys.length > 0 ? (
                <div className="bg-card overflow-hidden rounded-lg border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="pl-4">Name</TableHead>
                                <TableHead>Fingerprint</TableHead>
                                <TableHead>Servers</TableHead>
                                <TableHead>Storage</TableHead>
                                <TableHead className="pr-4 text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sshKeys.map((key) => (
                                <TableRow key={key.id}>
                                    <TableCell className="pl-4">
                                        <div className="flex items-center gap-2 text-xs font-medium">
                                            <KeyRound className="text-muted-foreground size-3.5" />
                                            <span className="font-mono">{key.name}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-muted-foreground max-w-[220px] truncate font-mono text-xs">
                                        {key.fingerprint}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs tabular-nums">
                                        {key.servers_count}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className="gap-1 font-mono text-[10px] font-normal">
                                            <ShieldCheck className="text-status-success size-3" />
                                            Encrypted
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="pr-4 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 text-xs"
                                                onClick={() => copyPublicKey(key.public_key, key.name)}
                                            >
                                                <Copy data-icon="inline-start" />
                                                Public Key
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="text-destructive hover:text-destructive size-7"
                                                onClick={() => setPendingDeleteKey(key)}
                                                aria-label={`Delete ${key.name}`}
                                            >
                                                <Trash2 className="size-3.5" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <EmptyState
                    icon={<KeyRound className="size-4" />}
                    title="No SSH keys configured"
                    description="Generate an Ed25519 keypair or import an existing private key for Ansible and server bootstrap."
                    action={
                        <Button size="sm" onClick={() => setOpen(true)}>
                            <Plus data-icon="inline-start" />
                            Add SSH Key
                        </Button>
                    }
                />
            )}

            <AlertDialog open={Boolean(pendingDeleteKey)} onOpenChange={(o) => !o && setPendingDeleteKey(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete SSH key "{pendingDeleteKey?.name}"?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Any servers referencing this SSH key will have their SSH key cleared. This cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => pendingDeleteKey && handleDelete(pendingDeleteKey)}
                        >
                            Delete Key
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
