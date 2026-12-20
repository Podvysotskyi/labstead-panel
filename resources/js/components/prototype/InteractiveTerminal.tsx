import { Copy, RotateCcw, Terminal as TerminalIcon } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

interface InteractiveTerminalProps {
    prompt: string;
    title: string;
    subtitle?: string;
    welcomeLines: string[];
    cannedResponses?: Record<string, string[]>;
}

const DEFAULT_RESPONSES: Record<string, string[]> = {
    help: [
        'Available commands:',
        '  uptime           Show host uptime and load averages',
        '  uname -a         Show kernel and architecture',
        '  docker ps        List running containers on this server',
        '  df -h            Show mounted filesystem usage',
        '  systemctl status Show labstead-agent service status',
        '  clear            Clear terminal scrollback',
    ],
    uptime: [' 19:42:18 up 42 days,  6:14,  1 user,  load average: 0.42, 0.38, 0.31'],
    'uname -a': ['Linux pve-docker-01 6.8.0-49-generic #49-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux'],
    'docker ps': [
        'CONTAINER ID   IMAGE                         STATUS          NAMES',
        'cp9900112233   ghcr.io/serg/labstead:v0.1.0  Up 14 days      labstead-web',
        'a1f82e9c4012   traefik:v3.2                  Up 18 days      labstead-traefik',
        'b92c44d10e31   cloudflare/cloudflared:latest Up 18 days      labstead-cloudflared',
        'c410ab77e891   labstead-app-api:01jh92k      Up 3 hours      homelab-api',
        'd831f0092aa4   postgres:17-alpine            Up 14 days      media-postgres',
        'e7712b10cc55   ghcr.io/jellyfin/jellyfin     Up 29 days      jellyfin',
    ],
    'df -h': [
        'Filesystem      Size  Used Avail Use% Mounted on',
        '/dev/nvme0n1p2  468G  184G  261G  42% /',
        '/dev/sda1       3.6T  2.1T  1.5T  59% /mnt/media',
    ],
    'systemctl status': [
        '● labstead-agent.service - Labstead Server Agent',
        '     Loaded: loaded (/etc/systemd/system/labstead-agent.service; enabled)',
        '     Active: active (running) since Tue 2026-11-30 13:28:04 UTC; 18 days ago',
        '     Memory: 14.2M (peak: 18.6M)',
        '        CPU: 1m 42.190s',
    ],
};

export function InteractiveTerminal({
    prompt,
    title,
    subtitle,
    welcomeLines,
    cannedResponses,
}: InteractiveTerminalProps) {
    const [lines, setLines] = useState<string[]>(welcomeLines);
    const [input, setInput] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    const responses = { ...DEFAULT_RESPONSES, ...cannedResponses };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        const trimmed = input.trim();
        if (!trimmed) {
            setLines((prev) => [...prev, prompt]);
            return;
        }
        if (trimmed === 'clear') {
            setLines([]);
            setInput('');
            return;
        }
        const reply = responses[trimmed] ?? [
            `bash: ${trimmed.split(' ')[0]}: simulated shell — type "help" for sample commands`,
        ];
        setLines((prev) => [...prev, `${prompt} ${trimmed}`, ...reply]);
        setInput('');
    };

    return (
        <div
            className="bg-console text-console-foreground flex flex-col overflow-hidden rounded-lg border"
            onClick={() => inputRef.current?.focus()}
        >
            <div className="bg-card text-card-foreground flex items-center justify-between gap-2 border-b px-3 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                    <TerminalIcon className="text-muted-foreground size-3.5 shrink-0" />
                    <span className="truncate font-mono text-xs font-medium">{title}</span>
                    {subtitle ? (
                        <Badge variant="outline" className="font-mono text-[10px] font-normal">
                            {subtitle}
                        </Badge>
                    ) : null}
                </div>
                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={(e) => {
                            e.stopPropagation();
                            void navigator.clipboard?.writeText(lines.join('\n'));
                            toast.success('Copied terminal buffer');
                        }}
                    >
                        <Copy data-icon="inline-start" />
                        Copy
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={(e) => {
                            e.stopPropagation();
                            setLines(welcomeLines);
                        }}
                    >
                        <RotateCcw data-icon="inline-start" />
                        Reset
                    </Button>
                </div>
            </div>
            <ScrollArea className="h-80 p-3.5 font-mono text-xs leading-relaxed">
                <div className="flex flex-col gap-0.5">
                    {lines.map((line, index) => (
                        <pre key={`${index}-${line.slice(0, 16)}`} className="whitespace-pre-wrap break-all">
                            {line}
                        </pre>
                    ))}
                    <form onSubmit={handleSubmit} className="mt-1 flex items-center gap-1.5">
                        <span className="text-status-info shrink-0">{prompt}</span>
                        <input
                            ref={inputRef}
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder='type "help", "docker ps", "uptime"...'
                            className="w-full bg-transparent outline-none placeholder:opacity-45"
                            autoComplete="off"
                            spellCheck={false}
                        />
                    </form>
                </div>
            </ScrollArea>
        </div>
    );
}

interface LogConsoleProps {
    title: string;
    badge?: string;
    lines: string[];
    heightClass?: string;
}

export function LogConsole({ title, badge, lines, heightClass = 'h-72' }: LogConsoleProps) {
    return (
        <div className="bg-console text-console-foreground flex flex-col overflow-hidden rounded-lg border">
            <div className="bg-card text-card-foreground flex items-center justify-between gap-2 border-b px-3 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                    <TerminalIcon className="text-muted-foreground size-3.5 shrink-0" />
                    <span className="truncate font-mono text-xs font-medium">{title}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    {badge ? (
                        <Badge variant="outline" className="font-mono text-[10px] font-normal">
                            {badge}
                        </Badge>
                    ) : null}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        aria-label="Copy log output"
                        onClick={() => {
                            void navigator.clipboard?.writeText(lines.join('\n'));
                            toast.success('Copied log output');
                        }}
                    >
                        <Copy className="size-3" />
                    </Button>
                </div>
            </div>
            <ScrollArea className={`${heightClass} p-3.5 font-mono text-xs leading-relaxed`}>
                <div className="flex flex-col gap-0.5">
                    {lines.map((line, index) => (
                        <pre key={`${index}-${line.slice(0, 16)}`} className="whitespace-pre-wrap break-all">
                            {line}
                        </pre>
                    ))}
                </div>
            </ScrollArea>
        </div>
    );
}
