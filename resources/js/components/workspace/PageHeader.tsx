import type { ReactNode } from 'react';

interface PageHeaderProps {
    title: string;
    description?: string;
    leading?: ReactNode;
    badges?: ReactNode;
    meta?: ReactNode;
    actions?: ReactNode;
}

export function PageHeader({ title, description, leading, badges, meta, actions }: PageHeaderProps) {
    return (
        <div className="flex flex-col justify-between gap-3 border-b pb-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    {leading}
                    <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
                    {badges}
                </div>
                {description ? (
                    <p className="text-muted-foreground max-w-2xl text-[13px] leading-relaxed">{description}</p>
                ) : null}
                {meta ? (
                    <div className="text-muted-foreground flex flex-wrap items-center gap-2 pt-0.5 text-xs">{meta}</div>
                ) : null}
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
    );
}
