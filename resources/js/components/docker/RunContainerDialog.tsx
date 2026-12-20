import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type {
    ContainerCreateSpec,
    FleetServerOption,
    PortBinding,
    RegistryAuthInput,
    RestartPolicy,
    VolumeMount,
} from '@/types/docker';
import { getCsrfToken } from '@/types/labstead';

interface RunContainerDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    servers: FleetServerOption[];
    defaultServerId?: string;
    recreateContainerId?: string | null;
    initialSpec?: ContainerCreateSpec | null;
    isManagedByPaas?: boolean;
    onSuccess: () => void;
}

function formatPorts(ports: PortBinding[]): string {
    return ports
        .map((p) => {
            const prefix = p.host_ip ? `${p.host_ip}:` : '';
            return `${prefix}${p.host_port}:${p.container_port}/${p.protocol}`;
        })
        .join('\n');
}

function parsePorts(raw: string): PortBinding[] {
    const out: PortBinding[] = [];
    for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const [mapping, protoRaw] = trimmed.split('/');
        const protocol = protoRaw?.toLowerCase() === 'udp' ? 'udp' : 'tcp';
        const parts = mapping.split(':');
        if (parts.length === 2) {
            const hostPort = Number(parts[0]);
            const containerPort = Number(parts[1]);
            if (hostPort > 0 && containerPort > 0) {
                out.push({ host_ip: null, host_port: hostPort, container_port: containerPort, protocol });
            }
        } else if (parts.length === 3) {
            const hostPort = Number(parts[1]);
            const containerPort = Number(parts[2]);
            if (hostPort > 0 && containerPort > 0) {
                out.push({
                    host_ip: parts[0] || null,
                    host_port: hostPort,
                    container_port: containerPort,
                    protocol,
                });
            }
        }
    }
    return out;
}

function formatMounts(mounts: VolumeMount[]): string {
    return mounts.map((m) => `${m.source}:${m.target}${m.read_only ? ':ro' : ''}`).join('\n');
}

function parseMounts(raw: string): VolumeMount[] {
    const out: VolumeMount[] = [];
    for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const parts = trimmed.split(':');
        if (parts.length >= 2) {
            out.push({
                source: parts[0],
                target: parts[1],
                read_only: parts[2]?.toLowerCase() === 'ro',
            });
        }
    }
    return out;
}

export function RunContainerDialog({
    open,
    onOpenChange,
    servers,
    defaultServerId,
    recreateContainerId = null,
    initialSpec = null,
    isManagedByPaas = false,
    onSuccess,
}: RunContainerDialogProps) {
    const onlineServers = servers.filter((s) => s.online);
    const [serverId, setServerId] = useState(defaultServerId ?? onlineServers[0]?.id ?? servers[0]?.id ?? '');
    const [name, setName] = useState('');
    const [image, setImage] = useState('');
    const [pullImage, setPullImage] = useState(true);
    const [network, setNetwork] = useState('bridge');
    const [restartPolicy, setRestartPolicy] = useState<RestartPolicy>('unless-stopped');
    const [portsText, setPortsText] = useState('');
    const [mountsText, setMountsText] = useState('');
    const [envText, setEnvText] = useState('');
    const [devicesText, setDevicesText] = useState('');
    const [memoryMb, setMemoryMb] = useState('');
    const [privileged, setPrivileged] = useState(false);

    // Optional ephemeral registry credentials (never persisted on worker servers)
    const [useRegistryAuth, setUseRegistryAuth] = useState(false);
    const [regServer, setRegServer] = useState('');
    const [regUsername, setRegUsername] = useState('');
    const [regPassword, setRegPassword] = useState('');

    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) return;
        setServerId(defaultServerId ?? onlineServers[0]?.id ?? servers[0]?.id ?? '');
        if (initialSpec) {
            setName(initialSpec.name);
            setImage(initialSpec.image);
            setPullImage(false);
            setNetwork(initialSpec.networks[0] ?? 'bridge');
            setRestartPolicy(initialSpec.restart_policy ?? 'unless-stopped');
            setPortsText(formatPorts(initialSpec.ports));
            setMountsText(formatMounts(initialSpec.mounts));
            setEnvText(initialSpec.env.join('\n'));
            setDevicesText(initialSpec.devices.join('\n'));
            setMemoryMb(
                initialSpec.memory_limit_bytes
                    ? String(Math.round(initialSpec.memory_limit_bytes / (1024 * 1024)))
                    : '',
            );
            setPrivileged(Boolean(initialSpec.privileged));
        } else {
            setName('');
            setImage('');
            setPullImage(true);
            setNetwork('bridge');
            setRestartPolicy('unless-stopped');
            setPortsText('');
            setMountsText('');
            setEnvText('');
            setDevicesText('');
            setMemoryMb('');
            setPrivileged(false);
        }
        setUseRegistryAuth(false);
        setRegServer('');
        setRegUsername('');
        setRegPassword('');
    }, [defaultServerId, initialSpec, open, servers.length]);

    const activeServer = servers.find((s) => s.id === serverId);
    const availableNetworks = Array.from(new Set(['bridge', 'host', 'none', ...(activeServer?.custom_networks ?? [])]));

    const handleSubmit = async () => {
        if (!serverId || !name.trim() || !image.trim()) {
            toast.error('Target server, container name, and image are required.');
            return;
        }

        const auth: RegistryAuthInput | null =
            useRegistryAuth && regServer.trim() && regUsername.trim()
                ? {
                      server_address: regServer.trim(),
                      username: regUsername.trim(),
                      password: regPassword,
                  }
                : null;

        const extraNetworks = initialSpec?.networks.filter((n) => n !== network) ?? [];
        const memBytes = Number(memoryMb) > 0 ? Math.round(Number(memoryMb) * 1024 * 1024) : null;

        const spec: ContainerCreateSpec = {
            name: name.trim(),
            image: image.trim(),
            pull_image: pullImage,
            auth,
            cmd: initialSpec?.cmd ?? null,
            entrypoint: initialSpec?.entrypoint ?? null,
            env: envText
                .split('\n')
                .map((l) => l.trim())
                .filter((l) => l.includes('=')),
            ports: parsePorts(portsText),
            mounts: parseMounts(mountsText),
            networks: [network, ...extraNetworks],
            devices: devicesText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
            restart_policy: restartPolicy,
            memory_limit_bytes: memBytes,
            nano_cpus: initialSpec?.nano_cpus ?? null,
            privileged,
            labels: initialSpec?.labels ?? {},
        };

        setSubmitting(true);
        try {
            const url = recreateContainerId
                ? `/servers/${serverId}/containers/${encodeURIComponent(recreateContainerId)}/recreates`
                : `/servers/${serverId}/containers`;
            const body = recreateContainerId ? { spec, pull_image: pullImage, auth } : spec;

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify(body),
            });
            const payload = (await response.json().catch(() => ({}))) as { message?: string };
            if (!response.ok) {
                toast.error(payload.message ?? 'Docker operation failed.');
                return;
            }

            toast.success(
                recreateContainerId
                    ? `Recreated "${spec.name}" safely with rollback guard`
                    : `Created and started "${spec.name}"`,
            );
            onOpenChange(false);
            onSuccess();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Network error.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {recreateContainerId ? `Duplicate / Edit Container` : 'Run Standalone Container'}
                    </DialogTitle>
                    <DialogDescription>
                        {recreateContainerId
                            ? 'Performs a safe atomic rename & recreate with automatic rollback if startup fails.'
                            : 'Create and start a standalone Docker container directly on an online homelab server.'}
                    </DialogDescription>
                </DialogHeader>

                {recreateContainerId && isManagedByPaas ? (
                    <Alert>
                        <AlertTitle className="text-xs font-semibold">PaaS-Managed Container</AlertTitle>
                        <AlertDescription className="text-xs">
                            This container is managed by a Labstead App or Site. Direct edits here will be overwritten
                            on the next deploy.
                        </AlertDescription>
                    </Alert>
                ) : null}

                <FieldGroup>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel htmlFor="rc-server">Target Server</FieldLabel>
                            <Select
                                value={serverId}
                                onValueChange={setServerId}
                                disabled={Boolean(recreateContainerId)}
                            >
                                <SelectTrigger id="rc-server">
                                    <SelectValue placeholder="Select online server" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        {servers.map((srv) => (
                                            <SelectItem key={srv.id} value={srv.id} disabled={!srv.online}>
                                                {srv.name} ({srv.online ? 'online' : srv.status})
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rc-name">Container Name</FieldLabel>
                            <Input
                                id="rc-name"
                                placeholder="my-nginx"
                                className="font-mono text-xs"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel htmlFor="rc-image">Image</FieldLabel>
                            <Input
                                id="rc-image"
                                placeholder="nginx:alpine"
                                className="font-mono text-xs"
                                value={image}
                                onChange={(e) => setImage(e.target.value)}
                            />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rc-network">Primary Network</FieldLabel>
                            <Select value={network} onValueChange={setNetwork}>
                                <SelectTrigger id="rc-network" className="font-mono text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        {availableNetworks.map((net) => (
                                            <SelectItem key={net} value={net} className="font-mono text-xs">
                                                {net}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field>
                            <FieldLabel htmlFor="rc-restart">Restart Policy</FieldLabel>
                            <Select value={restartPolicy} onValueChange={(v) => setRestartPolicy(v as RestartPolicy)}>
                                <SelectTrigger id="rc-restart" className="font-mono text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        <SelectItem value="no">no</SelectItem>
                                        <SelectItem value="unless-stopped">unless-stopped</SelectItem>
                                        <SelectItem value="always">always</SelectItem>
                                        <SelectItem value="on-failure">on-failure</SelectItem>
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rc-mem">Memory Limit (MiB)</FieldLabel>
                            <Input
                                id="rc-mem"
                                type="number"
                                min={0}
                                placeholder="Unlimited"
                                className="font-mono text-xs"
                                value={memoryMb}
                                onChange={(e) => setMemoryMb(e.target.value)}
                            />
                        </Field>
                        <div className="flex flex-col justify-end gap-2 pb-1">
                            <Field orientation="horizontal">
                                <Switch id="rc-pull" checked={pullImage} onCheckedChange={setPullImage} />
                                <FieldLabel htmlFor="rc-pull">Pull image</FieldLabel>
                            </Field>
                            <Field orientation="horizontal">
                                <Switch id="rc-priv" checked={privileged} onCheckedChange={setPrivileged} />
                                <FieldLabel htmlFor="rc-priv">Privileged</FieldLabel>
                            </Field>
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel htmlFor="rc-ports">Published Ports (one per line)</FieldLabel>
                            <Textarea
                                id="rc-ports"
                                rows={3}
                                placeholder="8080:80/tcp"
                                className="font-mono text-xs"
                                value={portsText}
                                onChange={(e) => setPortsText(e.target.value)}
                            />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rc-mounts">Volumes / Bind Mounts</FieldLabel>
                            <Textarea
                                id="rc-mounts"
                                rows={3}
                                placeholder="my_vol:/data&#10;/host/path:/app:ro"
                                className="font-mono text-xs"
                                value={mountsText}
                                onChange={(e) => setMountsText(e.target.value)}
                            />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel htmlFor="rc-env">Environment Variables (KEY=VALUE)</FieldLabel>
                            <Textarea
                                id="rc-env"
                                rows={4}
                                placeholder="TZ=UTC&#10;APP_ENV=production"
                                className="font-mono text-xs"
                                value={envText}
                                onChange={(e) => setEnvText(e.target.value)}
                            />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rc-devices">Host Devices (optional)</FieldLabel>
                            <Textarea
                                id="rc-devices"
                                rows={4}
                                placeholder="/dev/dri:/dev/dri"
                                className="font-mono text-xs"
                                value={devicesText}
                                onChange={(e) => setDevicesText(e.target.value)}
                            />
                        </Field>
                    </div>

                    <div className="flex flex-col gap-3 rounded-md border p-3">
                        <Field orientation="horizontal">
                            <Switch id="rc-auth" checked={useRegistryAuth} onCheckedChange={setUseRegistryAuth} />
                            <FieldLabel htmlFor="rc-auth">Use ephemeral private registry credentials</FieldLabel>
                        </Field>
                        {useRegistryAuth ? (
                            <div className="grid gap-3 sm:grid-cols-3">
                                <Field>
                                    <FieldLabel htmlFor="rc-reg-srv">Registry Host</FieldLabel>
                                    <Input
                                        id="rc-reg-srv"
                                        placeholder="ghcr.io"
                                        className="font-mono text-xs"
                                        value={regServer}
                                        onChange={(e) => setRegServer(e.target.value)}
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="rc-reg-usr">Username</FieldLabel>
                                    <Input
                                        id="rc-reg-usr"
                                        className="font-mono text-xs"
                                        value={regUsername}
                                        onChange={(e) => setRegUsername(e.target.value)}
                                    />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="rc-reg-pwd">Token / Password</FieldLabel>
                                    <Input
                                        id="rc-reg-pwd"
                                        type="password"
                                        className="font-mono text-xs"
                                        value={regPassword}
                                        onChange={(e) => setRegPassword(e.target.value)}
                                    />
                                </Field>
                            </div>
                        ) : (
                            <FieldDescription>
                                Sent in memory only to Bollard for this pull—never saved to /root/.docker/config.json.
                            </FieldDescription>
                        )}
                    </div>
                </FieldGroup>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button onClick={() => void handleSubmit()} disabled={submitting}>
                        {submitting ? <RefreshCw className="animate-spin" data-icon="inline-start" /> : null}
                        {recreateContainerId ? 'Recreate Container' : 'Create & Start'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
