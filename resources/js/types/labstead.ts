export type ServerStatus = 'pending' | 'online' | 'offline' | 'error';
export type OAuthProviderKind = 'google' | 'github';

export interface UserSummary {
    id: string;
    name: string;
    email: string;
}

export interface FleetBadgeSummary {
    online_servers: number;
    total_servers: number;
}

export interface SharedPageProps {
    name?: string;
    auth?: {
        user: UserSummary | null;
    };
    fleet?: FleetBadgeSummary | null;
    status?: string | null;
    [key: string]: unknown;
}

export interface LoginOAuthProvider {
    provider: OAuthProviderKind;
    display_name: string;
    redirect_url: string;
}

export interface OAuthProviderSummary {
    provider: OAuthProviderKind;
    display_name: string;
    enabled: boolean;
    client_id: string;
    has_client_secret: boolean;
    is_ready: boolean;
    callback_url: string;
}

export interface UserSocialAccountSummary {
    id: string;
    provider: OAuthProviderKind;
    display_name: string;
    email: string | null;
    nickname: string | null;
    avatar_url: string | null;
    connected_at: string;
}

export interface GeneralSettings {
    instance_name: string;
    public_url: string;
}

export interface SshKeySummary {
    id: string;
    name: string;
    public_key: string;
    fingerprint: string;
    has_passphrase: boolean;
    servers_count: number;
    created_at: string;
}

export interface DiskMetrics {
    mount_point: string;
    filesystem: string;
    used_bytes: number;
    total_bytes: number;
}

export interface NetworkMetrics {
    rx_bytes: number;
    tx_bytes: number;
}

export interface ContainerSummary {
    total: number;
    running: number;
    paused: number;
    stopped: number;
}

export interface HostMetrics {
    cpu_usage_percent: number;
    load_avg_1m: number;
    load_avg_5m: number;
    load_avg_15m: number;
    memory_used_bytes: number;
    memory_total_bytes: number;
    swap_used_bytes: number;
    swap_total_bytes: number;
    uptime_secs: number;
    disks: DiskMetrics[];
    network: NetworkMetrics;
    containers: ContainerSummary;
}

export interface ServerSummary {
    id: string;
    name: string;
    description: string | null;
    hostname: string | null;
    ip_address: string | null;
    ssh_port: number;
    ssh_user: string;
    ssh_key_id: string | null;
    token_prefix: string;
    status: ServerStatus;
    agent_version: string | null;
    os_name: string | null;
    kernel_version: string | null;
    arch: string | null;
    cpu_cores: number | null;
    total_memory_bytes: number | null;
    docker_version: string | null;
    last_seen_at: string | null;
    latest_metrics: HostMetrics | null;
    host_vars: Record<string, unknown>;
    traefik_enabled: boolean;
    group_ids: string[];
    group_names: string[];
    created_at: string;
}

export interface InventoryGroupSummary {
    id: string;
    name: string;
    description: string | null;
    group_vars: Record<string, unknown>;
    server_ids: string[];
    server_names: string[];
    servers_count: number;
    created_at: string;
}

export interface EnrollmentSecretFlash {
    server_id: string;
    token: string;
}

export interface FleetOverviewMetrics {
    total_servers: number;
    online_servers: number;
    offline_servers: number;
    pending_servers: number;
    total_containers: number;
    running_containers: number;
    avg_cpu_percent: number;
    memory_used_bytes: number;
    memory_total_bytes: number;
}

export interface SystemdUnit {
    name: string;
    load_state: string;
    active_state: string;
    sub_state: string;
    description: string;
}

export interface ServerStatusChangedEvent {
    server_id: string;
    status: ServerStatus;
    hostname: string | null;
    agent_version: string | null;
    os_name: string | null;
    arch: string | null;
    cpu_cores: number | null;
    total_memory_bytes: number | null;
    docker_version: string | null;
    last_seen_at: string | null;
}

export interface ServerMetricsUpdatedEvent {
    server_id: string;
    last_seen_at: string;
    metrics: HostMetrics;
}

export function formatBytes(bytes: number | null | undefined): string {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / 1024 ** exponent;
    return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatUptime(secs: number | null | undefined): string {
    if (!secs || secs <= 0) return '—';
    const days = Math.floor(secs / 86400);
    const hours = Math.floor((secs % 86400) / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
}

export function getCsrfToken(): string {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}
