export type RestartPolicy = 'no' | 'always' | 'unless-stopped' | 'on-failure';
export type ContainerOp = 'start' | 'stop' | 'restart' | 'pause' | 'unpause' | 'kill' | 'remove';

export interface RegistryAuthInput {
    server_address: string;
    username: string;
    password: string;
}

export interface PortBinding {
    host_ip?: string | null;
    host_port: number;
    container_port: number;
    protocol: string;
}

export interface VolumeMount {
    source: string;
    target: string;
    read_only: boolean;
}

export interface ContainerCreateSpec {
    name: string;
    image: string;
    pull_image: boolean;
    auth?: RegistryAuthInput | null;
    cmd?: string[] | null;
    entrypoint?: string[] | null;
    env: string[];
    ports: PortBinding[];
    mounts: VolumeMount[];
    networks: string[];
    devices: string[];
    restart_policy: RestartPolicy;
    memory_limit_bytes?: number | null;
    nano_cpus?: number | null;
    privileged: boolean;
    labels: Record<string, string>;
}

export interface ContainerInfo {
    id: string;
    names: string[];
    image: string;
    state: string;
    status: string;
    created: number;
    ports: string[];
    labels: Record<string, string>;
    managed_by_paas: boolean;
    resource_type?: string | null;
    compose_project?: string | null;
    compose_service?: string | null;
}

export interface FleetContainerItem extends ContainerInfo {
    server_id: string;
    server_name: string;
}

export interface FleetServerOption {
    id: string;
    name: string;
    status: 'pending' | 'online' | 'offline' | 'error';
    online: boolean;
    error?: string | null;
    custom_networks: string[];
}

export interface ContainerNetworkEndpoint {
    name: string;
    network_id: string;
    ipv4_address?: string | null;
    aliases: string[];
}

export interface ContainerInspectDetail {
    id: string;
    name: string;
    image: string;
    state: string;
    status: string;
    created: string;
    managed_by_paas: boolean;
    resource_type?: string | null;
    compose_project?: string | null;
    compose_service?: string | null;
    spec: ContainerCreateSpec;
    networks: ContainerNetworkEndpoint[];
    raw: unknown;
}

export interface ContainerStatsSample {
    container_id: string;
    cpu_percent: number;
    memory_used_bytes: number;
    memory_limit_bytes: number;
    net_rx_bytes: number;
    net_tx_bytes: number;
    block_read_bytes: number;
    block_write_bytes: number;
}

export interface ContainerTopResult {
    titles: string[];
    processes: string[][];
}

export interface ImageInfo {
    id: string;
    repo_tags: string[];
    size_bytes: number;
    created: number;
    in_use: boolean;
}

export interface VolumeInfo {
    name: string;
    driver: string;
    mountpoint: string;
    in_use: boolean;
    attached_containers: string[];
}

export interface NetworkContainerRef {
    id: string;
    name: string;
    ipv4_address?: string | null;
}

export interface NetworkInfo {
    id: string;
    name: string;
    driver: string;
    scope: string;
    subnet?: string | null;
    gateway?: string | null;
    internal: boolean;
    attachable: boolean;
    managed_by_paas: boolean;
    system_network: boolean;
    containers: NetworkContainerRef[];
}

export interface SystemDfInfo {
    containers_count: number;
    containers_size_bytes: number;
    containers_reclaimable_bytes: number;
    images_count: number;
    images_size_bytes: number;
    images_reclaimable_bytes: number;
    volumes_count: number;
    volumes_size_bytes: number;
    volumes_reclaimable_bytes: number;
    build_cache_size_bytes: number;
    build_cache_reclaimable_bytes: number;
}

export interface PruneResult {
    containers_deleted: number;
    images_deleted: number;
    volumes_deleted: number;
    networks_deleted: number;
    space_reclaimed_bytes: number;
}

export function isControlPlaneContainer(c: { resource_type?: string | null }): boolean {
    return c.resource_type === 'control_plane';
}

export function displayContainerName(c: { names?: string[]; id: string }): string {
    return c.names?.[0]?.replace(/^\//, '') || c.id.slice(0, 12);
}

export function isSensitiveEnvKey(key: string): boolean {
    return /(SECRET|PASSWORD|TOKEN|KEY)/i.test(key);
}
