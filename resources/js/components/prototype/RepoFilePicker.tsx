import { Check, ChevronRight, FileCode2, Folder, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

interface RepoFilePickerProps {
    repoFullName: string;
    branch: string;
    files: string[];
    mode: 'dockerfile' | 'compose';
    selectedPath: string;
    onSelect: (path: string) => void;
}

export function isCandidateFile(path: string, mode: 'dockerfile' | 'compose'): boolean {
    const base = path.split('/').pop()?.toLowerCase() ?? '';
    if (mode === 'dockerfile') {
        return base === 'dockerfile' || base.startsWith('dockerfile.') || base.endsWith('.dockerfile');
    }
    return (
        (base.includes('compose') && (base.endsWith('.yml') || base.endsWith('.yaml'))) ||
        base === 'compose.yml' ||
        base === 'compose.yaml'
    );
}

export function deriveBuildContext(dockerfilePath: string): string {
    const parts = dockerfilePath.split('/');
    if (parts.length <= 1) {
        return '.';
    }
    return parts.slice(0, -1).join('/');
}

interface TreeEntry {
    name: string;
    fullPath: string;
    kind: 'dir' | 'file';
}

export function RepoFilePicker({ repoFullName, branch, files, mode, selectedPath, onSelect }: RepoFilePickerProps) {
    const [currentDir, setCurrentDir] = useState('');
    const [search, setSearch] = useState('');

    const candidates = useMemo(() => files.filter((file) => isCandidateFile(file, mode)), [files, mode]);

    const entries = useMemo<TreeEntry[]>(() => {
        const query = search.trim().toLowerCase();
        if (query) {
            return files
                .filter((file) => file.toLowerCase().includes(query))
                .map((file) => ({ name: file, fullPath: file, kind: 'file' }));
        }

        const prefix = currentDir ? `${currentDir}/` : '';
        const dirs = new Set<string>();
        const directFiles: TreeEntry[] = [];

        for (const file of files) {
            if (!file.startsWith(prefix)) {
                continue;
            }
            const rest = file.slice(prefix.length);
            const slashIdx = rest.indexOf('/');
            if (slashIdx === -1) {
                directFiles.push({ name: rest, fullPath: file, kind: 'file' });
            } else {
                dirs.add(rest.slice(0, slashIdx));
            }
        }

        const dirEntries: TreeEntry[] = Array.from(dirs)
            .sort()
            .map((name) => ({
                name,
                fullPath: prefix ? `${prefix}${name}` : name,
                kind: 'dir',
            }));

        directFiles.sort((a, b) => a.name.localeCompare(b.name));
        return [...dirEntries, ...directFiles];
    }, [currentDir, files, search]);

    const segments = currentDir ? currentDir.split('/') : [];

    return (
        <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium">
                    {mode === 'dockerfile' ? 'Select Dockerfile' : 'Select Compose File'}
                </span>
                <span className="text-muted-foreground font-mono text-[11px]">
                    {repoFullName}@{branch}
                </span>
            </div>

            {candidates.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                    <span className="text-muted-foreground text-[11px]">Detected in repository</span>
                    <div className="flex flex-wrap gap-1.5">
                        {candidates.map((path) => {
                            const active = selectedPath === path;
                            return (
                                <Button
                                    key={path}
                                    type="button"
                                    size="sm"
                                    variant={active ? 'default' : 'outline'}
                                    className="h-7 font-mono text-xs"
                                    onClick={() => onSelect(path)}
                                >
                                    {active ? <Check data-icon="inline-start" /> : null}
                                    {path}
                                </Button>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1 font-mono text-xs">
                        <button
                            type="button"
                            onClick={() => {
                                setCurrentDir('');
                                setSearch('');
                            }}
                            className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                        >
                            /
                        </button>
                        {segments.map((seg, idx) => {
                            const path = segments.slice(0, idx + 1).join('/');
                            return (
                                <span key={path} className="inline-flex items-center gap-1">
                                    <ChevronRight className="text-muted-foreground size-3" />
                                    <button
                                        type="button"
                                        onClick={() => setCurrentDir(path)}
                                        className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                                    >
                                        {seg}
                                    </button>
                                </span>
                            );
                        })}
                    </div>

                    <div className="relative w-44">
                        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                        <Input
                            placeholder="Filter files..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="h-7 pl-8 text-xs"
                        />
                    </div>
                </div>

                <ScrollArea className="bg-muted/30 h-40 rounded-md border">
                    <div className="flex flex-col p-1">
                        {entries.map((entry) => {
                            if (entry.kind === 'dir') {
                                return (
                                    <button
                                        key={entry.fullPath}
                                        type="button"
                                        onClick={() => setCurrentDir(entry.fullPath)}
                                        className="hover:bg-accent flex items-center justify-between rounded-sm px-2.5 py-1.5 text-left font-mono text-xs transition-colors"
                                    >
                                        <span className="flex items-center gap-2">
                                            <Folder className="text-muted-foreground size-3.5" />
                                            {entry.name}/
                                        </span>
                                        <ChevronRight className="text-muted-foreground size-3.5" />
                                    </button>
                                );
                            }

                            const selected = selectedPath === entry.fullPath;
                            const candidate = isCandidateFile(entry.fullPath, mode);
                            return (
                                <button
                                    key={entry.fullPath}
                                    type="button"
                                    onClick={() => onSelect(entry.fullPath)}
                                    className={`flex items-center justify-between rounded-sm px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                                        selected ? 'bg-accent font-medium' : 'hover:bg-accent/60'
                                    }`}
                                >
                                    <span className="flex items-center gap-2 truncate">
                                        <FileCode2 className="text-muted-foreground size-3.5 shrink-0" />
                                        <span className="truncate">{entry.name}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1.5">
                                        {candidate ? (
                                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-normal">
                                                {mode === 'dockerfile' ? 'Dockerfile' : 'Compose'}
                                            </Badge>
                                        ) : null}
                                        {selected ? <Check className="size-3.5" /> : null}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </ScrollArea>
            </div>

            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span>
                    Selected: <strong className="text-foreground">{selectedPath || 'none'}</strong>
                </span>
                {mode === 'dockerfile' && selectedPath ? (
                    <span>
                        Build context: <strong className="text-foreground">{deriveBuildContext(selectedPath)}</strong>
                    </span>
                ) : null}
            </div>
        </div>
    );
}
