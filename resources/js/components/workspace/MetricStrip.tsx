import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export interface MetricItem {
    label: string;
    value: string;
    detail?: string;
    icon?: ReactNode;
    progress?: number;
    href?: string;
    tone?: 'default' | 'success' | 'warning' | 'danger';
}

interface MetricStripProps {
    items: MetricItem[];
    className?: string;
}

export function MetricStrip({ items, className }: MetricStripProps) {
    return (
        <div
            className={cn(
                'bg-card grid divide-y overflow-hidden rounded-lg border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x',
                className,
            )}
        >
            {items.map((item) => {
                const content = (
                    <div className="flex h-full flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-accent/40">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground text-xs font-medium">{item.label}</span>
                            {item.icon ? <span className="text-muted-foreground">{item.icon}</span> : null}
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <span
                                className={cn(
                                    'font-mono text-xl font-semibold tracking-tight tabular-nums',
                                    item.tone === 'success' && 'text-status-success',
                                    item.tone === 'warning' && 'text-status-warning',
                                    item.tone === 'danger' && 'text-status-danger',
                                )}
                            >
                                {item.value}
                            </span>
                            {typeof item.progress === 'number' ? (
                                <Progress value={item.progress} className="h-1" />
                            ) : null}
                            {item.detail ? (
                                <span className="text-muted-foreground truncate text-[11px]">{item.detail}</span>
                            ) : null}
                        </div>
                    </div>
                );

                return item.href ? (
                    <Link key={item.label} href={item.href} className="block focus:outline-none">
                        {content}
                    </Link>
                ) : (
                    <div key={item.label}>{content}</div>
                );
            })}
        </div>
    );
}
