import { Cloud, Globe, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MOCK_CLOUDFLARE_ACCOUNTS, MOCK_SERVERS, type MockCloudflareAccount } from '@/data/mock-prototype';

export function CloudflareIntegrationSection() {
    const [accounts, setAccounts] = useState<MockCloudflareAccount[]>(MOCK_CLOUDFLARE_ACCOUNTS);
    const [connectOpen, setConnectOpen] = useState(false);
    const [accName, setAccName] = useState('');
    const [cfAccountId, setCfAccountId] = useState('');
    const [apiToken, setApiToken] = useState('');
    const [acmeEmail, setAcmeEmail] = useState('');

    const tunneledServers = MOCK_SERVERS.filter((n) => n.tunnel.enabled);
    const allZones = accounts.flatMap((acc) => acc.zones.map((z) => ({ ...z, accountName: acc.name })));
    const enabledZoneCount = allZones.filter((z) => z.enabled).length;

    const handleToggleZone = (accountId: string, zoneId: string, enabled: boolean) => {
        setAccounts((prev) =>
            prev.map((acc) =>
                acc.id === accountId
                    ? {
                          ...acc,
                          zones: acc.zones.map((z) => (z.id === zoneId ? { ...z, enabled } : z)),
                      }
                    : acc,
            ),
        );
        const zone = allZones.find((z) => z.id === zoneId);
        toast.success(
            enabled
                ? `Enabled "${zone?.name}" for service domain selection`
                : `Disabled "${zone?.name}" from new service bindings`,
        );
    };

    const handleConnectAccount = () => {
        const name = accName.trim() || 'Secondary Cloudflare Account';
        const id = `cf-acc-${Date.now()}`;
        setAccounts((prev) => [
            ...prev,
            {
                id,
                name,
                cloudflareAccountId: cfAccountId.trim() || '5b12d99a10c44e2a8810f3a90c11e88b',
                acmeEmail: acmeEmail.trim() || 'certs@example.com',
                tokenStatus: 'active',
                lastSyncedAt: 'Just now',
                zones: [
                    {
                        id: `zone-${Date.now()}`,
                        accountId: id,
                        name: 'edge-apps.dev',
                        status: 'active',
                        enabled: true,
                        dnsRecordsManaged: 0,
                        dns01CertsActive: 0,
                    },
                ],
            },
        ]);
        setAccName('');
        setCfAccountId('');
        setApiToken('');
        setAcmeEmail('');
        setConnectOpen(false);
        toast.success(`Validated API token and synced zones for "${name}"`);
    };

    return (
        <div className="flex flex-col gap-7">
            <div className="flex flex-col justify-between gap-3 border-b pb-5 sm:flex-row sm:items-center">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-sm font-semibold">Cloudflare Domains &amp; Tunnels</h2>
                    <p className="text-muted-foreground text-xs">
                        Manage connected Cloudflare accounts, select root domains (zones) available for apps, and
                        monitor per-server tunnels.
                    </p>
                </div>

                <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="w-fit shrink-0">
                            <Plus data-icon="inline-start" />
                            Connect Account
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-lg">
                        <DialogHeader>
                            <DialogTitle>Connect Cloudflare Account</DialogTitle>
                            <DialogDescription>
                                Requires a scoped API token with Zone:Read, DNS:Edit, and Cloudflare Tunnel:Edit.
                                Encrypted at rest via laravel::crypt.
                            </DialogDescription>
                        </DialogHeader>
                        <FieldGroup>
                            <Field>
                                <FieldLabel htmlFor="cf-name">Account Label</FieldLabel>
                                <Input
                                    id="cf-name"
                                    placeholder="Personal Homelab"
                                    value={accName}
                                    onChange={(e) => setAccName(e.target.value)}
                                />
                            </Field>
                            <Field>
                                <FieldLabel htmlFor="cf-id">Cloudflare Account ID</FieldLabel>
                                <Input
                                    id="cf-id"
                                    placeholder="8a94c210e5b84f1d..."
                                    value={cfAccountId}
                                    onChange={(e) => setCfAccountId(e.target.value)}
                                />
                            </Field>
                            <Field>
                                <FieldLabel htmlFor="cf-token">Scoped API Token</FieldLabel>
                                <Input
                                    id="cf-token"
                                    type="password"
                                    placeholder="••••••••••••••••••••"
                                    value={apiToken}
                                    onChange={(e) => setApiToken(e.target.value)}
                                />
                                <FieldDescription>Never exposed back to the browser after saving.</FieldDescription>
                            </Field>
                            <Field>
                                <FieldLabel htmlFor="cf-email">Let&apos;s Encrypt ACME Email (LAN DNS-01)</FieldLabel>
                                <Input
                                    id="cf-email"
                                    type="email"
                                    placeholder="admin@homelab.dev"
                                    value={acmeEmail}
                                    onChange={(e) => setAcmeEmail(e.target.value)}
                                />
                            </Field>
                        </FieldGroup>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setConnectOpen(false)}>
                                Cancel
                            </Button>
                            <Button onClick={handleConnectAccount}>Validate &amp; Sync Zones</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            {/* Connected Accounts */}
            <section className="flex flex-col gap-3">
                <span className="text-xs font-semibold">Connected Accounts ({accounts.length})</span>
                <div className="bg-card divide-y rounded-lg border">
                    {accounts.map((acc) => (
                        <div
                            key={acc.id}
                            className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                        >
                            <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                    <Cloud className="text-muted-foreground size-3.5" />
                                    <span className="text-xs font-medium">{acc.name}</span>
                                    <StatusBadge status={acc.tokenStatus} label="Token Valid" />
                                </div>
                                <span className="text-muted-foreground font-mono text-[11px]">
                                    ID {acc.cloudflareAccountId.slice(0, 8)}…{acc.cloudflareAccountId.slice(-4)} · ACME{' '}
                                    {acc.acmeEmail} · {acc.zones.filter((z) => z.enabled).length}/{acc.zones.length}{' '}
                                    zones enabled
                                </span>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                className="w-fit shrink-0"
                                onClick={() => toast.success(`Synced ${acc.zones.length} domains for ${acc.name}`)}
                            >
                                <RefreshCw data-icon="inline-start" />
                                Sync Zones
                            </Button>
                        </div>
                    ))}
                </div>
            </section>

            {/* Available Domains (Zones) */}
            <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-semibold">Available Domains (Zones)</span>
                        <span className="text-muted-foreground text-xs">
                            Toggle which root domains appear in service &amp; registry domain pickers.
                        </span>
                    </div>
                    <Badge variant="outline" className="font-mono text-[11px] font-normal">
                        {enabledZoneCount} enabled
                    </Badge>
                </div>

                <div className="bg-card overflow-hidden rounded-lg border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="pl-4">Domain</TableHead>
                                <TableHead>Account</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>CNAMEs</TableHead>
                                <TableHead>DNS-01</TableHead>
                                <TableHead className="pr-4 text-right">Enabled</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {allZones.map((zone) => (
                                <TableRow key={zone.id}>
                                    <TableCell className="pl-4">
                                        <div className="flex items-center gap-2 font-mono text-xs font-medium">
                                            <Globe className="text-muted-foreground size-3.5" />
                                            {zone.name}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-muted-foreground text-xs">{zone.accountName}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={zone.status} />
                                    </TableCell>
                                    <TableCell className="font-mono text-xs tabular-nums">
                                        {zone.dnsRecordsManaged}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs tabular-nums">
                                        {zone.dns01CertsActive}
                                    </TableCell>
                                    <TableCell className="pr-4 text-right">
                                        <Switch
                                            checked={zone.enabled}
                                            aria-label={`Enable ${zone.name} for services`}
                                            onCheckedChange={(checked) =>
                                                handleToggleZone(zone.accountId, zone.id, checked)
                                            }
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </section>

            {/* Managed Server Tunnels */}
            <section className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold">Managed Server Tunnels</span>
                    <span className="text-muted-foreground text-xs">
                        Remotely-managed cloudflared daemons routing public domains from any enabled zone into Traefik.
                    </span>
                </div>

                <div className="bg-card overflow-hidden rounded-lg border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="pl-4">Server</TableHead>
                                <TableHead>Tunnel Name</TableHead>
                                <TableHead>Tunnel ID</TableHead>
                                <TableHead>Rules</TableHead>
                                <TableHead className="pr-4">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tunneledServers.map((server) => (
                                <TableRow key={server.id}>
                                    <TableCell className="pl-4 font-mono text-xs font-medium">{server.name}</TableCell>
                                    <TableCell className="font-mono text-xs">{server.tunnel.tunnelName}</TableCell>
                                    <TableCell className="text-muted-foreground font-mono text-xs">
                                        {server.tunnel.tunnelId}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs tabular-nums">
                                        {server.tunnel.ingressCount}
                                    </TableCell>
                                    <TableCell className="pr-4">
                                        <StatusBadge status={server.tunnel.status} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </section>
        </div>
    );
}
