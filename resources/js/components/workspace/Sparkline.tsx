import { cn } from '@/lib/utils';

interface SparklineProps {
    data: number[];
    tone?: 'default' | 'success' | 'info' | 'warning' | 'danger';
    height?: number;
    className?: string;
}

export function Sparkline({ data, tone = 'info', height = 24, className }: SparklineProps) {
    if (data.length < 2) {
        return null;
    }

    const width = 96;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const padY = 3;

    const points = data.map((val, idx) => {
        const x = (idx / (data.length - 1)) * width;
        const y = height - padY - ((val - min) / span) * (height - padY * 2);
        return { x, y };
    });

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
    const last = points[points.length - 1];

    const strokeClass =
        tone === 'success'
            ? 'stroke-status-success fill-status-success/12'
            : tone === 'warning'
              ? 'stroke-status-warning fill-status-warning/12'
              : tone === 'danger'
                ? 'stroke-status-danger fill-status-danger/12'
                : tone === 'default'
                  ? 'stroke-foreground/60 fill-foreground/8'
                  : 'stroke-status-info fill-status-info/12';

    const dotClass =
        tone === 'success'
            ? 'fill-status-success'
            : tone === 'warning'
              ? 'fill-status-warning'
              : tone === 'danger'
                ? 'fill-status-danger'
                : tone === 'default'
                  ? 'fill-foreground/70'
                  : 'fill-status-info';

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            aria-hidden="true"
            className={cn('overflow-visible', className)}
        >
            <path d={areaPath} className={cn('stroke-none', strokeClass)} />
            <path
                d={linePath}
                fill="none"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={strokeClass}
            />
            <circle cx={last.x} cy={last.y} r="2" className={dotClass} />
        </svg>
    );
}
