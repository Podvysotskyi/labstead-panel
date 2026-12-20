import { socketId } from '@inertiajs/react';
import { configureEcho, echo } from '@laravel/echo-react';
import { useEffect, useRef } from 'react';
import type { ServerMetricsUpdatedEvent, ServerStatusChangedEvent } from '@/types/labstead';

let echoConfigured = false;

export function isReverbConfigured(): boolean {
    const key = import.meta.env.VITE_REVERB_APP_KEY;
    return typeof key === 'string' && key.trim().length > 0;
}

export function initEcho(): void {
    if (echoConfigured || typeof window === 'undefined' || !isReverbConfigured()) {
        return;
    }

    configureEcho({
        broadcaster: 'reverb',
        namespace: false,
    });

    socketId.resolveUsing(() => {
        try {
            return echo().socketId() ?? null;
        } catch {
            return null;
        }
    });

    echoConfigured = true;
}

interface FleetSubscriptionCallbacks {
    onStatusChanged?: (event: ServerStatusChangedEvent) => void;
    onMetricsUpdated?: (event: ServerMetricsUpdatedEvent) => void;
}

interface PrivateChannelLike {
    listen(event: string, callback: (payload: never) => void): PrivateChannelLike;
    stopListening(event: string): PrivateChannelLike;
}

export function useFleetLiveUpdates(callbacks: FleetSubscriptionCallbacks): void {
    const callbacksRef = useRef(callbacks);
    callbacksRef.current = callbacks;

    useEffect(() => {
        if (!isReverbConfigured() || typeof window === 'undefined') {
            return;
        }

        initEcho();

        let channel: PrivateChannelLike | null = null;
        try {
            const rawChannel = echo().private('fleet') as PrivateChannelLike;
            channel = rawChannel;
            rawChannel.listen('ServerStatusChanged', (event: ServerStatusChangedEvent) => {
                callbacksRef.current.onStatusChanged?.(event);
            });
            rawChannel.listen('ServerMetricsUpdated', (event: ServerMetricsUpdatedEvent) => {
                callbacksRef.current.onMetricsUpdated?.(event);
            });
        } catch {
            // Reverb server unavailable; UI continues working with initial Inertia props.
        }

        return () => {
            if (channel) {
                channel.stopListening('ServerStatusChanged');
                channel.stopListening('ServerMetricsUpdated');
            }
        };
    }, []);
}

export interface StreamChunkEvent {
    server_id: string;
    stream_id: string;
    channel: 'stdout' | 'stderr' | 'pty' | 'system';
    data: string;
}

export interface StreamClosedEvent {
    server_id: string;
    stream_id: string;
    exit_code?: number | null;
    error?: string | null;
}

interface ServerStreamCallbacks {
    onChunk?: (event: StreamChunkEvent) => void;
    onClosed?: (event: StreamClosedEvent) => void;
}

export function useServerStreamSubscription(
    serverId: string | null,
    streamId: string | null,
    callbacks: ServerStreamCallbacks,
): void {
    const callbacksRef = useRef(callbacks);
    callbacksRef.current = callbacks;

    useEffect(() => {
        if (!serverId || !streamId || !isReverbConfigured() || typeof window === 'undefined') {
            return;
        }

        initEcho();

        const channelName = `servers.${serverId}.streams.${streamId}`;
        let channel: PrivateChannelLike | null = null;
        try {
            const rawChannel = echo().private(channelName) as PrivateChannelLike;
            channel = rawChannel;
            rawChannel.listen('StreamChunkReceived', (event: StreamChunkEvent) => {
                callbacksRef.current.onChunk?.(event);
            });
            rawChannel.listen('StreamClosed', (event: StreamClosedEvent) => {
                callbacksRef.current.onClosed?.(event);
            });
        } catch {
            // Reverb server unavailable.
        }

        return () => {
            if (channel) {
                channel.stopListening('StreamChunkReceived');
                channel.stopListening('StreamClosed');
            }
            try {
                echo().leave(channelName);
            } catch {
                // Ignore leave errors on teardown.
            }
        };
    }, [serverId, streamId]);
}
