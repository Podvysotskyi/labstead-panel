import { ExternalLink, GitBranch, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/prototype/StatusBadge';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/workspace/EmptyState';

const INITIAL_REPOS = [
    { fullName: 'serg/homelab-api', branch: 'main', private: true, usedBy: 'homelab-api (Dockerfile)' },
    { fullName: 'serg/homelab-compose', branch: 'main', private: true, usedBy: 'media-services (Compose)' },
];

export function GitHubIntegrationSection() {
    const [connected, setConnected] = useState(true);
    const [manifestOpen, setManifestOpen] = useState(false);
    const [scope, setScope] = useState<'personal' | 'organization'>('personal');
    const [orgName, setOrgName] = useState('');
    const [appName, setAppName] = useState('labstead-homelab-app');

    const handleLaunchManifest = () => {
        setConnected(true);
        setManifestOpen(false);
        toast.success(
            `Manifest flow registered "${appName.trim() || 'labstead-homelab-app'}" (${scope === 'organization' ? `org: ${orgName || 'my-org'}` : 'personal account'})`,
        );
    };

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col justify-between gap-3 border-b pb-5 sm:flex-row sm:items-center">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-sm font-semibold">GitHub App Integration</h2>
                    <p className="text-muted-foreground text-xs">
                        1-click GitHub App manifest registration for private repo browsing, short-lived clone tokens,
                        and HMAC-SHA256 push webhooks.
                    </p>
                </div>

                <Dialog open={manifestOpen} onOpenChange={setManifestOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="w-fit shrink-0">
                            <Plus data-icon="inline-start" />
                            Create GitHub App
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-lg">
                        <DialogHeader>
                            <DialogTitle>1-Click GitHub App Manifest Registration</DialogTitle>
                            <DialogDescription>
                                Submits a signed manifest to GitHub to mint a private App with contents:read,
                                metadata:read, statuses:write, and automatic push webhooks.
                            </DialogDescription>
                        </DialogHeader>
                        <FieldGroup>
                            <Field>
                                <FieldLabel htmlFor="gh-app-name">GitHub App Name</FieldLabel>
                                <Input
                                    id="gh-app-name"
                                    value={appName}
                                    onChange={(e) => setAppName(e.target.value)}
                                    className="font-mono text-xs"
                                />
                            </Field>
                            <Field>
                                <FieldLabel htmlFor="gh-scope">Account Scope</FieldLabel>
                                <Select value={scope} onValueChange={(v) => setScope(v as 'personal' | 'organization')}>
                                    <SelectTrigger id="gh-scope">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectGroup>
                                            <SelectItem value="personal">Personal GitHub Account</SelectItem>
                                            <SelectItem value="organization">GitHub Organization</SelectItem>
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                            </Field>
                            {scope === 'organization' ? (
                                <Field>
                                    <FieldLabel htmlFor="gh-org">Organization Slug</FieldLabel>
                                    <Input
                                        id="gh-org"
                                        placeholder="my-homelab-org"
                                        value={orgName}
                                        onChange={(e) => setOrgName(e.target.value)}
                                        className="font-mono text-xs"
                                    />
                                </Field>
                            ) : null}
                            <FieldDescription>
                                Callback: <code className="font-mono">/github/apps/callback</code> · Webhook:{' '}
                                <code className="font-mono">POST /api/webhooks/github</code>
                            </FieldDescription>
                        </FieldGroup>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setManifestOpen(false)}>
                                Cancel
                            </Button>
                            <Button onClick={handleLaunchManifest}>
                                Register on GitHub
                                <ExternalLink data-icon="inline-end" />
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            {connected ? (
                <div className="bg-card overflow-hidden rounded-lg border">
                    <div className="flex flex-col justify-between gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center">
                        <div className="flex flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                                <GitBranch className="size-4" />
                                <span className="font-mono">{appName}</span>
                                <StatusBadge status="active" label="Connected" />
                            </div>
                            <span className="text-muted-foreground font-mono text-[11px]">
                                App ID 1048291 · Installation @serg · Private PEM &amp; webhook secret encrypted at rest
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => toast.success(`Synced ${INITIAL_REPOS.length} accessible repositories`)}
                            >
                                <RefreshCw data-icon="inline-start" />
                                Sync Repos
                            </Button>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" aria-label="Disconnect GitHub App">
                                        <Trash2 />
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Disconnect {appName}?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            Removes the encrypted PEM key and webhook secret from Labstead. Existing
                                            apps will pause automatic push deploys until a GitHub App is reconnected.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction
                                            onClick={() => {
                                                setConnected(false);
                                                toast.success('Disconnected GitHub App');
                                            }}
                                        >
                                            Disconnect
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
                        <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
                            <ShieldCheck className="size-3" />
                            HMAC-SHA256 Webhooks Verified
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[11px] font-normal">
                            POST /api/webhooks/github
                        </Badge>
                    </div>

                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="pl-4">Repository</TableHead>
                                <TableHead>Branch</TableHead>
                                <TableHead>Visibility</TableHead>
                                <TableHead className="pr-4">Linked App</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {INITIAL_REPOS.map((repo) => (
                                <TableRow key={repo.fullName}>
                                    <TableCell className="pl-4 font-mono text-xs font-medium">
                                        {repo.fullName}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">{repo.branch}</TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className="text-[11px] font-normal">
                                            {repo.private ? 'Private' : 'Public'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-muted-foreground pr-4 text-xs">{repo.usedBy}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <EmptyState
                    icon={<GitBranch className="size-4" />}
                    title="No GitHub App connected"
                    description="Register a private GitHub App in one click to browse repository trees and auto-deploy on git push."
                    action={
                        <Button size="sm" onClick={() => setManifestOpen(true)}>
                            <Plus data-icon="inline-start" />
                            Create GitHub App
                        </Button>
                    }
                />
            )}
        </div>
    );
}
