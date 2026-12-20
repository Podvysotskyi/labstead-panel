import '@xterm/xterm/css/xterm.css';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal as XTerm } from '@xterm/xterm';
import { Plug, Power, RefreshCw, Terminal as TerminalIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getCsrfToken } from '@/types/labstead';

interface XTermConsoleProps {
    serverId: string;
    serverName: string;
    online: boolean;
    containerId?: string;
    containerName?: string;
    defaultShell?: string;
    execUser?: string;
    heightClass?: string;
}

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'closed' | 'error';

export function XTermConsole({
    serverId,
    serverName,
    online,
    containerId,
    containerName,
    defaultShell,
    execUser,
    heightClass = 'h-[460px]',
}: XTermConsoleProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const termRef = useRef<XTerm | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const wsRef = useRef<WebSocket | null>(null);

    const isContainerExec = Boolean(containerId);
    const [shell, setShell] = useState(defaultShell ?? (isContainerExec ? '/bin/sh' : '/bin/bash'));
    const [state, setState] = useState<ConnectionState>('idle');
    const [statusNote, setStatusNote] = useState<string>('Ready to open interactive PTY session');

    const cleanupSocket = useCallback(() => {
        if (wsRef.current) {
            wsRef.current.close();
            wsRef.current = null;
        }
    }, []);

    useEffect(() => {
        const hostEl = containerRef.current;
        if (!hostEl) return;

        const term = new XTerm({
            cursorBlink: true,
            fontSize: 12,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            theme: {
                background: '#0a0a0c',
                foreground: '#e4e4e7',
                cursor: '#f4f4f5',
                selectionBackground: '#27272a',
            },
        });
        const fitAddon = new FitAddon();
        const webLinksAddon = new WebLinksAddon();
        term.loadAddon(fitAddon);
        term.loadAddon(webLinksAddon);
        term.open(hostEl);
        fitAddon.fit();

        term.writeln(
            isContainerExec
                ? `\x1b[90mLabstead Container Exec · ${containerName ?? containerId} (${serverName})\x1b[0m`
                : `\x1b[90mLabstead Host Shell · ${serverName}\x1b[0m`,
        );
        term.writeln(
            online
                ? '\x1b[90mClick "Connect" to mint a single-use PTY ticket and start a live session.\x1b[0m'
                : '\x1b[33mServer agent is currently offline. Bring the agent online to connect.\x1b[0m',
        );

        const dataDisposable = term.onData((data) => {
            const ws = wsRef.current;
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'input', data }));
            }
        });

        const resizeDisposable = term.onResize(({ cols, rows }) => {
            const ws = wsRef.current;
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'resize', cols, rows }));
            }
        });

        const observer = new ResizeObserver(() => {
            try {
                fitAddon.fit();
            } catch {
                // Ignore resize errors when container is hidden.
            }
        });
        observer.observe(hostEl);

        termRef.current = term;
        fitAddonRef.current = fitAddon;

        return () => {
            observer.disconnect();
            dataDisposable.dispose();
            resizeDisposable.dispose();
            cleanupSocket();
            term.dispose();
            termRef.current = null;
            fitAddonRef.current = null;
        };
    }, [cleanupSocket, containerId, containerName, isContainerExec, online, serverName]);

    const connect = async () => {
        const term = termRef.current;
        const fitAddon = fitAddonRef.current;
        if (!term || !fitAddon) return;

        cleanupSocket();
        setState('connecting');
        setStatusNote('Minting single-use terminal ticket…');
        fitAddon.fit();

        try {
            const endpoint = containerId
                ? `/servers/${serverId}/containers/${encodeURIComponent(containerId)}/execs`
                : `/servers/${serverId}/shells`;
            const body = containerId
                ? {
                      shell,
                      user: execUser?.trim() || undefined,
                      cols: term.cols,
                      rows: term.rows,
                  }
                : {
                      shell,
                      cols: term.cols,
                      rows: term.rows,
                  };

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify(body),
            });

            const payload = (await response.json()) as { ws_path?: string; message?: string };
            if (!response.ok || !payload.ws_path) {
                setState('error');
                const message = payload.message ?? 'Failed to open host shell.';
                setStatusNote(message);
                term.writeln(`\r\n\x1b[31mError: ${message}\x1b[0m`);
                return;
            }

            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}${payload.ws_path}`;
            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => {
                setState('connected');
                setStatusNote(`Connected (${shell})`);
                term.clear();
                term.focus();
                ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
            };

            ws.onmessage = (event) => {
                try {
                    const parsed = JSON.parse(String(event.data)) as {
                        type: string;
                        data?: string;
                        exit_code?: number | null;
                        error?: string | null;
                    };
                    if (parsed.type === 'output' && typeof parsed.data === 'string') {
                        term.write(parsed.data);
                    } else if (parsed.type === 'closed') {
                        const suffix = parsed.error
                            ? ` (${parsed.error})`
                            : parsed.exit_code !== null && parsed.exit_code !== undefined
                              ? ` (exit ${parsed.exit_code})`
                              : '';
                        term.writeln(`\r\n\x1b[90m[session closed${suffix}]\x1b[0m`);
                        setState('closed');
                        setStatusNote(`Session closed${suffix}`);
                    }
                } catch {
                    term.write(String(event.data));
                }
            };

            ws.onerror = () => {
                setState('error');
                setStatusNote('WebSocket connection error');
            };

            ws.onclose = () => {
                if (wsRef.current === ws) {
                    wsRef.current = null;
                    setState((prev) => (prev === 'connected' ? 'closed' : prev));
                }
            };
        } catch (error) {
            setState('error');
            const message = error instanceof Error ? error.message : 'Network error';
            setStatusNote(message);
            term.writeln(`\r\n\x1b[31mError: ${message}\x1b[0m`);
        }
    };

    const disconnect = () => {
        cleanupSocket();
        setState('closed');
        setStatusNote('Disconnected by admin');
        termRef.current?.writeln('\r\n\x1b[90m[disconnected]\x1b[0m');
    };

    return (
        <div className="bg-card flex flex-col overflow-hidden rounded-lg border">
            <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                <div className="flex items-center gap-2">
                    <TerminalIcon className="text-muted-foreground size-3.5" />
                    <span className="font-mono text-xs font-medium">
                        {isContainerExec ? (containerName ?? containerId) : serverName}
                    </span>
                    <Badge
                        variant={state === 'connected' ? 'default' : 'outline'}
                        className="font-mono text-[10px] font-normal"
                    >
                        {state}
                    </Badge>
                    <span className="text-muted-foreground hidden text-[11px] sm:inline">{statusNote}</span>
                </div>

                <div className="flex items-center gap-2">
                    <Select value={shell} onValueChange={setShell} disabled={state === 'connected'}>
                        <SelectTrigger className="h-7 w-28 font-mono text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                <SelectItem value="/bin/bash">/bin/bash</SelectItem>
                                <SelectItem value="/bin/zsh">/bin/zsh</SelectItem>
                                <SelectItem value="/bin/sh">/bin/sh</SelectItem>
                            </SelectGroup>
                        </SelectContent>
                    </Select>

                    {state === 'connected' ? (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={disconnect}>
                            <Power data-icon="inline-start" />
                            Disconnect
                        </Button>
                    ) : (
                        <Button
                            size="sm"
                            className="h-7 text-xs"
                            disabled={!online || state === 'connecting'}
                            onClick={() => void connect()}
                        >
                            {state === 'connecting' ? (
                                <RefreshCw className="animate-spin" data-icon="inline-start" />
                            ) : (
                                <Plug data-icon="inline-start" />
                            )}
                            {state === 'closed' || state === 'error' ? 'Reconnect' : 'Connect Shell'}
                        </Button>
                    )}
                </div>
            </div>

            <div
                ref={containerRef}
                className={`${heightClass} w-full bg-[#0a0a0c] p-2`}
                aria-label={
                    isContainerExec
                        ? `Interactive container exec console for ${containerName ?? containerId}`
                        : `Interactive host terminal for ${serverName}`
                }
            />
        </div>
    );
}
