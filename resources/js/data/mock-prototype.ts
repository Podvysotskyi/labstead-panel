import type { StatusKind } from '@/components/prototype/StatusBadge';

export interface MockServer {
    id: string;
    uuid: string;
    name: string;
    description: string;
    hostname: string;
    ipAddress: string;
    sshPort: number;
    sshUser: string;
    sshKeyName: string;
    status: StatusKind;
    agentVersion: string;
    osName: string;
    kernelVersion: string;
    arch: string;
    cpuCores: number;
    totalMemoryGb: number;
    dockerVersion: string;
    uptime: string;
    lastSeen: string;
    groups: string[];
    metrics: {
        cpuPercent: number;
        memPercent: number;
        memUsedGb: number;
        diskPercent: number;
        diskUsedGb: number;
        diskTotalGb: number;
        loadAvg: string;
        netRxMbps: number;
        netTxMbps: number;
        containersRunning: number;
        containersTotal: number;
    };
    traefik: {
        enabled: boolean;
        network: string;
        version: string;
        dns01CertsActive: number;
        status: StatusKind;
    };
    tunnel: {
        enabled: boolean;
        tunnelName: string;
        tunnelId: string;
        status: StatusKind;
        ingressCount: number;
    };
}

export interface MockContainer {
    id: string;
    shortId: string;
    serverId: string;
    name: string;
    image: string;
    state: StatusKind;
    statusText: string;
    ports: string[];
    managedByPaas: boolean;
    isControlPlane?: boolean;
    project?: string;
    composeProject?: string;
    composeService?: string;
    restartPolicy?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
    cpuPercent: number;
    memMb: number;
    memLimitMb?: number;
    createdAt: string;
    network: string;
    envVars?: Array<{ key: string; value: string }>;
    mounts?: Array<{ source: string; target: string; readOnly?: boolean }>;
    devices?: string[];
    processes?: Array<{ pid: string; user: string; cpu: string; mem: string; cmd: string }>;
    logs: string[];
    inspectJson: string;
}

export interface MockImage {
    id: string;
    serverId: string;
    repoTag: string;
    sizeMb: number;
    created: string;
    inUse: boolean;
}

export interface MockVolume {
    name: string;
    serverId: string;
    driver: string;
    mountpoint: string;
    attachedTo: string[];
}

export interface MockNetworkContainer {
    id: string;
    name: string;
    ipv4: string;
    appSlug?: string;
}

export interface MockNetwork {
    id: string;
    serverId: string;
    name: string;
    driver: 'bridge' | 'host' | 'none' | 'macvlan' | 'ipvlan';
    subnet: string;
    gateway?: string;
    internal: boolean;
    attachable: boolean;
    kind: 'system' | 'ingress' | 'custom' | 'compose';
    attachedContainers: MockNetworkContainer[];
}

export interface MockAppNetworkAttachment {
    id: string;
    networkName: string;
    /** Empty array attaches all services in the app (or the single Dockerfile container). */
    targetServices: string[];
    aliases: string[];
}

export interface MockSystemdUnit {
    name: string;
    serverId: string;
    loadState: string;
    activeState: StatusKind;
    subState: string;
    description: string;
}

export interface MockInventoryGroup {
    id: string;
    name: string;
    description: string;
    serverIds: string[];
    groupVars: Record<string, string | boolean | number>;
}

export interface MockEnvVar {
    id: string;
    key: string;
    value: string;
    isSecret: boolean;
    isBuildArg: boolean;
}

export interface MockDomain {
    id: string;
    fqdn: string;
    subdomain?: string;
    zoneId?: string;
    zoneName?: string;
    targetService?: string;
    targetPort: number;
    routingMode: 'local_traefik' | 'cloudflare_tunnel';
    tlsMode: 'none' | 'dns01_acme' | 'cloudflare_edge';
}

export interface MockCloudflareZone {
    id: string;
    accountId: string;
    name: string;
    status: 'active' | 'pending';
    enabled: boolean;
    dnsRecordsManaged: number;
    dns01CertsActive: number;
}

export interface MockCloudflareAccount {
    id: string;
    name: string;
    cloudflareAccountId: string;
    acmeEmail: string;
    tokenStatus: StatusKind;
    lastSyncedAt: string;
    zones: MockCloudflareZone[];
}

export interface MockAppService {
    id: string;
    shortId: string;
    serviceName: string;
    containerName: string;
    image: string;
    state: StatusKind;
    statusText: string;
    cpuPercent: number;
    memMb: number;
    ports: string[];
    network: string;
    networks?: string[];
    runtimeLogs: string[];
    inspectJson: string;
}

export interface MockDeployment {
    id: string;
    trigger: 'manual' | 'webhook';
    status: StatusKind;
    commitSha?: string;
    commitMsg?: string;
    startedAt: string;
    duration: string;
    logs: string[];
}

export interface MockApp {
    id: string;
    slug: string;
    name: string;
    description: string;
    tags: string[];
    serverId: string;
    serverName: string;
    status: StatusKind;
    composeYaml: string;
    lastDeployAt: string;
    services: MockAppService[];
    envVars: MockEnvVar[];
    domains: MockDomain[];
    networks: MockAppNetworkAttachment[];
    deployments: MockDeployment[];
}

export type SiteFramework = 'laravel_php' | 'laravel_rust' | 'nextjs' | 'vite' | 'static';
export type SiteServiceKind = 'postgresql' | 'mysql' | 'mariadb' | 'sqlite' | 'redis' | 'rabbitmq';
export type SiteWorkerPreset = 'queue' | 'schedule' | 'horizon' | 'reverb' | 'custom';

export interface MockSiteService {
    id: string;
    kind: SiteServiceKind;
    version: string;
    enabled: boolean;
    autoWireEnv: boolean;
    databaseName?: string;
    username?: string;
    password?: string;
    volumeName: string;
    status: StatusKind;
    cpuPercent: number;
    memMb: number;
}

export interface MockSiteWorker {
    id: string;
    name: string;
    preset: SiteWorkerPreset;
    command: string;
    replicas: number;
    enabled: boolean;
    requiresService?: 'redis' | 'rabbitmq' | 'database';
    exposePort?: number;
    status: StatusKind;
    cpuPercent: number;
    memMb: number;
    logs: string[];
}

export interface MockSiteDeployment {
    id: string;
    trigger: 'manual' | 'webhook' | 'rollback';
    status: StatusKind;
    commitSha?: string;
    commitMsg?: string;
    imageRef: string;
    startedAt: string;
    duration: string;
    logs: string[];
}

export interface MockSite {
    id: string;
    slug: string;
    name: string;
    description: string;
    tags: string[];
    framework: SiteFramework;
    serverId: string;
    serverName: string;
    status: StatusKind;
    isPaused: boolean;
    repoFullName: string;
    branch: string;
    rootDirectory: string;
    dockerfilePath?: string;
    internalPort: number;
    healthcheckPath?: string;
    autoDeploy: boolean;
    lastDeployAt: string;
    runtimeConfig: {
        phpVersion?: string;
        phpExtensions?: string[];
        nodeVersion?: string;
        packageManager?: 'npm' | 'pnpm' | 'bun';
        publicDir?: string;
        buildCommand?: string;
        outputDir?: string;
        spaFallback?: boolean;
        rustBinary?: string;
    };
    deployHooks: string[];
    webMetrics: {
        containerName: string;
        image: string;
        statusText: string;
        cpuPercent: number;
        memMb: number;
        runtimeLogs: string[];
    };
    services: MockSiteService[];
    workers: MockSiteWorker[];
    envVars: Array<MockEnvVar & { managedByService?: SiteServiceKind }>;
    domains: MockDomain[];
    networks: MockAppNetworkAttachment[];
    deployments: MockSiteDeployment[];
}

export interface MockPlaybook {
    id: string;
    name: string;
    description: string;
    isBuiltin: boolean;
    cronSchedule?: string;
    lastRunStatus: StatusKind;
    lastRunAt: string;
    yaml: string;
}

export interface MockAnsibleRun {
    id: string;
    playbookId: string;
    playbookName: string;
    targetLabel: string;
    checkMode: boolean;
    status: StatusKind;
    duration: string;
    startedAt: string;
    recap: Array<{
        host: string;
        ok: number;
        changed: number;
        unreachable: number;
        failed: number;
    }>;
    output: string[];
}

export interface MockSshKey {
    id: string;
    name: string;
    algorithm: string;
    fingerprint: string;
    publicKey: string;
    attachedServers: string[];
    createdAt: string;
}

export const MOCK_SERVERS: MockServer[] = [
    {
        id: 'pve-docker-01',
        uuid: '01JH8X9K4V2M7N3P5Q8R1S0T2W',
        name: 'pve-docker-01',
        description: 'Primary Proxmox Docker VM hosting apps & media',
        hostname: 'pve-docker-01.lab.internal',
        ipAddress: '192.168.10.50',
        sshPort: 22,
        sshUser: 'root',
        sshKeyName: 'homelab-ed25519',
        status: 'online',
        agentVersion: '0.1.0',
        osName: 'Ubuntu 24.04.2 LTS',
        kernelVersion: '6.8.0-49-generic',
        arch: 'x86_64',
        cpuCores: 8,
        totalMemoryGb: 32,
        dockerVersion: '27.4.1',
        uptime: '42d 6h 14m',
        lastSeen: '2s ago',
        groups: ['docker-hosts', 'production'],
        metrics: {
            cpuPercent: 28,
            memPercent: 54,
            memUsedGb: 17.3,
            diskPercent: 42,
            diskUsedGb: 196,
            diskTotalGb: 468,
            loadAvg: '0.42 0.38 0.31',
            netRxMbps: 18.4,
            netTxMbps: 6.2,
            containersRunning: 6,
            containersTotal: 7,
        },
        traefik: {
            enabled: true,
            network: 'paas-proxy',
            version: '3.2.3',
            dns01CertsActive: 4,
            status: 'healthy',
        },
        tunnel: {
            enabled: true,
            tunnelName: 'labstead-server-pve-docker-01',
            tunnelId: '7f41e82d-91b4-4a9c-80e1-3e25f7c2a119',
            status: 'healthy',
            ingressCount: 3,
        },
    },
    {
        id: 'rpi5-edge',
        uuid: '01JH8XA2B9C4D6E8F0G1H2J3K4',
        name: 'rpi5-edge',
        description: 'Raspberry Pi 5 edge server (DNS, AdGuard, monitoring)',
        hostname: 'rpi5-edge.lab.internal',
        ipAddress: '192.168.10.12',
        sshPort: 22,
        sshUser: 'pi',
        sshKeyName: 'homelab-ed25519',
        status: 'online',
        agentVersion: '0.1.0',
        osName: 'Debian 12 (Bookworm)',
        kernelVersion: '6.6.51+rpt-rpi-2712',
        arch: 'aarch64',
        cpuCores: 4,
        totalMemoryGb: 8,
        dockerVersion: '27.4.1',
        uptime: '19d 14h 08m',
        lastSeen: '4s ago',
        groups: ['docker-hosts', 'arm64', 'edge'],
        metrics: {
            cpuPercent: 14,
            memPercent: 39,
            memUsedGb: 3.1,
            diskPercent: 31,
            diskUsedGb: 37,
            diskTotalGb: 120,
            loadAvg: '0.18 0.21 0.19',
            netRxMbps: 4.1,
            netTxMbps: 2.3,
            containersRunning: 3,
            containersTotal: 3,
        },
        traefik: {
            enabled: true,
            network: 'paas-proxy',
            version: '3.2.3',
            dns01CertsActive: 2,
            status: 'healthy',
        },
        tunnel: {
            enabled: true,
            tunnelName: 'labstead-server-rpi5-edge',
            tunnelId: '4a90d11c-22e8-4b71-90a2-9910e4a8b772',
            status: 'healthy',
            ingressCount: 1,
        },
    },
    {
        id: 'backup-nas',
        uuid: '01JH8XBF77M8N9P0Q1R2S3T4U5',
        name: 'backup-nas',
        description: 'Off-hours ZFS backup target (Wake-on-LAN)',
        hostname: 'backup-nas.lab.internal',
        ipAddress: '192.168.10.90',
        sshPort: 2222,
        sshUser: 'admin',
        sshKeyName: 'nas-backup-key',
        status: 'offline',
        agentVersion: '0.1.0',
        osName: 'Ubuntu 24.04.2 LTS',
        kernelVersion: '6.8.0-49-generic',
        arch: 'x86_64',
        cpuCores: 4,
        totalMemoryGb: 16,
        dockerVersion: '27.3.1',
        uptime: '—',
        lastSeen: '3h ago',
        groups: ['storage'],
        metrics: {
            cpuPercent: 0,
            memPercent: 0,
            memUsedGb: 0,
            diskPercent: 68,
            diskUsedGb: 8160,
            diskTotalGb: 12000,
            loadAvg: '—',
            netRxMbps: 0,
            netTxMbps: 0,
            containersRunning: 0,
            containersTotal: 2,
        },
        traefik: {
            enabled: false,
            network: 'paas-proxy',
            version: '—',
            dns01CertsActive: 0,
            status: 'inactive',
        },
        tunnel: {
            enabled: false,
            tunnelName: '—',
            tunnelId: '—',
            status: 'inactive',
            ingressCount: 0,
        },
    },
];

export const MOCK_CONTAINERS: MockContainer[] = [
    {
        id: 'a1f82e9c4012f8901234',
        shortId: 'a1f82e9c4012',
        serverId: 'pve-docker-01',
        name: 'labstead-traefik',
        image: 'traefik:v3.2',
        state: 'running',
        statusText: 'Up 18 days (healthy)',
        ports: ['0.0.0.0:80->80/tcp', '0.0.0.0:443->443/tcp'],
        managedByPaas: true,
        project: 'system-proxy',
        cpuPercent: 0.4,
        memMb: 44,
        createdAt: '18 days ago',
        network: 'paas-proxy',
        logs: [
            '2026-12-18T19:10:02Z INF Traefik version 3.2.3 built on 2026-10-14',
            '2026-12-18T19:10:03Z INF Provider docker connected (exposedByDefault=false)',
            '2026-12-18T19:10:04Z INF Loaded 4 ACME DNS-01 certificates from /letsencrypt/acme.json',
            '2026-12-18T19:38:11Z INF Router homelab-api@docker synced (Host(`api.homelab.dev`))',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'a1f82e9c4012f8901234',
                Name: '/labstead-traefik',
                Image: 'traefik:v3.2',
                Labels: {
                    'labstead.managed': 'true',
                    'labstead.resource.type': 'system_proxy',
                },
                Mounts: [
                    { Source: '/var/run/docker.sock', Destination: '/var/run/docker.sock', Mode: 'ro' },
                    { Source: 'labstead-traefik-acme', Destination: '/letsencrypt', Mode: 'rw' },
                ],
                NetworkSettings: { Networks: { 'paas-proxy': { IPAddress: '172.24.0.2' } } },
            },
            null,
            2,
        ),
    },
    {
        id: 'b92c44d10e31aa009911',
        shortId: 'b92c44d10e31',
        serverId: 'pve-docker-01',
        name: 'labstead-cloudflared',
        image: 'cloudflare/cloudflared:latest',
        state: 'running',
        statusText: 'Up 18 days',
        ports: [],
        managedByPaas: true,
        project: 'system-proxy',
        cpuPercent: 0.2,
        memMb: 28,
        createdAt: '18 days ago',
        network: 'paas-proxy',
        logs: [
            '2026-12-18T19:01:12Z INF Registered tunnel connection connIndex=0 location=ord02 protocol=quic',
            '2026-12-18T19:01:13Z INF Registered tunnel connection connIndex=1 location=atl04 protocol=quic',
            '2026-12-18T19:38:14Z INF Updated to new configuration configVersion=14',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'b92c44d10e31aa009911',
                Name: '/labstead-cloudflared',
                Image: 'cloudflare/cloudflared:latest',
                Labels: {
                    'labstead.managed': 'true',
                    'labstead.resource.type': 'system_proxy',
                },
                NetworkSettings: { Networks: { 'paas-proxy': { IPAddress: '172.24.0.3' } } },
            },
            null,
            2,
        ),
    },
    {
        id: 'c410ab77e8910099cc21',
        shortId: 'c410ab77e891',
        serverId: 'pve-docker-01',
        name: 'homelab-api-prod',
        image: 'labstead-app-api:01jh92k',
        state: 'running',
        statusText: 'Up 3 hours (healthy)',
        ports: ['8080/tcp'],
        managedByPaas: true,
        project: 'homelab-core',
        cpuPercent: 3.1,
        memMb: 92,
        createdAt: '3 hours ago',
        network: 'paas-proxy',
        logs: [
            '2026-12-18T16:40:01Z INFO homelab_api: starting Axum server on 0.0.0.0:8080',
            '2026-12-18T16:40:02Z INFO homelab_api: healthcheck GET /health -> 200 OK',
            '2026-12-18T19:41:09Z INFO request method=GET path=/api/v1/status status=200 latency_ms=2',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'c410ab77e8910099cc21',
                Name: '/homelab-api-prod',
                Image: 'labstead-app-api:01jh92k',
                Labels: {
                    'labstead.managed': 'true',
                    'labstead.resource.type': 'application',
                    'labstead.project': 'homelab-core',
                    'traefik.enable': 'true',
                    'traefik.http.routers.homelab-api.rule': 'Host(`api.homelab.dev`)',
                },
            },
            null,
            2,
        ),
    },
    {
        id: 'd831f0092aa41122bb33',
        shortId: 'd831f0092aa4',
        serverId: 'pve-docker-01',
        name: 'media-postgres',
        image: 'postgres:17-alpine',
        state: 'running',
        statusText: 'Up 14 days (healthy)',
        ports: ['5432/tcp'],
        managedByPaas: true,
        project: 'media-stack',
        cpuPercent: 1.8,
        memMb: 214,
        createdAt: '14 days ago',
        network: 'labstead-media_default',
        logs: [
            '2026-12-18 19:00:00.102 UTC [1] LOG: checkpoint starting: time',
            '2026-12-18 19:00:00.844 UTC [1] LOG: checkpoint complete: wrote 12 buffers (0.1%)',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'd831f0092aa41122bb33',
                Name: '/media-postgres',
                Image: 'postgres:17-alpine',
                Labels: { 'labstead.managed': 'true', 'labstead.resource.type': 'compose_stack' },
            },
            null,
            2,
        ),
    },
    {
        id: 'cp-web-990011223344',
        shortId: 'cp9900112233',
        serverId: 'pve-docker-01',
        name: 'labstead-web',
        image: 'ghcr.io/serg/labstead:v0.1.0',
        state: 'running',
        statusText: 'Up 14 days (healthy)',
        ports: ['127.0.0.1:8000->8000/tcp'],
        managedByPaas: true,
        isControlPlane: true,
        project: 'labstead-control-plane',
        restartPolicy: 'always',
        cpuPercent: 0.7,
        memMb: 44,
        memLimitMb: 512,
        createdAt: '14 days ago',
        network: 'paas-proxy',
        envVars: [
            { key: 'APP_NAME', value: 'Labstead' },
            { key: 'APP_ENV', value: 'production' },
            { key: 'APP_KEY', value: 'base64:P9qTRNG2ByYS4Y3W3XMGU4p++UQbnc9zhYKAhCV+f+8=' },
        ],
        mounts: [{ source: '/opt/labstead/storage', target: '/app/storage' }],
        processes: [{ pid: '1', user: 'labstead', cpu: '0.6%', mem: '44 MiB', cmd: '/app/control-plane' }],
        logs: [
            '2026-12-18T19:00:00Z INFO control_plane: listening on 0.0.0.0:8000 (SQLite WAL ready)',
            '2026-12-18T19:41:00Z INFO agent_hub: 2 servers online (pve-docker-01, rpi5-edge)',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'cp-web-990011223344',
                Name: '/labstead-web',
                Image: 'ghcr.io/serg/labstead:v0.1.0',
                Labels: { 'labstead.managed': 'true', 'labstead.resource.type': 'control_plane' },
            },
            null,
            2,
        ),
    },
    {
        id: 'e7712b10cc55ee991100',
        shortId: 'e7712b10cc55',
        serverId: 'pve-docker-01',
        name: 'jellyfin',
        image: 'ghcr.io/jellyfin/jellyfin:10.10',
        state: 'running',
        statusText: 'Up 29 days',
        ports: ['0.0.0.0:8096->8096/tcp'],
        managedByPaas: false,
        composeProject: 'media-external',
        composeService: 'jellyfin',
        restartPolicy: 'unless-stopped',
        cpuPercent: 11.4,
        memMb: 1240,
        memLimitMb: 4096,
        createdAt: '29 days ago',
        network: 'media-shared',
        envVars: [
            { key: 'TZ', value: 'America/Chicago' },
            { key: 'JELLYFIN_PublishedServerUrl', value: 'https://tv.serglab.io' },
            { key: 'JELLYFIN_API_TOKEN', value: 'jf_live_9102ab84cc71ff' },
        ],
        mounts: [
            { source: 'jellyfin_config', target: '/config' },
            { source: '/mnt/nas/media', target: '/media', readOnly: true },
        ],
        devices: ['/dev/dri:/dev/dri'],
        processes: [
            { pid: '1', user: 'root', cpu: '2.1%', mem: '640 MiB', cmd: '/jellyfin/jellyfin --datadir /config' },
            {
                pid: '482',
                user: 'root',
                cpu: '9.3%',
                mem: '600 MiB',
                cmd: '/usr/lib/jellyfin-ffmpeg/ffmpeg -vaapi_device /dev/dri/renderD128',
            },
        ],
        logs: [
            '[19:35:04] [INF] Jellyfin.Server: Hardware acceleration VAAPI initialized',
            '[19:40:12] [INF] PlaybackSession: DirectPlay stream active (LAN 192.168.10.22)',
        ],
        inspectJson: JSON.stringify(
            {
                Id: 'e7712b10cc55ee991100',
                Name: '/jellyfin',
                Image: 'ghcr.io/jellyfin/jellyfin:10.10',
                HostConfig: {
                    RestartPolicy: { Name: 'unless-stopped' },
                    Devices: [{ PathOnHost: '/dev/dri', PathInContainer: '/dev/dri' }],
                },
                Labels: {
                    'org.opencontainers.image.title': 'Jellyfin',
                    'com.docker.compose.project': 'media-external',
                    'com.docker.compose.service': 'jellyfin',
                },
            },
            null,
            2,
        ),
    },
    {
        id: 'f90211ab8844cc331200',
        shortId: 'f90211ab8844',
        serverId: 'pve-docker-01',
        name: 'homeassistant',
        image: 'ghcr.io/home-assistant/home-assistant:stable',
        state: 'running',
        statusText: 'Up 29 days',
        ports: ['host'],
        managedByPaas: false,
        restartPolicy: 'always',
        cpuPercent: 4.2,
        memMb: 618,
        memLimitMb: 2048,
        createdAt: '29 days ago',
        network: 'host',
        envVars: [
            { key: 'TZ', value: 'America/Chicago' },
            { key: 'MQTT_PASSWORD', value: 'ha_mqtt_s3cr3t' },
        ],
        mounts: [{ source: '/opt/homeassistant/config', target: '/config' }],
        processes: [
            { pid: '1', user: 'root', cpu: '4.2%', mem: '618 MiB', cmd: 'python3 -m homeassistant --config /config' },
        ],
        logs: ['2026-12-18 19:41:00 INFO (MainThread) [homeassistant.core] State updated: sensor.rack_temp=34.2'],
        inspectJson: JSON.stringify(
            {
                Id: 'f90211ab8844cc331200',
                Name: '/homeassistant',
                Image: 'ghcr.io/home-assistant/home-assistant:stable',
                HostConfig: { NetworkMode: 'host', RestartPolicy: { Name: 'always' } },
            },
            null,
            2,
        ),
    },
    {
        id: '00aa77bc9911dd22ee44',
        shortId: '00aa77bc9911',
        serverId: 'pve-docker-01',
        name: 'immich-ml-temp',
        image: 'ghcr.io/immich-app/immich-machine-learning:release',
        state: 'stopped',
        statusText: 'Exited (0) 2 days ago',
        ports: [],
        managedByPaas: false,
        cpuPercent: 0,
        memMb: 0,
        createdAt: '12 days ago',
        network: 'bridge',
        logs: ['[2026-12-16 04:12:00] Received SIGTERM, shutting down cleanly'],
        inspectJson: JSON.stringify(
            { Id: '00aa77bc9911dd22ee44', Name: '/immich-ml-temp', State: { Status: 'exited' } },
            null,
            2,
        ),
    },
    {
        id: '11bb88cc0022ee33ff55',
        shortId: '11bb88cc0022',
        serverId: 'rpi5-edge',
        name: 'adguardhome',
        image: 'adguard/adguardhome:latest',
        state: 'running',
        statusText: 'Up 19 days',
        ports: ['0.0.0.0:53->53/udp', '0.0.0.0:3000->3000/tcp'],
        managedByPaas: false,
        cpuPercent: 1.1,
        memMb: 84,
        createdAt: '19 days ago',
        network: 'bridge',
        logs: ['2026/12/18 19:40:00 [info] DNS-over-HTTPS upstream healthy (avg 14ms)'],
        inspectJson: JSON.stringify({ Id: '11bb88cc0022ee33ff55', Name: '/adguardhome' }, null, 2),
    },
];

export const MOCK_IMAGES: MockImage[] = [
    {
        id: 'sha256:9f21a4b8c102',
        serverId: 'pve-docker-01',
        repoTag: 'traefik:v3.2',
        sizeMb: 158,
        created: '3 weeks ago',
        inUse: true,
    },
    {
        id: 'sha256:44e8c019a211',
        serverId: 'pve-docker-01',
        repoTag: 'cloudflare/cloudflared:latest',
        sizeMb: 64,
        created: '2 weeks ago',
        inUse: true,
    },
    {
        id: 'sha256:c410ab77e891',
        serverId: 'pve-docker-01',
        repoTag: 'labstead-app-api:01jh92k',
        sizeMb: 42,
        created: '3 hours ago',
        inUse: true,
    },
    {
        id: 'sha256:77b21099fa01',
        serverId: 'pve-docker-01',
        repoTag: 'postgres:17-alpine',
        sizeMb: 248,
        created: '1 month ago',
        inUse: true,
    },
    {
        id: 'sha256:e100cc8821ba',
        serverId: 'pve-docker-01',
        repoTag: 'ghcr.io/jellyfin/jellyfin:10.10',
        sizeMb: 982,
        created: '1 month ago',
        inUse: true,
    },
    {
        id: 'sha256:0091deadbeef',
        serverId: 'pve-docker-01',
        repoTag: 'labstead-app-api:01jh81a',
        sizeMb: 41,
        created: '5 days ago',
        inUse: false,
    },
];

export const MOCK_VOLUMES: MockVolume[] = [
    {
        name: 'labstead-traefik-acme',
        serverId: 'pve-docker-01',
        driver: 'local',
        mountpoint: '/var/lib/docker/volumes/labstead-traefik-acme/_data',
        attachedTo: ['labstead-traefik'],
    },
    {
        name: 'media_pgdata',
        serverId: 'pve-docker-01',
        driver: 'local',
        mountpoint: '/var/lib/docker/volumes/media_pgdata/_data',
        attachedTo: ['media-postgres'],
    },
    {
        name: 'jellyfin_config',
        serverId: 'pve-docker-01',
        driver: 'local',
        mountpoint: '/var/lib/docker/volumes/jellyfin_config/_data',
        attachedTo: ['jellyfin'],
    },
    {
        name: 'old_prometheus_cache',
        serverId: 'pve-docker-01',
        driver: 'local',
        mountpoint: '/var/lib/docker/volumes/old_prometheus_cache/_data',
        attachedTo: [],
    },
];

export const MOCK_NETWORKS: MockNetwork[] = [
    {
        id: 'net-paas-01',
        serverId: 'pve-docker-01',
        name: 'paas-proxy',
        driver: 'bridge',
        subnet: '172.24.0.0/16',
        gateway: '172.24.0.1',
        internal: false,
        attachable: true,
        kind: 'ingress',
        attachedContainers: [
            { id: 'traefik-01', name: 'labstead-traefik', ipv4: '172.24.0.2' },
            { id: 'cfd-01', name: 'labstead-cloudflared', ipv4: '172.24.0.3' },
            { id: 'c410ab77e8910099cc21', name: 'labstead-homelab-api', ipv4: '172.24.0.10', appSlug: 'homelab-api' },
            {
                id: 'obs-graf-0011aa22bb33',
                name: 'labstead-observability-grafana-1',
                ipv4: '172.24.0.11',
                appSlug: 'observability-stack',
            },
        ],
    },
    {
        id: 'net-homelab-internal',
        serverId: 'pve-docker-01',
        name: 'homelab-internal',
        driver: 'bridge',
        subnet: '172.30.0.0/24',
        gateway: '172.30.0.1',
        internal: true,
        attachable: true,
        kind: 'custom',
        attachedContainers: [
            { id: 'c410ab77e8910099cc21', name: 'labstead-homelab-api', ipv4: '172.30.0.10', appSlug: 'homelab-api' },
            {
                id: 'd831f0092aa41122bb33',
                name: 'labstead-media-postgres-1',
                ipv4: '172.30.0.11',
                appSlug: 'media-services',
            },
            {
                id: 'med-red-5544aa33cc22',
                name: 'labstead-media-redis-1',
                ipv4: '172.30.0.12',
                appSlug: 'media-services',
            },
            {
                id: 'obs-prom-9988cc77dd66',
                name: 'labstead-observability-prometheus-1',
                ipv4: '172.30.0.13',
                appSlug: 'observability-stack',
            },
        ],
    },
    {
        id: 'net-media-shared',
        serverId: 'pve-docker-01',
        name: 'media-shared',
        driver: 'bridge',
        subnet: '172.31.0.0/24',
        gateway: '172.31.0.1',
        internal: false,
        attachable: true,
        kind: 'custom',
        attachedContainers: [
            {
                id: 'd831f0092aa41122bb33',
                name: 'labstead-media-postgres-1',
                ipv4: '172.31.0.10',
                appSlug: 'media-services',
            },
            { id: 'e7712b10cc55ee991100', name: 'jellyfin', ipv4: '172.31.0.20' },
        ],
    },
    {
        id: 'net-media',
        serverId: 'pve-docker-01',
        name: 'labstead-media_default',
        driver: 'bridge',
        subnet: '172.25.0.0/16',
        gateway: '172.25.0.1',
        internal: false,
        attachable: true,
        kind: 'compose',
        attachedContainers: [
            {
                id: 'd831f0092aa41122bb33',
                name: 'labstead-media-postgres-1',
                ipv4: '172.25.0.2',
                appSlug: 'media-services',
            },
            {
                id: 'med-red-5544aa33cc22',
                name: 'labstead-media-redis-1',
                ipv4: '172.25.0.3',
                appSlug: 'media-services',
            },
        ],
    },
    {
        id: 'net-bridge',
        serverId: 'pve-docker-01',
        name: 'bridge',
        driver: 'bridge',
        subnet: '172.17.0.0/16',
        gateway: '172.17.0.1',
        internal: false,
        attachable: true,
        kind: 'system',
        attachedContainers: [{ id: 'e7712b10cc55ee991100', name: 'jellyfin', ipv4: '172.17.0.2' }],
    },
    {
        id: 'net-host',
        serverId: 'pve-docker-01',
        name: 'host',
        driver: 'host',
        subnet: '—',
        internal: false,
        attachable: false,
        kind: 'system',
        attachedContainers: [{ id: 'f90211ab8844cc331200', name: 'homeassistant', ipv4: 'host' }],
    },
    {
        id: 'net-edge-internal',
        serverId: 'rpi5-edge',
        name: 'edge-internal',
        driver: 'bridge',
        subnet: '172.32.0.0/24',
        gateway: '172.32.0.1',
        internal: true,
        attachable: true,
        kind: 'custom',
        attachedContainers: [],
    },
];

export const MOCK_SYSTEMD_UNITS: MockSystemdUnit[] = [
    {
        name: 'labstead-agent.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        description: 'Labstead Server Agent',
    },
    {
        name: 'docker.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        description: 'Docker Application Container Engine',
    },
    {
        name: 'containerd.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        description: 'containerd container runtime',
    },
    {
        name: 'ssh.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        description: 'OpenBSD Secure Shell server',
    },
    {
        name: 'tailscaled.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        description: 'Tailscale server agent',
    },
    {
        name: 'unattended-upgrades.service',
        serverId: 'pve-docker-01',
        loadState: 'loaded',
        activeState: 'inactive',
        subState: 'dead',
        description: 'Unattended Upgrades Shutdown',
    },
];

export const MOCK_INVENTORY_GROUPS: MockInventoryGroup[] = [
    {
        id: 'grp-docker',
        name: 'docker-hosts',
        description: 'All servers running Docker Engine & managed Traefik',
        serverIds: ['pve-docker-01', 'rpi5-edge'],
        groupVars: { docker_log_max_size: '20m', timezone: 'America/Chicago', enable_unattended_upgrades: true },
    },
    {
        id: 'grp-edge',
        name: 'edge',
        description: 'Low-power edge & DNS/ingress servers',
        serverIds: ['rpi5-edge'],
        groupVars: { swap_disabled: true, prometheus_node_exporter_port: 9100 },
    },
    {
        id: 'grp-storage',
        name: 'storage',
        description: 'ZFS NAS and off-hours backup targets',
        serverIds: ['backup-nas'],
        groupVars: { zfs_scrub_day: 'sunday', ssh_port: 2222 },
    },
];

export const MOCK_APPS: MockApp[] = [
    {
        id: 'observability-stack',
        slug: 'observability-stack',
        name: 'observability-stack',
        description: 'Grafana dashboards and Prometheus scraping stack for homelab telemetry',
        tags: ['monitoring', 'core'],
        serverId: 'pve-docker-01',
        serverName: 'pve-docker-01',
        status: 'running',
        lastDeployAt: '6 days ago',
        composeYaml: `services:\n  grafana:\n    image: grafana/grafana-oss:11.3\n    restart: unless-stopped\n    volumes:\n      - grafana_data:/var/lib/grafana\n    environment:\n      - GF_SECURITY_ADMIN_PASSWORD=\${GRAFANA_ADMIN_PASSWORD}\n  prometheus:\n    image: prom/prometheus:v3.0\n    restart: unless-stopped\n    volumes:\n      - prom_data:/prometheus\nvolumes:\n  grafana_data:\n  prom_data:`,
        services: [
            {
                id: 'obs-graf-0011aa22bb33',
                shortId: 'obs11aa22bb3',
                serviceName: 'grafana',
                containerName: 'labstead-observability-grafana-1',
                image: 'grafana/grafana-oss:11.3',
                state: 'running',
                statusText: 'Up 6 days (healthy)',
                cpuPercent: 1.4,
                memMb: 168,
                ports: ['3000/tcp'],
                network: 'paas-proxy',
                runtimeLogs: [
                    't=2026-12-18T19:20:01Z lvl=info msg="HTTP Server Listen" address=[::]:3000',
                    't=2026-12-18T19:45:12Z lvl=info msg="Querying datasource Prometheus" orgId=1 userId=1',
                    't=2026-12-18T20:10:04Z lvl=info msg="Alert rule evaluation complete" rules=6 firing=0',
                ],
                inspectJson: JSON.stringify(
                    {
                        Id: 'obs-graf-0011aa22bb33',
                        Name: '/labstead-observability-grafana-1',
                        Image: 'grafana/grafana-oss:11.3',
                        Labels: {
                            'labstead.managed': 'true',
                            'labstead.resource.type': 'app',
                            'labstead.app.slug': 'observability-stack',
                            'labstead.app.service': 'grafana',
                            'traefik.enable': 'true',
                        },
                    },
                    null,
                    2,
                ),
            },
            {
                id: 'obs-prom-9988cc77dd66',
                shortId: 'obs9988cc77d',
                serviceName: 'prometheus',
                containerName: 'labstead-observability-prometheus-1',
                image: 'prom/prometheus:v3.0',
                state: 'running',
                statusText: 'Up 6 days',
                cpuPercent: 2.3,
                memMb: 312,
                ports: ['9090/tcp'],
                network: 'labstead-observability_default',
                networks: ['labstead-observability_default', 'homelab-internal'],
                runtimeLogs: [
                    'ts=2026-12-18T19:00:00Z level=info component=tsdb msg="Compacting head block" duration=412ms',
                    'ts=2026-12-18T19:30:00Z level=info component=scrape msg="Scraped 5 targets (pve-docker-01, rpi5-edge, homelab-api)"',
                    'ts=2026-12-18T20:00:00Z level=info component=tsdb msg="WAL checkpoint complete" index=184',
                ],
                inspectJson: JSON.stringify(
                    {
                        Id: 'obs-prom-9988cc77dd66',
                        Name: '/labstead-observability-prometheus-1',
                        Image: 'prom/prometheus:v3.0',
                        Labels: {
                            'labstead.managed': 'true',
                            'labstead.resource.type': 'app',
                            'labstead.app.slug': 'observability-stack',
                            'labstead.app.service': 'prometheus',
                        },
                    },
                    null,
                    2,
                ),
            },
        ],
        envVars: [
            {
                id: 'ev-5',
                key: 'GRAFANA_ADMIN_PASSWORD',
                value: 'homelab-super-secret-99',
                isSecret: true,
                isBuildArg: false,
            },
            { id: 'ev-6', key: 'PROMETHEUS_RETENTION', value: '30d', isSecret: false, isBuildArg: false },
        ],
        domains: [
            {
                id: 'dom-3',
                fqdn: 'grafana.serglab.io',
                subdomain: 'grafana',
                zoneId: 'zone-serglab-io',
                zoneName: 'serglab.io',
                targetService: 'grafana',
                targetPort: 3000,
                routingMode: 'local_traefik',
                tlsMode: 'dns01_acme',
            },
        ],
        networks: [
            {
                id: 'an-2',
                networkName: 'homelab-internal',
                targetServices: ['prometheus'],
                aliases: ['metrics.internal'],
            },
        ],
        deployments: [
            {
                id: 'dep-098',
                trigger: 'manual',
                status: 'succeeded',
                startedAt: '6 days ago',
                duration: '12s',
                logs: [
                    '[2026-12-12 09:14:02] Writing docker-compose.yml & docker-compose.labstead.override.yml',
                    '[2026-12-12 09:14:02] Injecting paas-proxy network + Traefik labels onto service "grafana"',
                    '[2026-12-12 09:14:06] Container labstead-observability-grafana-1  Started',
                    '[2026-12-12 09:14:06] Container labstead-observability-prometheus-1  Started',
                ],
            },
        ],
    },
    {
        id: 'media-services',
        slug: 'media-services',
        name: 'media-services',
        description: 'Shared Postgres 17 & Redis 7 Compose stack for Immich and media tools',
        tags: ['media', 'database'],
        serverId: 'pve-docker-01',
        serverName: 'pve-docker-01',
        status: 'running',
        lastDeployAt: '14 days ago',
        composeYaml: `services:\n  postgres:\n    image: postgres:17-alpine\n    restart: unless-stopped\n    environment:\n      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}\n    volumes:\n      - media_pgdata:/var/lib/postgresql/data\n  redis:\n    image: redis:7-alpine\n    restart: unless-stopped\nvolumes:\n  media_pgdata:`,
        services: [
            {
                id: 'd831f0092aa41122bb33',
                shortId: 'd831f0092aa4',
                serviceName: 'postgres',
                containerName: 'labstead-media-postgres-1',
                image: 'postgres:17-alpine',
                state: 'running',
                statusText: 'Up 14 days (healthy)',
                cpuPercent: 1.8,
                memMb: 214,
                ports: ['5432/tcp'],
                network: 'labstead-media_default',
                networks: ['labstead-media_default', 'homelab-internal', 'media-shared'],
                runtimeLogs: [
                    '2026-12-18 19:00:00.102 UTC [1] LOG: checkpoint starting: time',
                    '2026-12-18 19:00:00.844 UTC [1] LOG: checkpoint complete: wrote 12 buffers (0.1%)',
                ],
                inspectJson: JSON.stringify(
                    {
                        Id: 'd831f0092aa41122bb33',
                        Name: '/labstead-media-postgres-1',
                        Image: 'postgres:17-alpine',
                        Labels: {
                            'labstead.managed': 'true',
                            'labstead.resource.type': 'app',
                            'labstead.app.slug': 'media-services',
                            'labstead.app.service': 'postgres',
                        },
                    },
                    null,
                    2,
                ),
            },
            {
                id: 'med-red-5544aa33cc22',
                shortId: 'med5544aa33c',
                serviceName: 'redis',
                containerName: 'labstead-media-redis-1',
                image: 'redis:7-alpine',
                state: 'running',
                statusText: 'Up 14 days',
                cpuPercent: 0.3,
                memMb: 36,
                ports: ['6379/tcp'],
                network: 'labstead-media_default',
                networks: ['labstead-media_default', 'homelab-internal'],
                runtimeLogs: [
                    '1:M 18 Dec 2026 19:15:00.011 * 100 changes in 300 seconds. Saving...',
                    '1:M 18 Dec 2026 19:15:00.094 * Background saving terminated with success',
                ],
                inspectJson: JSON.stringify(
                    {
                        Id: 'med-red-5544aa33cc22',
                        Name: '/labstead-media-redis-1',
                        Image: 'redis:7-alpine',
                        Labels: {
                            'labstead.managed': 'true',
                            'labstead.resource.type': 'app',
                            'labstead.app.slug': 'media-services',
                            'labstead.app.service': 'redis',
                        },
                    },
                    null,
                    2,
                ),
            },
        ],
        envVars: [
            {
                id: 'ev-7',
                key: 'POSTGRES_PASSWORD',
                value: 'pg-media-pass-2026',
                isSecret: true,
                isBuildArg: false,
            },
        ],
        domains: [],
        networks: [
            {
                id: 'an-3',
                networkName: 'homelab-internal',
                targetServices: [],
                aliases: ['media-postgres'],
            },
            {
                id: 'an-4',
                networkName: 'media-shared',
                targetServices: ['postgres'],
                aliases: ['db.media'],
            },
        ],
        deployments: [
            {
                id: 'dep-081',
                trigger: 'manual',
                status: 'succeeded',
                startedAt: '14 days ago',
                duration: '9s',
                logs: [
                    '[2026-12-04 21:05:11] Writing docker-compose.yml & docker-compose.labstead.override.yml',
                    '[2026-12-04 21:05:16] docker compose up -d --remove-orphans succeeded',
                ],
            },
        ],
    },
    {
        id: 'vaultwarden',
        slug: 'vaultwarden',
        name: 'vaultwarden',
        description: 'Self-hosted Bitwarden-compatible password manager running on edge ARM64 node',
        tags: ['security', 'core'],
        serverId: 'rpi5-edge',
        serverName: 'rpi5-edge',
        status: 'running',
        lastDeployAt: '9 days ago',
        composeYaml: `services:\n  vaultwarden:\n    image: vaultwarden/server:latest\n    restart: unless-stopped\n    environment:\n      SIGNUPS_ALLOWED: "false"\n      ADMIN_TOKEN: \${VAULTWARDEN_ADMIN_TOKEN}\n    volumes:\n      - vw_data:/data\nvolumes:\n  vw_data:`,
        services: [
            {
                id: 'vw-srv-7711bb22ee44',
                shortId: 'vw7711bb22ee',
                serviceName: 'vaultwarden',
                containerName: 'labstead-vaultwarden-1',
                image: 'vaultwarden/server:latest',
                state: 'running',
                statusText: 'Up 9 days (healthy)',
                cpuPercent: 0.4,
                memMb: 48,
                ports: ['80/tcp'],
                network: 'paas-proxy',
                runtimeLogs: [
                    '[2026-12-18 14:12:01][rocket::launch][INFO] Rocket has launched from http://0.0.0.0:80',
                    '[2026-12-18 19:52:40][vaultwarden::api::core][INFO] Syncing vault for user admin@homelab.dev',
                ],
                inspectJson: JSON.stringify(
                    {
                        Id: 'vw-srv-7711bb22ee44',
                        Name: '/labstead-vaultwarden-1',
                        Image: 'vaultwarden/server:latest',
                        Labels: {
                            'labstead.managed': 'true',
                            'labstead.resource.type': 'app',
                            'labstead.app.slug': 'vaultwarden',
                            'labstead.app.service': 'vaultwarden',
                            'traefik.enable': 'true',
                        },
                    },
                    null,
                    2,
                ),
            },
        ],
        envVars: [
            {
                id: 'ev-vw-1',
                key: 'VAULTWARDEN_ADMIN_TOKEN',
                value: '$argon2id$v=19$m=65540,t=3,p=4$homelab-vault-token',
                isSecret: true,
                isBuildArg: false,
            },
        ],
        domains: [
            {
                id: 'dom-vw-1',
                fqdn: 'vault.serglab.io',
                subdomain: 'vault',
                zoneId: 'zone-serglab-io',
                zoneName: 'serglab.io',
                targetService: 'vaultwarden',
                targetPort: 80,
                routingMode: 'local_traefik',
                tlsMode: 'dns01_acme',
            },
        ],
        networks: [],
        deployments: [
            {
                id: 'dep-vw-01',
                trigger: 'manual',
                status: 'succeeded',
                startedAt: '9 days ago',
                duration: '7s',
                logs: [
                    '[2026-12-10 11:20:01] Writing docker-compose.yml & docker-compose.labstead.override.yml',
                    '[2026-12-10 11:20:08] Container labstead-vaultwarden-1 Started (healthy)',
                ],
            },
        ],
    },
];

export const MOCK_SITES: MockSite[] = [
    {
        id: 'acme-store',
        slug: 'acme-store',
        name: 'acme-store',
        description:
            'Laravel 12 e-commerce storefront with isolated PostgreSQL, Redis, RabbitMQ, and Horizon/Reverb workers',
        tags: ['laravel', 'production'],
        framework: 'laravel_php',
        serverId: 'pve-docker-01',
        serverName: 'pve-docker-01',
        status: 'running',
        isPaused: false,
        repoFullName: 'serg/acme-store',
        branch: 'main',
        rootDirectory: '.',
        internalPort: 8080,
        healthcheckPath: '/up',
        autoDeploy: true,
        lastDeployAt: '42 minutes ago',
        runtimeConfig: {
            phpVersion: '8.4',
            phpExtensions: ['pdo_pgsql', 'redis', 'bcmath', 'intl', 'pcntl'],
            nodeVersion: '22',
            packageManager: 'npm',
            publicDir: 'public',
            buildCommand: 'npm ci && npm run build',
        },
        deployHooks: ['php artisan migrate --force', 'php artisan storage:link', 'php artisan optimize'],
        webMetrics: {
            containerName: 'labstead-site-acme-store-web',
            image: 'registry.serglab.io/sites/acme-store:sdep-204',
            statusText: 'Up 42m (healthy)',
            cpuPercent: 2.4,
            memMb: 184,
            runtimeLogs: [
                '2026-12-19T10:18:12Z [nginx] GET / 200 18ms',
                '2026-12-19T10:21:04Z [php-fpm] POST /checkout 201 64ms (dispatched ProcessOrderJob)',
                '2026-12-19T10:49:30Z [nginx] GET /up 200 2ms',
            ],
        },
        services: [
            {
                id: 'ss-acme-pg',
                kind: 'postgresql',
                version: '17-alpine',
                enabled: true,
                autoWireEnv: true,
                databaseName: 'acme_store',
                username: 'acme',
                password: 'pg-acme-8xK2vL9qR4mN',
                volumeName: 'labstead-site-acme-store-db',
                status: 'running',
                cpuPercent: 1.1,
                memMb: 128,
            },
            {
                id: 'ss-acme-redis',
                kind: 'redis',
                version: '7-alpine',
                enabled: true,
                autoWireEnv: true,
                password: 'rd-acme-4pW7zA1cE5gJ',
                volumeName: 'labstead-site-acme-store-redis',
                status: 'running',
                cpuPercent: 0.3,
                memMb: 34,
            },
            {
                id: 'ss-acme-rabbit',
                kind: 'rabbitmq',
                version: '4-management-alpine',
                enabled: true,
                autoWireEnv: true,
                username: 'acme',
                password: 'rmq-acme-9bM3qT6vX8yZ',
                volumeName: 'labstead-site-acme-store-rabbitmq',
                status: 'running',
                cpuPercent: 0.9,
                memMb: 146,
            },
        ],
        workers: [
            {
                id: 'sw-acme-queue',
                name: 'queue',
                preset: 'queue',
                command: 'php artisan queue:work --queue=high,default --tries=3 --timeout=120',
                replicas: 2,
                enabled: true,
                requiresService: 'redis',
                status: 'running',
                cpuPercent: 0.8,
                memMb: 72,
                logs: [
                    '2026-12-19 10:21:05 App\\Jobs\\ProcessOrderJob .......... RUNNING',
                    '2026-12-19 10:21:05 App\\Jobs\\ProcessOrderJob ..... 142ms DONE',
                    '2026-12-19 10:21:06 App\\Jobs\\SendReceiptMail .......... RUNNING',
                    '2026-12-19 10:21:06 App\\Jobs\\SendReceiptMail ...... 98ms DONE',
                ],
            },
            {
                id: 'sw-acme-schedule',
                name: 'schedule',
                preset: 'schedule',
                command: 'php artisan schedule:work',
                replicas: 1,
                enabled: true,
                status: 'running',
                cpuPercent: 0.1,
                memMb: 44,
                logs: [
                    '2026-12-19 10:00:00 Running [artisan model:prune] ........ DONE',
                    '2026-12-19 10:30:00 Running [artisan cache:prune-stale-tags] DONE',
                ],
            },
            {
                id: 'sw-acme-horizon',
                name: 'horizon',
                preset: 'horizon',
                command: 'php artisan horizon',
                replicas: 1,
                enabled: false,
                requiresService: 'redis',
                status: 'stopped',
                cpuPercent: 0,
                memMb: 0,
                logs: ['Horizon worker is stopped. Enable to replace standard queue:work.'],
            },
            {
                id: 'sw-acme-reverb',
                name: 'reverb',
                preset: 'reverb',
                command: 'php artisan reverb:start --host=0.0.0.0 --port=8081',
                replicas: 1,
                enabled: true,
                requiresService: 'redis',
                exposePort: 8081,
                status: 'running',
                cpuPercent: 0.4,
                memMb: 58,
                logs: ['INFO Starting Reverb server on 0.0.0.0:8081', 'INFO Active connections: 14'],
            },
        ],
        envVars: [
            { id: 'sev-1', key: 'APP_ENV', value: 'production', isSecret: false, isBuildArg: false },
            {
                id: 'sev-2',
                key: 'APP_KEY',
                value: 'base64:9kL2xP8vQ0mR4sT6uW8yZ1aC3eG5iK7m',
                isSecret: true,
                isBuildArg: false,
            },
            {
                id: 'sev-3',
                key: 'DB_CONNECTION',
                value: 'pgsql',
                isSecret: false,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
            {
                id: 'sev-4',
                key: 'DB_HOST',
                value: 'db',
                isSecret: false,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
            {
                id: 'sev-5',
                key: 'DB_DATABASE',
                value: 'acme_store',
                isSecret: false,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
            {
                id: 'sev-6',
                key: 'DB_PASSWORD',
                value: 'pg-acme-8xK2vL9qR4mN',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
            {
                id: 'sev-7',
                key: 'REDIS_HOST',
                value: 'redis',
                isSecret: false,
                isBuildArg: false,
                managedByService: 'redis',
            },
            {
                id: 'sev-8',
                key: 'REDIS_PASSWORD',
                value: 'rd-acme-4pW7zA1cE5gJ',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'redis',
            },
            {
                id: 'sev-9',
                key: 'RABBITMQ_HOST',
                value: 'rabbitmq',
                isSecret: false,
                isBuildArg: false,
                managedByService: 'rabbitmq',
            },
            {
                id: 'sev-10',
                key: 'AMQP_URL',
                value: 'amqp://acme:rmq-acme-9bM3qT6vX8yZ@rabbitmq:5672/',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'rabbitmq',
            },
        ],
        domains: [
            {
                id: 'sdom-1',
                fqdn: 'shop.homelab.dev',
                subdomain: 'shop',
                zoneId: 'zone-homelab-dev',
                zoneName: 'homelab.dev',
                targetService: 'web',
                targetPort: 8080,
                routingMode: 'cloudflare_tunnel',
                tlsMode: 'cloudflare_edge',
            },
            {
                id: 'sdom-2',
                fqdn: 'ws.shop.homelab.dev',
                subdomain: 'ws.shop',
                zoneId: 'zone-homelab-dev',
                zoneName: 'homelab.dev',
                targetService: 'reverb',
                targetPort: 8081,
                routingMode: 'cloudflare_tunnel',
                tlsMode: 'cloudflare_edge',
            },
        ],
        networks: [],
        deployments: [
            {
                id: 'sdep-204',
                trigger: 'webhook',
                status: 'succeeded',
                commitSha: 'e91b40a',
                commitMsg: 'feat: add RabbitMQ order fulfillment notifications',
                imageRef: 'registry.serglab.io/sites/acme-store:sdep-204',
                startedAt: '42 minutes ago',
                duration: '58s',
                logs: [
                    '[10:17:14] Cloned serg/acme-store@main (commit e91b40a)',
                    '[10:17:16] Generated Laravel PHP 8.4 + Node 22 multi-stage Dockerfile',
                    '[10:17:44] Built image registry.serglab.io/sites/acme-store:sdep-204',
                    '[10:17:52] Reconciled isolated network labstead-site-acme-store (db, redis, rabbitmq healthy)',
                    '[10:17:58] Hook [1/3]: php artisan migrate --force -> Nothing to migrate',
                    '[10:18:01] Hook [2/3]: php artisan storage:link -> linked',
                    '[10:18:04] Hook [3/3]: php artisan optimize -> cached',
                    '[10:18:09] Health probe GET /up -> 200 OK (11ms)',
                    '[10:18:12] Restarted workers: queue (x2), schedule, reverb',
                ],
            },
            {
                id: 'sdep-203',
                trigger: 'manual',
                status: 'succeeded',
                commitSha: 'c42f119',
                commitMsg: 'fix: tighten checkout rate limiter',
                imageRef: 'registry.serglab.io/sites/acme-store:sdep-203',
                startedAt: '2 days ago',
                duration: '54s',
                logs: [
                    '[2026-12-17 18:10:01] Built image registry.serglab.io/sites/acme-store:sdep-203',
                    '[2026-12-17 18:10:55] Rollout complete (200 OK on /up)',
                ],
            },
        ],
    },
    {
        id: 'homelab-api',
        slug: 'homelab-api',
        name: 'homelab-api',
        description: 'Laravel Rust API & webhook broker running with isolated PostgreSQL 17 and Redis 7',
        tags: ['rust', 'core'],
        framework: 'laravel_rust',
        serverId: 'pve-docker-01',
        serverName: 'pve-docker-01',
        status: 'running',
        isPaused: false,
        repoFullName: 'serg/homelab-api',
        branch: 'main',
        rootDirectory: '.',
        dockerfilePath: 'Dockerfile',
        internalPort: 8000,
        healthcheckPath: '/up',
        autoDeploy: true,
        lastDeployAt: '3 hours ago',
        runtimeConfig: {
            nodeVersion: '22',
            packageManager: 'npm',
            rustBinary: 'homelab-api',
        },
        deployHooks: ['./homelab-api migrate'],
        webMetrics: {
            containerName: 'labstead-site-homelab-api-web',
            image: 'registry.serglab.io/sites/homelab-api:sdep-104',
            statusText: 'Up 3 hours (healthy)',
            cpuPercent: 1.9,
            memMb: 64,
            runtimeLogs: [
                '2026-12-19T08:00:01Z INFO homelab_api: listening on 0.0.0.0:8000',
                '2026-12-19T10:14:22Z INFO request method=GET path=/api/v1/status status=200 latency_ms=1',
            ],
        },
        services: [
            {
                id: 'ss-api-pg',
                kind: 'postgresql',
                version: '17-alpine',
                enabled: true,
                autoWireEnv: true,
                databaseName: 'homelab_api',
                username: 'api',
                password: 'pg-api-7vN2mK4xQ9sW',
                volumeName: 'labstead-site-homelab-api-db',
                status: 'running',
                cpuPercent: 0.7,
                memMb: 96,
            },
            {
                id: 'ss-api-redis',
                kind: 'redis',
                version: '7-alpine',
                enabled: true,
                autoWireEnv: true,
                password: 'rd-api-2cF8hL5pR1tY',
                volumeName: 'labstead-site-homelab-api-redis',
                status: 'running',
                cpuPercent: 0.2,
                memMb: 28,
            },
        ],
        workers: [
            {
                id: 'sw-api-queue',
                name: 'queue',
                preset: 'queue',
                command: './homelab-api queue:work',
                replicas: 1,
                enabled: true,
                requiresService: 'database',
                status: 'running',
                cpuPercent: 0.3,
                memMb: 32,
                logs: ['INFO queue worker connected, waiting for jobs...'],
            },
            {
                id: 'sw-api-schedule',
                name: 'schedule',
                preset: 'schedule',
                command: './homelab-api schedule:work',
                replicas: 1,
                enabled: true,
                status: 'running',
                cpuPercent: 0.1,
                memMb: 24,
                logs: ['INFO scheduler tick complete (0 due tasks)'],
            },
        ],
        envVars: [
            { id: 'sev-api-1', key: 'RUST_LOG', value: 'info,homelab_api=debug', isSecret: false, isBuildArg: false },
            {
                id: 'sev-api-2',
                key: 'DATABASE_URL',
                value: 'postgres://api:pg-api-7vN2mK4xQ9sW@db:5432/homelab_api',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
            {
                id: 'sev-api-3',
                key: 'REDIS_URL',
                value: 'redis://:rd-api-2cF8hL5pR1tY@redis:6379/0',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'redis',
            },
        ],
        domains: [
            {
                id: 'sdom-api-1',
                fqdn: 'api.homelab.dev',
                subdomain: 'api',
                zoneId: 'zone-homelab-dev',
                zoneName: 'homelab.dev',
                targetService: 'web',
                targetPort: 8000,
                routingMode: 'cloudflare_tunnel',
                tlsMode: 'cloudflare_edge',
            },
            {
                id: 'sdom-api-2',
                fqdn: 'api.lab.serglab.io',
                subdomain: 'api.lab',
                zoneId: 'zone-serglab-io',
                zoneName: 'serglab.io',
                targetService: 'web',
                targetPort: 8000,
                routingMode: 'local_traefik',
                tlsMode: 'dns01_acme',
            },
        ],
        networks: [
            {
                id: 'sn-api-1',
                networkName: 'homelab-internal',
                targetServices: [],
                aliases: ['homelab-api', 'api.internal'],
            },
        ],
        deployments: [
            {
                id: 'sdep-104',
                trigger: 'webhook',
                status: 'succeeded',
                commitSha: 'a83c19f',
                commitMsg: 'feat: expose prometheus metrics endpoint',
                imageRef: 'registry.serglab.io/sites/homelab-api:sdep-104',
                startedAt: '3 hours ago',
                duration: '1m 14s',
                logs: [
                    '[07:58:44] Minting short-lived GitHub App installation token for serg/homelab-api',
                    '[07:58:47] [agent] Cloning serg/homelab-api@main (commit a83c19f)...',
                    '[07:59:28] [docker] RUN cargo build --release',
                    '[07:59:52] [docker] Exporting image registry.serglab.io/sites/homelab-api:sdep-104',
                    '[07:59:56] [agent] Hook [1/1]: ./homelab-api migrate -> up to date',
                    '[07:59:58] [agent] Health probe GET /up -> 200 OK (4ms)',
                ],
            },
        ],
    },
    {
        id: 'family-portal',
        slug: 'family-portal',
        name: 'family-portal',
        description: 'Next.js 15 family dashboard and recipe planner deployed on edge Raspberry Pi 5',
        tags: ['nextjs', 'edge'],
        framework: 'nextjs',
        serverId: 'rpi5-edge',
        serverName: 'rpi5-edge',
        status: 'running',
        isPaused: false,
        repoFullName: 'serg/family-portal',
        branch: 'main',
        rootDirectory: '.',
        internalPort: 3000,
        healthcheckPath: '/api/health',
        autoDeploy: true,
        lastDeployAt: '1 day ago',
        runtimeConfig: {
            nodeVersion: '22',
            packageManager: 'pnpm',
            buildCommand: 'pnpm build',
        },
        deployHooks: [],
        webMetrics: {
            containerName: 'labstead-site-family-portal-web',
            image: 'labstead-site-family-portal:sdep-052',
            statusText: 'Up 1 day (healthy)',
            cpuPercent: 1.2,
            memMb: 118,
            runtimeLogs: ['▲ Next.js 15.2.0 — Local: http://0.0.0.0:3000', '✓ Ready in 284ms'],
        },
        services: [
            {
                id: 'ss-fam-pg',
                kind: 'postgresql',
                version: '17-alpine',
                enabled: true,
                autoWireEnv: true,
                databaseName: 'family_portal',
                username: 'portal',
                password: 'pg-fam-5kR9wM3tZ1bX',
                volumeName: 'labstead-site-family-portal-db',
                status: 'running',
                cpuPercent: 0.4,
                memMb: 82,
            },
        ],
        workers: [],
        envVars: [
            { id: 'sev-fam-1', key: 'NODE_ENV', value: 'production', isSecret: false, isBuildArg: false },
            {
                id: 'sev-fam-2',
                key: 'DATABASE_URL',
                value: 'postgres://portal:pg-fam-5kR9wM3tZ1bX@db:5432/family_portal',
                isSecret: true,
                isBuildArg: false,
                managedByService: 'postgresql',
            },
        ],
        domains: [
            {
                id: 'sdom-fam-1',
                fqdn: 'home.myfamily.org',
                subdomain: 'home',
                zoneId: 'zone-family-org',
                zoneName: 'myfamily.org',
                targetService: 'web',
                targetPort: 3000,
                routingMode: 'cloudflare_tunnel',
                tlsMode: 'cloudflare_edge',
            },
        ],
        networks: [],
        deployments: [
            {
                id: 'sdep-052',
                trigger: 'webhook',
                status: 'succeeded',
                commitSha: '91ab02d',
                commitMsg: 'feat: weekly meal calendar sync',
                imageRef: 'labstead-site-family-portal:sdep-052',
                startedAt: '1 day ago',
                duration: '41s',
                logs: [
                    '[2026-12-18 09:00:11] Cloned serg/family-portal@main',
                    '[2026-12-18 09:00:46] Built Next.js standalone image (Node 22 + pnpm)',
                    '[2026-12-18 09:00:52] Health probe GET /api/health -> 200 OK',
                ],
            },
        ],
    },
    {
        id: 'status-board',
        slug: 'status-board',
        name: 'status-board',
        description: 'Vite + React status page served via isolated nginx:alpine SPA container on rpi5-edge',
        tags: ['vite', 'frontend'],
        framework: 'vite',
        serverId: 'rpi5-edge',
        serverName: 'rpi5-edge',
        status: 'running',
        isPaused: false,
        repoFullName: 'serg/status-board',
        branch: 'main',
        rootDirectory: '.',
        internalPort: 80,
        autoDeploy: true,
        lastDeployAt: '5 days ago',
        runtimeConfig: {
            nodeVersion: '22',
            packageManager: 'npm',
            buildCommand: 'npm run build',
            outputDir: 'dist',
            spaFallback: true,
        },
        deployHooks: [],
        webMetrics: {
            containerName: 'labstead-site-status-board-web',
            image: 'labstead-site-status-board:sdep-019',
            statusText: 'Up 5 days',
            cpuPercent: 0.1,
            memMb: 12,
            runtimeLogs: ['2026-12-19T10:10:00Z [nginx] GET / 200 1ms'],
        },
        services: [],
        workers: [],
        envVars: [
            {
                id: 'sev-sb-1',
                key: 'VITE_STATUS_API',
                value: 'https://api.homelab.dev',
                isSecret: false,
                isBuildArg: true,
            },
        ],
        domains: [
            {
                id: 'sdom-sb-1',
                fqdn: 'status.homelab.dev',
                subdomain: 'status',
                zoneId: 'zone-homelab-dev',
                zoneName: 'homelab.dev',
                targetService: 'web',
                targetPort: 80,
                routingMode: 'cloudflare_tunnel',
                tlsMode: 'cloudflare_edge',
            },
        ],
        networks: [],
        deployments: [
            {
                id: 'sdep-019',
                trigger: 'manual',
                status: 'succeeded',
                commitSha: '77c10e4',
                commitMsg: 'chore: update dark mode palette',
                imageRef: 'labstead-site-status-board:sdep-019',
                startedAt: '5 days ago',
                duration: '19s',
                logs: [
                    '[2026-12-14 14:22:01] Built Vite bundle (dist/) -> nginx:alpine with SPA try_files',
                    '[2026-12-14 14:22:20] Deployed labstead-site-status-board-web',
                ],
            },
        ],
    },
    {
        id: 'docs-landing',
        slug: 'docs-landing',
        name: 'docs-landing',
        description: 'Static HTML/CSS homelab handbook & network diagram reference (paused to save resources)',
        tags: ['static', 'docs'],
        framework: 'static',
        serverId: 'pve-docker-01',
        serverName: 'pve-docker-01',
        status: 'paused',
        isPaused: true,
        repoFullName: 'serg/docs-landing',
        branch: 'main',
        rootDirectory: '.',
        internalPort: 80,
        autoDeploy: true,
        lastDeployAt: '12 days ago',
        runtimeConfig: {
            publicDir: 'public',
            spaFallback: false,
        },
        deployHooks: [],
        webMetrics: {
            containerName: 'labstead-site-docs-landing-web',
            image: 'labstead-site-docs-landing:sdep-008',
            statusText: 'Paused (503 Maintenance)',
            cpuPercent: 0,
            memMb: 0,
            runtimeLogs: ['[paused] Web container stopped; Traefik serving 503 Maintenance page.'],
        },
        services: [],
        workers: [],
        envVars: [],
        domains: [
            {
                id: 'sdom-doc-1',
                fqdn: 'docs.serglab.io',
                subdomain: 'docs',
                zoneId: 'zone-serglab-io',
                zoneName: 'serglab.io',
                targetService: 'web',
                targetPort: 80,
                routingMode: 'local_traefik',
                tlsMode: 'dns01_acme',
            },
        ],
        networks: [],
        deployments: [
            {
                id: 'sdep-008',
                trigger: 'webhook',
                status: 'succeeded',
                commitSha: '11d49ab',
                commitMsg: 'docs: add Proxmox VLAN diagram',
                imageRef: 'labstead-site-docs-landing:sdep-008',
                startedAt: '12 days ago',
                duration: '8s',
                logs: ['[2026-12-07 16:04:09] Packaged static public/ into nginx:alpine'],
            },
        ],
    },
];

export const MOCK_PLAYBOOKS: MockPlaybook[] = [
    {
        id: 'pb-bootstrap',
        name: 'Bootstrap Homelab Server',
        description:
            'Built-in playbook: installs Docker Engine, Compose plugin, and enrolls labstead-agent systemd service.',
        isBuiltin: true,
        lastRunStatus: 'succeeded',
        lastRunAt: '18 days ago',
        yaml: `- name: Bootstrap Homelab Server\n  hosts: all\n  become: true\n  tasks:\n    - name: Install Docker prerequisites\n      ansible.builtin.apt:\n        name: [ca-certificates, curl, gnupg]\n        update_cache: true\n    - name: Install Docker Engine & Compose plugin\n      ansible.builtin.apt:\n        name: [docker-ce, docker-ce-cli, containerd.io, docker-compose-plugin]\n    - name: Install labstead-agent systemd unit\n      ansible.builtin.template:\n        src: labstead-agent.service.j2\n        dest: /etc/systemd/system/labstead-agent.service\n        mode: '0644'\n    - name: Enable and start labstead-agent\n      ansible.builtin.systemd:\n        name: labstead-agent\n        enabled: true\n        state: started`,
    },
    {
        id: 'pb-apt-upgrade',
        name: 'Security Updates & Reboot Check',
        description: 'Applies unattended security patches across Debian/Ubuntu hosts and flags servers needing reboot.',
        isBuiltin: false,
        cronSchedule: '0 4 * * 0',
        lastRunStatus: 'succeeded',
        lastRunAt: '2 days ago',
        yaml: `- name: Homelab Security Patching\n  hosts: all\n  become: true\n  tasks:\n    - name: Update apt cache & upgrade packages\n      ansible.builtin.apt:\n        update_cache: true\n        upgrade: safe\n    - name: Check if reboot is required\n      ansible.builtin.stat:\n        path: /var/run/reboot-required\n      register: reboot_required`,
    },
    {
        id: 'pb-hardening',
        name: 'Base Host Hardening & UFW',
        description: 'Configures SSH key-only auth, UFW rules, fail2ban, and sysctl tuning across homelab servers.',
        isBuiltin: false,
        lastRunStatus: 'succeeded',
        lastRunAt: '9 days ago',
        yaml: `- name: Harden Linux Servers\n  hosts: all\n  become: true\n  tasks:\n    - name: Disable SSH password authentication\n      ansible.builtin.lineinfile:\n        path: /etc/ssh/sshd_config\n        regexp: '^#?PasswordAuthentication'\n        line: 'PasswordAuthentication no'\n    - name: Allow SSH & HTTP/HTTPS through UFW\n      community.general.ufw:\n        rule: allow\n        port: '{{ item }}'\n      loop: ['22', '80', '443']`,
    },
];

export const MOCK_ANSIBLE_RUNS: MockAnsibleRun[] = [
    {
        id: 'run-904',
        playbookId: 'pb-apt-upgrade',
        playbookName: 'Security Updates & Reboot Check',
        targetLabel: 'Group: docker-hosts (2 servers)',
        checkMode: false,
        status: 'succeeded',
        duration: '24s',
        startedAt: '2 days ago',
        recap: [
            { host: 'pve-docker-01', ok: 4, changed: 1, unreachable: 0, failed: 0 },
            { host: 'rpi5-edge', ok: 4, changed: 0, unreachable: 0, failed: 0 },
        ],
        output: [
            'PLAY [Homelab Security Patching] ***********************************************',
            '',
            'TASK [Gathering Facts] *********************************************************',
            'ok: [pve-docker-01]',
            'ok: [rpi5-edge]',
            '',
            'TASK [Update apt cache & upgrade packages] *************************************',
            'changed: [pve-docker-01]',
            'ok: [rpi5-edge]',
            '',
            'TASK [Check if reboot is required] *********************************************',
            'ok: [pve-docker-01]',
            'ok: [rpi5-edge]',
            '',
            'PLAY RECAP *********************************************************************',
            'pve-docker-01              : ok=4    changed=1    unreachable=0    failed=0    skipped=0',
            'rpi5-edge                  : ok=4    changed=0    unreachable=0    failed=0    skipped=0',
        ],
    },
];

export interface MockGithubRepoTree {
    fullName: string;
    branches: string[];
    detectedFramework: SiteFramework;
    files: string[];
}

export const MOCK_GITHUB_REPOS: MockGithubRepoTree[] = [
    {
        fullName: 'serg/acme-store',
        branches: ['main', 'develop'],
        detectedFramework: 'laravel_php',
        files: [
            'artisan',
            'composer.json',
            'package.json',
            'vite.config.js',
            '.env.example',
            'public/index.php',
            'routes/web.php',
        ],
    },
    {
        fullName: 'serg/homelab-api',
        branches: ['main', 'develop'],
        detectedFramework: 'laravel_rust',
        files: ['Cargo.toml', 'Dockerfile', '.env.example', 'README.md', 'src/main.rs', 'src/app.rs'],
    },
    {
        fullName: 'serg/family-portal',
        branches: ['main', 'staging'],
        detectedFramework: 'nextjs',
        files: ['next.config.ts', 'package.json', 'pnpm-lock.yaml', '.env.example', 'app/layout.tsx', 'app/page.tsx'],
    },
    {
        fullName: 'serg/status-board',
        branches: ['main'],
        detectedFramework: 'vite',
        files: ['vite.config.ts', 'package.json', 'package-lock.json', 'index.html', 'src/main.tsx'],
    },
    {
        fullName: 'serg/docs-landing',
        branches: ['main'],
        detectedFramework: 'static',
        files: ['public/index.html', 'public/styles.css', 'README.md'],
    },
];

export const MOCK_CLOUDFLARE_ACCOUNTS: MockCloudflareAccount[] = [
    {
        id: 'cf-acc-1',
        name: 'Personal Homelab Cloudflare',
        cloudflareAccountId: '8a94c210e5b84f1d903a11e87a42e12f',
        acmeEmail: 'admin@homelab.dev',
        tokenStatus: 'active',
        lastSyncedAt: '5m ago',
        zones: [
            {
                id: 'zone-homelab-dev',
                accountId: 'cf-acc-1',
                name: 'homelab.dev',
                status: 'active',
                enabled: true,
                dnsRecordsManaged: 3,
                dns01CertsActive: 2,
            },
            {
                id: 'zone-serglab-io',
                accountId: 'cf-acc-1',
                name: 'serglab.io',
                status: 'active',
                enabled: true,
                dnsRecordsManaged: 1,
                dns01CertsActive: 4,
            },
            {
                id: 'zone-family-org',
                accountId: 'cf-acc-1',
                name: 'myfamily.org',
                status: 'active',
                enabled: true,
                dnsRecordsManaged: 0,
                dns01CertsActive: 0,
            },
            {
                id: 'zone-sandbox-net',
                accountId: 'cf-acc-1',
                name: 'old-sandbox.net',
                status: 'active',
                enabled: false,
                dnsRecordsManaged: 0,
                dns01CertsActive: 0,
            },
        ],
    },
];

export const MOCK_SSH_KEYS: MockSshKey[] = [
    {
        id: 'key-1',
        name: 'homelab-ed25519',
        algorithm: 'ED25519',
        fingerprint: 'SHA256:9xK2vL8pQ4mR7sT1uW3yZ5aB6cD8eF0gH2iJ4kL6mN8',
        publicKey: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPlaceholderHomelabAdminKey9xK2vL8pQ4mR7sT1 labstead@homelab',
        attachedServers: ['pve-docker-01', 'rpi5-edge'],
        createdAt: '2026-11-28',
    },
    {
        id: 'key-2',
        name: 'nas-backup-key',
        algorithm: 'ED25519',
        fingerprint: 'SHA256:3bN7mP1qR5tV9wX2yZ4aC6eG8iK0mO2qS4uW6yA8cE0',
        publicKey:
            'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPlaceholderNasBackupKey3bN7mP1qR5tV9wX2yZ4 labstead-nas@homelab',
        attachedServers: ['backup-nas'],
        createdAt: '2026-12-02',
    },
];
