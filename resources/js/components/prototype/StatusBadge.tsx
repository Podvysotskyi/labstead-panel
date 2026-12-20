import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusKind =
    | 'online'
    | 'offline'
    | 'running'
    | 'stopped'
    | 'exited'
    | 'paused'
    | 'building'
    | 'deploying'
    | 'succeeded'
    | 'failed'
    | 'healthy'
    | 'degraded'
    | 'active'
    | 'inactive'
    | 'pending'
    | 'error';

interface StatusBadgeProps {
    status: StatusKind;
    label?: string;
    className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
    const text = label ?? status.charAt(0).toUpperCase() + status.slice(1);

    switch (status) {
        case 'online':
        case 'running':
        case 'succeeded':
        case 'healthy':
        case 'active':
            return (
                <span
                    className={cn(
                        'border-status-success/25 bg-status-success/10 text-status-success inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        className,
                    )}
                >
                    <span className="bg-status-success size-1.5 rounded-full" />
                    {text}
                </span>
            );
        case 'building':
        case 'deploying':
            return (
                <span
                    className={cn(
                        'border-status-info/25 bg-status-info/10 text-status-info inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        className,
                    )}
                >
                    <Loader2 className="size-3 animate-spin" />
                    {text}
                </span>
            );
        case 'paused':
        case 'degraded':
        case 'pending':
            return (
                <span
                    className={cn(
                        'border-status-warning/25 bg-status-warning/10 text-status-warning inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        className,
                    )}
                >
                    <span className="bg-status-warning size-1.5 rounded-full" />
                    {text}
                </span>
            );
        case 'failed':
        case 'error':
            return (
                <span
                    className={cn(
                        'border-status-danger/25 bg-status-danger/10 text-status-danger inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        className,
                    )}
                >
                    <span className="bg-status-danger size-1.5 rounded-full" />
                    {text}
                </span>
            );
        default:
            return (
                <span
                    className={cn(
                        'bg-muted/60 text-muted-foreground inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        className,
                    )}
                >
                    <span className="bg-muted-foreground/60 size-1.5 rounded-full" />
                    {text}
                </span>
            );
    }
}
