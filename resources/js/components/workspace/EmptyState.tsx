import type { ReactNode } from 'react';

interface EmptyStateProps {
    icon: ReactNode;
    title: string;
    description: string;
    action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
    return (
        <div className="bg-card/50 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center">
            <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-md border">
                {icon}
            </div>
            <div className="flex max-w-sm flex-col gap-1">
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
            </div>
            {action ? <div className="pt-1">{action}</div> : null}
        </div>
    );
}
