import { Head, router } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    Copy,
    FileCode2,
    History,
    Layers,
    Play,
    Plus,
    Save,
    Search,
    ShieldCheck,
    Terminal,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LogConsole } from '@/components/prototype/InteractiveTerminal';
import { StatusBadge } from '@/components/prototype/StatusBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/workspace/EmptyState';
import { PageHeader } from '@/components/workspace/PageHeader';
import { MOCK_ANSIBLE_RUNS, MOCK_PLAYBOOKS, type MockAnsibleRun, type MockPlaybook } from '@/data/mock-prototype';
import AppLayout from '@/layouts/AppLayout';
import { cn } from '@/lib/utils';
import type { InventoryGroupSummary, ServerSummary } from '@/types/labstead';

type AutomationTab = 'playbooks' | 'inventory' | 'runs';
type VarType = 'string' | 'number' | 'boolean';

interface PlaybooksIndexProps {
    initialTab?: AutomationTab;
    inventory_groups?: InventoryGroupSummary[];
    servers?: ServerSummary[];
}

interface ValidationDiagnostic {
    severity: 'error' | 'warning';
    line?: number;
    rule: string;
    message: string;
}

interface ValidationResult {
    valid: boolean;
    checkedAt: string;
    yamlSnapshot: string;
    diagnostics: ValidationDiagnostic[];
}

interface EditableVarRow {
    id: string;
    key: string;
    type: VarType;
    value: string;
}

function recordToRows(vars: Record<string, unknown>): EditableVarRow[] {
    return Object.entries(vars).map(([key, value], index) => ({
        id: `var-${index}-${key}`,
        key,
        type: typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'string',
        value:
            typeof value === 'string'
                ? value
                : typeof value === 'number' || typeof value === 'boolean'
                  ? String(value)
                  : value == null
                    ? ''
                    : JSON.stringify(value),
    }));
}

function rowsToRecord(rows: EditableVarRow[]): Record<string, string | boolean | number> {
    const result: Record<string, string | boolean | number> = {};
    for (const row of rows) {
        const key = row.key.trim();
        if (!key) {
            continue;
        }
        if (row.type === 'boolean') {
            result[key] = row.value === 'true';
        } else if (row.type === 'number') {
            const parsed = Number(row.value);
            result[key] = Number.isNaN(parsed) ? 0 : parsed;
        } else {
            result[key] = row.value;
        }
    }
    return result;
}

function renderInventoryPreview(
    groupName: string,
    serverIds: string[],
    vars: Record<string, string | boolean | number>,
    servers: ServerSummary[],
) {
    const varLines = Object.entries(vars).map(([k, v]) => `        ${k}: ${JSON.stringify(v)}`);
    const hostLines = serverIds.map((id) => {
        const server = servers.find((n) => n.id === id);
        const hostName = server?.name ?? id;
        return `        ${hostName}:\n          ansible_host: ${server?.ip_address ?? '192.168.10.x'}`;
    });

    return [
        'all:',
        '  children:',
        `    ${groupName}:`,
        '      vars:',
        ...(varLines.length ? varLines : ['        {}']),
        '      hosts:',
        ...(hostLines.length ? hostLines : ['        {}']),
    ].join('\n');
}

function validatePlaybookYaml(yaml: string): ValidationResult {
    const diagnostics: ValidationDiagnostic[] = [];
    const lines = yaml.split('\n');

    if (!yaml.trim()) {
        diagnostics.push({
            severity: 'error',
            line: 1,
            rule: 'syntax-check',
            message: 'Playbook YAML cannot be empty.',
        });
    } else {
        if (!/^\s*-\s+name:/m.test(yaml)) {
            diagnostics.push({
                severity: 'warning',
                line: 1,
                rule: 'name[play]',
                message: 'Play should start with a descriptive "- name:" field.',
            });
        }
        if (!/^\s+hosts:\s*\S+/m.test(yaml)) {
            diagnostics.push({
                severity: 'error',
                rule: 'syntax-check',
                message: 'Missing required "hosts:" directive in play definition.',
            });
        }
        if (!/^\s+(tasks|roles|pre_tasks|post_tasks|import_playbook):/m.test(yaml)) {
            diagnostics.push({
                severity: 'error',
                rule: 'syntax-check',
                message: 'Play must define at least one of "tasks:", "roles:", or "import_playbook:".',
            });
        }
    }

    const shortModules = ['apt', 'copy', 'command', 'shell', 'service', 'systemd', 'template', 'file', 'lineinfile'];
    lines.forEach((line, idx) => {
        const lineNum = idx + 1;
        if (line.includes('\t')) {
            diagnostics.push({
                severity: 'error',
                line: lineNum,
                rule: 'yaml[indentation]',
                message: 'Tab character found; YAML requires spaces for indentation.',
            });
        }
        if (line.includes('{{') && !line.includes('}}')) {
            diagnostics.push({
                severity: 'error',
                line: lineNum,
                rule: 'jinja[syntax]',
                message: 'Unclosed Jinja2 template expression "{{".',
            });
        }
        const trimmed = line.trim();
        for (const mod of shortModules) {
            if (trimmed.startsWith(`${mod}:`)) {
                diagnostics.push({
                    severity: 'warning',
                    line: lineNum,
                    rule: 'fqcn[action-core]',
                    message: `Use fully-qualified collection name "ansible.builtin.${mod}" instead of "${mod}".`,
                });
            }
        }
        if (/state:\s*latest\b/.test(trimmed)) {
            diagnostics.push({
                severity: 'warning',
                line: lineNum,
                rule: 'package-latest',
                message: 'Avoid "state: latest" for reproducible homelab runs; prefer "present" or pinned versions.',
            });
        }
    });

    const hasErrors = diagnostics.some((d) => d.severity === 'error');
    return {
        valid: !hasErrors,
        checkedAt: new Date().toTimeString().slice(0, 8),
        yamlSnapshot: yaml,
        diagnostics,
    };
}

const NEW_PLAYBOOK_STARTER = `- name: Custom Homelab Task
  hosts: all
  become: true
  tasks:
    - name: Ping target hosts
      ansible.builtin.ping:`;

export default function PlaybooksIndex({
    initialTab = 'playbooks',
    inventory_groups = [],
    servers = [],
}: PlaybooksIndexProps) {
    const [activeTab, setActiveTab] = useState<AutomationTab>(initialTab);

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    // Playbooks IDE state
    const [playbooks, setPlaybooks] = useState<MockPlaybook[]>(MOCK_PLAYBOOKS);
    const [playbookSearch, setPlaybookSearch] = useState('');
    const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(MOCK_PLAYBOOKS[0].id);
    const [yamlDrafts, setYamlDrafts] = useState<Record<string, string>>(() =>
        Object.fromEntries(MOCK_PLAYBOOKS.map((pb) => [pb.id, pb.yaml])),
    );
    const [validations, setValidations] = useState<Record<string, ValidationResult>>({});

    // Create playbook modal
    const [createPbOpen, setCreatePbOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newDescription, setNewDescription] = useState('');
    const [newYaml, setNewYaml] = useState(NEW_PLAYBOOK_STARTER);
    const [newValidation, setNewValidation] = useState<ValidationResult | null>(null);

    // Run playbook modal & history
    const [runs, setRuns] = useState<MockAnsibleRun[]>(MOCK_ANSIBLE_RUNS);
    const [selectedRunId, setSelectedRunId] = useState<string>(MOCK_ANSIBLE_RUNS[0].id);
    const [runDialogOpen, setRunDialogOpen] = useState(false);
    const [targetGroup, setTargetGroup] = useState(inventory_groups[0]?.name ?? 'all');
    const [checkMode, setCheckMode] = useState(true);
    const [tags, setTags] = useState('');

    // Inventory Groups 3-pane state (backed by SQLite)
    const groups = inventory_groups;
    const [selectedGroupId, setSelectedGroupId] = useState<string>(inventory_groups[0]?.id ?? '');
    const [createGroupOpen, setCreateGroupOpen] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [newGroupDesc, setNewGroupDesc] = useState('');

    const [groupDraftDesc, setGroupDraftDesc] = useState(inventory_groups[0]?.description ?? '');
    const [groupDraftServers, setGroupDraftServers] = useState<string[]>(inventory_groups[0]?.server_ids ?? []);
    const [groupDraftVars, setGroupDraftVars] = useState<EditableVarRow[]>(() =>
        inventory_groups[0] ? recordToRows(inventory_groups[0].group_vars) : [],
    );

    const filteredPlaybooks = useMemo(() => {
        const q = playbookSearch.trim().toLowerCase();
        if (!q) {
            return playbooks;
        }
        return playbooks.filter((pb) => pb.name.toLowerCase().includes(q) || pb.description.toLowerCase().includes(q));
    }, [playbooks, playbookSearch]);

    const selectedPlaybook =
        filteredPlaybooks.find((pb) => pb.id === selectedPlaybookId) ?? filteredPlaybooks[0] ?? playbooks[0];
    const currentYaml = yamlDrafts[selectedPlaybook.id] ?? selectedPlaybook.yaml;
    const hasUnsavedYaml = currentYaml !== selectedPlaybook.yaml;
    const currentValidation = validations[selectedPlaybook.id] ?? null;
    const isCurrentValidated = Boolean(currentValidation?.valid && currentValidation.yamlSnapshot === currentYaml);
    const isNewValidated = Boolean(newValidation?.valid && newValidation.yamlSnapshot === newYaml);
    const canSaveCurrent = hasUnsavedYaml && isCurrentValidated;

    const selectedRun = runs.find((r) => r.id === selectedRunId) ?? runs[0];
    const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

    const selectGroup = (group: InventoryGroupSummary) => {
        setSelectedGroupId(group.id);
        setGroupDraftDesc(group.description ?? '');
        setGroupDraftServers([...group.server_ids]);
        setGroupDraftVars(recordToRows(group.group_vars));
    };

    useEffect(() => {
        const current = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
        if (current) {
            setSelectedGroupId(current.id);
            setGroupDraftDesc(current.description ?? '');
            setGroupDraftServers([...current.server_ids]);
            setGroupDraftVars(recordToRows(current.group_vars));
        }
    }, [groups, selectedGroupId]);

    const handleValidateCurrent = () => {
        const result = validatePlaybookYaml(currentYaml);
        setValidations((prev) => ({ ...prev, [selectedPlaybook.id]: result }));
        if (result.valid && result.diagnostics.length === 0) {
            toast.success('ansible-playbook --syntax-check & lint passed with 0 issues');
        } else if (result.valid) {
            toast.info(`Syntax valid with ${result.diagnostics.length} lint warning(s)`);
        } else {
            toast.error('Playbook validation failed — fix errors before saving');
        }
    };

    const handleValidateNew = () => {
        const result = validatePlaybookYaml(newYaml);
        setNewValidation(result);
        if (result.valid) {
            toast.success('New playbook YAML validated — ready to create');
        } else {
            toast.error('Validation failed — fix errors and re-validate before creating');
        }
    };

    const handleCreatePlaybook = () => {
        if (!isNewValidated || !newValidation) {
            toast.error('Validate the playbook YAML before creating');
            return;
        }
        const title = newName.trim() || 'Docker Prune Weekly';
        const created: MockPlaybook = {
            id: `pb-${Date.now()}`,
            name: title,
            description: newDescription.trim() || 'Managed Ansible playbook stored in SQLite.',
            isBuiltin: false,
            lastRunStatus: 'pending',
            lastRunAt: 'Never',
            yaml: newYaml,
        };
        setPlaybooks((prev) => [created, ...prev]);
        setYamlDrafts((prev) => ({ ...prev, [created.id]: created.yaml }));
        setValidations((prev) => ({ ...prev, [created.id]: newValidation }));
        setSelectedPlaybookId(created.id);
        setNewName('');
        setNewDescription('');
        setNewYaml(NEW_PLAYBOOK_STARTER);
        setNewValidation(null);
        setCreatePbOpen(false);
        toast.success(`Created playbook "${title}"`);
    };

    const handleSaveYaml = () => {
        if (!canSaveCurrent) {
            toast.error('Validate your changes before saving');
            return;
        }
        setPlaybooks((prev) => prev.map((pb) => (pb.id === selectedPlaybook.id ? { ...pb, yaml: currentYaml } : pb)));
        toast.success(`Saved validated YAML for "${selectedPlaybook.name}"`);
    };

    const handleLaunchRun = () => {
        const created: MockAnsibleRun = {
            id: `run-${Date.now()}`,
            playbookId: selectedPlaybook.id,
            playbookName: selectedPlaybook.name,
            targetLabel: `Group: ${targetGroup}`,
            checkMode,
            status: 'succeeded',
            duration: '8s',
            startedAt: 'Just now',
            recap: [
                { host: 'pve-docker-01', ok: 3, changed: checkMode ? 0 : 1, unreachable: 0, failed: 0 },
                { host: 'rpi5-edge', ok: 3, changed: 0, unreachable: 0, failed: 0 },
            ],
            output: [
                `$ ansible-playbook -i /tmp/ansible-run/inventory.yml playbook.yml${checkMode ? ' --check --diff' : ''}${tags ? ` --tags ${tags}` : ''}`,
                `PLAY [${selectedPlaybook.name}] ********************************************`,
                '',
                'TASK [Gathering Facts] *********************************************************',
                'ok: [pve-docker-01]',
                'ok: [rpi5-edge]',
                '',
                'TASK [Apply target configuration] **********************************************',
                checkMode ? 'ok: [pve-docker-01] (check mode)' : 'changed: [pve-docker-01]',
                'ok: [rpi5-edge]',
                '',
                'PLAY RECAP *********************************************************************',
                `pve-docker-01              : ok=3    changed=${checkMode ? 0 : 1}    unreachable=0    failed=0    skipped=0`,
                'rpi5-edge                  : ok=3    changed=0    unreachable=0    failed=0    skipped=0',
            ],
        };
        setRuns((prev) => [created, ...prev]);
        setSelectedRunId(created.id);
        setPlaybooks((prev) =>
            prev.map((pb) =>
                pb.id === selectedPlaybook.id ? { ...pb, lastRunStatus: 'succeeded', lastRunAt: 'Just now' } : pb,
            ),
        );
        setRunDialogOpen(false);
        setActiveTab('runs');
        toast.success(`Playbook "${selectedPlaybook.name}" finished (${checkMode ? 'dry run' : 'applied'})`);
    };

    const handleCreateGroup = () => {
        const slug = newGroupName.trim();
        if (!slug) {
            toast.error('Enter a valid lowercase Ansible group name (e.g. docker-hosts).');
            return;
        }
        router.post(
            '/inventory-groups',
            {
                name: slug,
                description: newGroupDesc.trim() || null,
                group_vars_json: {},
                server_ids: [],
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setNewGroupName('');
                    setNewGroupDesc('');
                    setCreateGroupOpen(false);
                },
            },
        );
    };

    const toggleGroupServer = (serverId: string, checked: boolean) => {
        setGroupDraftServers((prev) => {
            if (checked) {
                return prev.includes(serverId) ? prev : [...prev, serverId];
            }
            return prev.filter((id) => id !== serverId);
        });
    };

    const addVarRow = () => {
        setGroupDraftVars((prev) => [...prev, { id: `var-${Date.now()}`, key: '', type: 'string', value: '' }]);
    };

    const updateVarRow = (id: string, patch: Partial<EditableVarRow>) => {
        setGroupDraftVars((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    };

    const removeVarRow = (id: string) => {
        setGroupDraftVars((prev) => prev.filter((row) => row.id !== id));
    };

    const handleSaveGroup = () => {
        if (!selectedGroup) {
            return;
        }
        const nextVars = rowsToRecord(groupDraftVars);
        router.patch(
            `/inventory-groups/${selectedGroup.id}`,
            {
                description: groupDraftDesc.trim() || null,
                server_ids: groupDraftServers,
                group_vars_json: nextVars,
            },
            { preserveScroll: true },
        );
    };

    const handleDeleteGroup = (group: InventoryGroupSummary) => {
        router.delete(`/inventory-groups/${group.id}`, { preserveScroll: true });
    };

    const liveInventoryYaml = useMemo(() => {
        if (!selectedGroup) {
            return '';
        }
        return renderInventoryPreview(selectedGroup.name, groupDraftServers, rowsToRecord(groupDraftVars), servers);
    }, [selectedGroup, groupDraftServers, groupDraftVars, servers]);

    return (
        <AppLayout breadcrumbs={[{ label: 'Command Center', href: '/' }, { label: 'Automation' }]}>
            <Head title="Automation · Labstead" />

            <PageHeader
                title="Automation"
                description="Author and validate SQLite-managed Ansible playbooks, organize dynamic inventory groups, and inspect execution logs."
                actions={
                    activeTab === 'inventory' ? (
                        <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus data-icon="inline-start" />
                                    New Group
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Create Inventory Group</DialogTitle>
                                    <DialogDescription>
                                        Use a valid Ansible group slug (lowercase letters, digits, hyphens).
                                    </DialogDescription>
                                </DialogHeader>
                                <FieldGroup>
                                    <Field>
                                        <FieldLabel htmlFor="group-name">Group Slug</FieldLabel>
                                        <Input
                                            id="group-name"
                                            placeholder="proxmox-vms"
                                            value={newGroupName}
                                            onChange={(e) => setNewGroupName(e.target.value)}
                                        />
                                        <FieldDescription>
                                            Appears under all.children.&lt;slug&gt; in dynamic inventory.yml.
                                        </FieldDescription>
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="group-desc">Description</FieldLabel>
                                        <Textarea
                                            id="group-desc"
                                            placeholder="Ubuntu Docker VMs running on Proxmox"
                                            value={newGroupDesc}
                                            onChange={(e) => setNewGroupDesc(e.target.value)}
                                        />
                                    </Field>
                                </FieldGroup>
                                <DialogFooter>
                                    <Button onClick={handleCreateGroup}>Create Group</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <>
                            <Dialog
                                open={createPbOpen}
                                onOpenChange={(open) => {
                                    setCreatePbOpen(open);
                                    if (!open) {
                                        setNewValidation(null);
                                    }
                                }}
                            >
                                <DialogTrigger asChild>
                                    <Button variant="outline" size="sm">
                                        <Plus data-icon="inline-start" />
                                        New Playbook
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-xl">
                                    <DialogHeader>
                                        <DialogTitle>Create Ansible Playbook</DialogTitle>
                                        <DialogDescription>
                                            Validated via ansible-playbook --syntax-check (+ optional ansible-lint) and
                                            stored in SQLite.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <FieldGroup>
                                        <Field>
                                            <FieldLabel htmlFor="pb-name">Playbook Name</FieldLabel>
                                            <Input
                                                id="pb-name"
                                                placeholder="Docker Prune Weekly"
                                                value={newName}
                                                onChange={(e) => setNewName(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="pb-desc">Description</FieldLabel>
                                            <Input
                                                id="pb-desc"
                                                placeholder="Cleans unused Docker build cache across docker-hosts"
                                                value={newDescription}
                                                onChange={(e) => setNewDescription(e.target.value)}
                                            />
                                        </Field>
                                        <Field>
                                            <FieldLabel htmlFor="pb-yaml">Playbook YAML</FieldLabel>
                                            <Textarea
                                                id="pb-yaml"
                                                rows={8}
                                                className="font-mono text-xs"
                                                value={newYaml}
                                                onChange={(e) => {
                                                    setNewYaml(e.target.value);
                                                    setNewValidation(null);
                                                }}
                                            />
                                        </Field>
                                    </FieldGroup>

                                    {newValidation ? <ValidationSummary result={newValidation} /> : null}

                                    <DialogFooter className="items-center sm:justify-between">
                                        <span className="text-muted-foreground text-xs">
                                            {!newValidation
                                                ? 'Validate YAML before creating'
                                                : !newValidation.valid
                                                  ? 'Fix errors and re-validate to create'
                                                  : 'Validated — ready to create'}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <Button variant="outline" onClick={handleValidateNew}>
                                                <ShieldCheck data-icon="inline-start" />
                                                Validate
                                            </Button>
                                            <Button disabled={!isNewValidated} onClick={handleCreatePlaybook}>
                                                Create Playbook
                                            </Button>
                                        </div>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>

                            <Button size="sm" onClick={() => setRunDialogOpen(true)}>
                                <Play data-icon="inline-start" />
                                Run Playbook
                            </Button>
                        </>
                    )
                }
            />

            <Tabs
                value={activeTab}
                onValueChange={(value) => setActiveTab(value as AutomationTab)}
                className="flex flex-col gap-4"
            >
                <TabsList className="w-fit">
                    <TabsTrigger value="playbooks" className="gap-1.5 text-xs">
                        <FileCode2 className="size-3.5" />
                        Playbooks IDE ({playbooks.length})
                    </TabsTrigger>
                    <TabsTrigger value="inventory" className="gap-1.5 text-xs">
                        <Layers className="size-3.5" />
                        Inventory Groups ({groups.length})
                    </TabsTrigger>
                    <TabsTrigger value="runs" className="gap-1.5 text-xs">
                        <History className="size-3.5" />
                        Run History ({runs.length})
                    </TabsTrigger>
                </TabsList>

                {/* Tab 1: Playbooks IDE */}
                <TabsContent value="playbooks" className="mt-0">
                    <div className="bg-card grid min-h-[580px] overflow-hidden rounded-lg border lg:grid-cols-[290px_minmax(0,1fr)]">
                        <aside className="flex flex-col border-b lg:border-r lg:border-b-0">
                            <div className="border-b p-3">
                                <div className="relative">
                                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                                    <Input
                                        placeholder="Search playbooks..."
                                        value={playbookSearch}
                                        onChange={(e) => setPlaybookSearch(e.target.value)}
                                        className="h-8 pl-8 text-xs"
                                    />
                                </div>
                            </div>

                            <ScrollArea className="flex-1">
                                <div className="divide-y">
                                    {filteredPlaybooks.map((pb) => {
                                        const active = selectedPlaybook.id === pb.id;
                                        const dirty = (yamlDrafts[pb.id] ?? pb.yaml) !== pb.yaml;
                                        return (
                                            <button
                                                key={pb.id}
                                                type="button"
                                                onClick={() => setSelectedPlaybookId(pb.id)}
                                                className={cn(
                                                    'hover:bg-accent/50 flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors',
                                                    active && 'bg-accent/70',
                                                )}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate text-[13px] font-medium">
                                                        {pb.name}
                                                        {dirty ? ' *' : ''}
                                                    </span>
                                                    {pb.isBuiltin ? (
                                                        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                                                            Built-in
                                                        </Badge>
                                                    ) : pb.cronSchedule ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="h-4 px-1.5 font-mono text-[10px] font-normal"
                                                        >
                                                            {pb.cronSchedule}
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                                <span className="text-muted-foreground line-clamp-2 text-xs">
                                                    {pb.description}
                                                </span>
                                                <div className="flex items-center justify-between pt-0.5">
                                                    <StatusBadge status={pb.lastRunStatus} />
                                                    <span className="text-muted-foreground font-mono text-[10px]">
                                                        {pb.lastRunAt}
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </ScrollArea>
                        </aside>

                        <section className="flex min-w-0 flex-col">
                            <div className="flex flex-col justify-between gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center">
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-sm font-semibold">{selectedPlaybook.name}</h2>
                                        <Badge variant="outline" className="font-mono text-[10px] font-normal">
                                            playbook.yml
                                        </Badge>
                                        <StatusBadge status={selectedPlaybook.lastRunStatus} />
                                    </div>
                                    <p className="text-muted-foreground truncate text-xs">
                                        {selectedPlaybook.description}
                                    </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                    <Button
                                        variant={hasUnsavedYaml && !isCurrentValidated ? 'default' : 'outline'}
                                        size="sm"
                                        onClick={handleValidateCurrent}
                                    >
                                        <ShieldCheck data-icon="inline-start" />
                                        Validate
                                    </Button>
                                    {!selectedPlaybook.isBuiltin ? (
                                        <Button size="sm" disabled={!canSaveCurrent} onClick={handleSaveYaml}>
                                            <Save data-icon="inline-start" />
                                            Save
                                        </Button>
                                    ) : null}
                                    <Button variant="outline" size="sm" onClick={() => setRunDialogOpen(true)}>
                                        <Terminal data-icon="inline-start" />
                                        Run
                                    </Button>
                                </div>
                            </div>

                            <div className="flex flex-1 flex-col gap-4 p-5">
                                <Textarea
                                    rows={16}
                                    readOnly={selectedPlaybook.isBuiltin}
                                    value={currentYaml}
                                    onChange={(e) =>
                                        setYamlDrafts((prev) => ({
                                            ...prev,
                                            [selectedPlaybook.id]: e.target.value,
                                        }))
                                    }
                                    className="bg-console text-console-foreground flex-1 font-mono text-xs leading-relaxed"
                                />

                                {currentValidation ? <ValidationSummary result={currentValidation} /> : null}
                            </div>

                            <div className="text-muted-foreground flex items-center justify-between border-t px-5 py-2.5 text-xs">
                                <span>
                                    {selectedPlaybook.isBuiltin
                                        ? 'Built-in protected template (read-only).'
                                        : !hasUnsavedYaml
                                          ? 'All changes saved in SQLite.'
                                          : currentValidation?.yamlSnapshot === currentYaml
                                            ? currentValidation.valid
                                                ? 'Syntax & lint verified — ready to save.'
                                                : 'Validation failed — resolve errors before saving.'
                                            : 'Unsaved edits — run Validate before saving.'}
                                </span>
                                <span className="font-mono text-[11px]">{currentYaml.split('\n').length} lines</span>
                            </div>
                        </section>
                    </div>
                </TabsContent>

                {/* Tab 2: Inventory Groups 3-Pane Workbench */}
                <TabsContent value="inventory" className="mt-0">
                    <div className="bg-card grid min-h-[580px] overflow-hidden rounded-lg border lg:grid-cols-[240px_minmax(0,1fr)_330px]">
                        {/* Left Group Rail */}
                        <aside className="flex flex-col border-b lg:border-r lg:border-b-0">
                            <div className="flex items-center justify-between border-b px-3.5 py-2.5">
                                <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                                    Groups
                                </span>
                                <span className="text-muted-foreground font-mono text-[11px]">{groups.length}</span>
                            </div>
                            <ScrollArea className="flex-1">
                                <div className="divide-y">
                                    {groups.map((group) => {
                                        const active = selectedGroup?.id === group.id;
                                        return (
                                            <button
                                                key={group.id}
                                                type="button"
                                                onClick={() => selectGroup(group)}
                                                className={cn(
                                                    'hover:bg-accent/50 flex w-full flex-col gap-1 px-3.5 py-3 text-left transition-colors',
                                                    active && 'bg-accent/70',
                                                )}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate font-mono text-[13px] font-medium">
                                                        {group.name}
                                                    </span>
                                                    <Badge
                                                        variant="outline"
                                                        className="h-4 px-1.5 font-mono text-[10px] font-normal"
                                                    >
                                                        {group.server_ids.length} hosts
                                                    </Badge>
                                                </div>
                                                <span className="text-muted-foreground line-clamp-1 text-xs">
                                                    {group.description ?? 'No description'}
                                                </span>
                                                <span className="text-muted-foreground font-mono text-[10px]">
                                                    {Object.keys(group.group_vars).length} group_vars
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </ScrollArea>
                        </aside>

                        {/* Center Group Editor */}
                        {selectedGroup ? (
                            <section className="flex min-w-0 flex-col border-b lg:border-r lg:border-b-0">
                                <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
                                    <div className="flex flex-col gap-0.5">
                                        <h2 className="font-mono text-sm font-semibold">{selectedGroup.name}</h2>
                                        <span className="text-muted-foreground text-xs">
                                            Edit member servers and typed group_vars (host_vars override group_vars).
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => handleDeleteGroup(selectedGroup)}
                                        >
                                            <Trash2 data-icon="inline-start" />
                                            Delete
                                        </Button>
                                        <Button size="sm" onClick={handleSaveGroup}>
                                            <Save data-icon="inline-start" />
                                            Save Group
                                        </Button>
                                    </div>
                                </div>

                                <ScrollArea className="flex-1">
                                    <div className="flex flex-col gap-5 p-5">
                                        <FieldGroup>
                                            <Field>
                                                <FieldLabel htmlFor="inv-group-desc">Description</FieldLabel>
                                                <Input
                                                    id="inv-group-desc"
                                                    value={groupDraftDesc}
                                                    onChange={(e) => setGroupDraftDesc(e.target.value)}
                                                />
                                            </Field>
                                        </FieldGroup>

                                        <Separator />

                                        <div className="flex flex-col gap-2.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-semibold">
                                                    Member Servers ({groupDraftServers.length})
                                                </span>
                                            </div>
                                            <div className="grid gap-2 sm:grid-cols-2">
                                                {servers.map((server) => {
                                                    const checked = groupDraftServers.includes(server.id);
                                                    return (
                                                        <label
                                                            key={server.id}
                                                            className={cn(
                                                                'hover:bg-accent/40 flex cursor-pointer items-center justify-between gap-2.5 rounded-md border px-3 py-2.5 transition-colors',
                                                                checked && 'bg-accent/40 border-foreground/25',
                                                            )}
                                                        >
                                                            <div className="flex min-w-0 items-center gap-2.5">
                                                                <Checkbox
                                                                    checked={checked}
                                                                    onCheckedChange={(state) =>
                                                                        toggleGroupServer(server.id, state === true)
                                                                    }
                                                                />
                                                                <div className="flex min-w-0 flex-col">
                                                                    <span className="truncate font-mono text-xs font-medium">
                                                                        {server.name}
                                                                    </span>
                                                                    <span className="text-muted-foreground truncate font-mono text-[10px]">
                                                                        {server.ip_address ??
                                                                            server.hostname ??
                                                                            'unset'}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <Badge
                                                                variant="outline"
                                                                className="h-4 px-1.5 font-mono text-[10px] font-normal"
                                                            >
                                                                {server.arch ?? 'linux'}
                                                            </Badge>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <Separator />

                                        <div className="flex flex-col gap-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-semibold">
                                                    Typed Group Variables ({groupDraftVars.length})
                                                </span>
                                                <Button type="button" variant="outline" size="sm" onClick={addVarRow}>
                                                    <Plus data-icon="inline-start" />
                                                    Add Variable
                                                </Button>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                {groupDraftVars.map((row) => (
                                                    <div
                                                        key={row.id}
                                                        className="grid grid-cols-[1fr_92px_1fr_32px] items-center gap-2"
                                                    >
                                                        <Input
                                                            placeholder="var_name"
                                                            className="h-8 font-mono text-xs"
                                                            value={row.key}
                                                            onChange={(e) =>
                                                                updateVarRow(row.id, { key: e.target.value })
                                                            }
                                                        />
                                                        <Select
                                                            value={row.type}
                                                            onValueChange={(nextType) => {
                                                                const typed = nextType as VarType;
                                                                updateVarRow(row.id, {
                                                                    type: typed,
                                                                    value:
                                                                        typed === 'boolean'
                                                                            ? 'true'
                                                                            : typed === 'number'
                                                                              ? '0'
                                                                              : row.value,
                                                                });
                                                            }}
                                                        >
                                                            <SelectTrigger className="h-8 font-mono text-xs">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectGroup>
                                                                    <SelectItem value="string">string</SelectItem>
                                                                    <SelectItem value="number">number</SelectItem>
                                                                    <SelectItem value="boolean">bool</SelectItem>
                                                                </SelectGroup>
                                                            </SelectContent>
                                                        </Select>
                                                        {row.type === 'boolean' ? (
                                                            <Select
                                                                value={row.value === 'true' ? 'true' : 'false'}
                                                                onValueChange={(val) =>
                                                                    updateVarRow(row.id, { value: val })
                                                                }
                                                            >
                                                                <SelectTrigger className="h-8 font-mono text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectGroup>
                                                                        <SelectItem value="true">true</SelectItem>
                                                                        <SelectItem value="false">false</SelectItem>
                                                                    </SelectGroup>
                                                                </SelectContent>
                                                            </Select>
                                                        ) : (
                                                            <Input
                                                                type={row.type === 'number' ? 'number' : 'text'}
                                                                placeholder="value"
                                                                className="h-8 font-mono text-xs"
                                                                value={row.value}
                                                                onChange={(e) =>
                                                                    updateVarRow(row.id, { value: e.target.value })
                                                                }
                                                            />
                                                        )}
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="size-8"
                                                            aria-label="Remove variable"
                                                            onClick={() => removeVarRow(row.id)}
                                                        >
                                                            <Trash2 className="size-3.5" />
                                                        </Button>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </ScrollArea>
                            </section>
                        ) : null}

                        {/* Right Live inventory.yml Preview */}
                        <aside className="bg-console text-console-foreground flex flex-col">
                            <div className="bg-card text-card-foreground flex items-center justify-between border-b px-3.5 py-2.5">
                                <span className="font-mono text-xs font-medium">Live inventory.yml</span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => {
                                        void navigator.clipboard?.writeText(liveInventoryYaml);
                                        toast.success('Copied synthesized inventory.yml');
                                    }}
                                >
                                    <Copy data-icon="inline-start" />
                                    Copy
                                </Button>
                            </div>
                            <ScrollArea className="flex-1 p-4">
                                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                                    {liveInventoryYaml}
                                </pre>
                            </ScrollArea>
                        </aside>
                    </div>
                </TabsContent>

                {/* Tab 3: Run History */}
                <TabsContent value="runs" className="mt-0">
                    <div className="bg-card grid min-h-[560px] overflow-hidden rounded-lg border lg:grid-cols-[310px_minmax(0,1fr)]">
                        <aside className="flex flex-col border-b lg:border-r lg:border-b-0">
                            <div className="flex items-center justify-between border-b px-3.5 py-2.5">
                                <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                                    Recent Runs
                                </span>
                                <span className="text-muted-foreground font-mono text-[11px]">{runs.length}</span>
                            </div>
                            <ScrollArea className="flex-1">
                                <div className="divide-y">
                                    {runs.map((run) => {
                                        const active = selectedRun?.id === run.id;
                                        return (
                                            <button
                                                key={run.id}
                                                type="button"
                                                onClick={() => setSelectedRunId(run.id)}
                                                className={cn(
                                                    'hover:bg-accent/50 flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors',
                                                    active && 'bg-accent/70',
                                                )}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate text-[13px] font-medium">
                                                        {run.playbookName}
                                                    </span>
                                                    <StatusBadge status={run.status} />
                                                </div>
                                                <div className="text-muted-foreground flex items-center justify-between font-mono text-[11px]">
                                                    <span className="truncate">{run.targetLabel}</span>
                                                    <span className="shrink-0">
                                                        {run.duration} · {run.startedAt}
                                                    </span>
                                                </div>
                                                {run.checkMode ? (
                                                    <Badge
                                                        variant="outline"
                                                        className="h-4 w-fit px-1.5 font-mono text-[10px] font-normal"
                                                    >
                                                        --check --diff
                                                    </Badge>
                                                ) : null}
                                            </button>
                                        );
                                    })}
                                </div>
                            </ScrollArea>
                        </aside>

                        <section className="flex min-w-0 flex-col gap-4 p-5">
                            {selectedRun ? (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-col gap-0.5">
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-sm font-semibold">{selectedRun.playbookName}</h2>
                                                <StatusBadge status={selectedRun.status} />
                                                {selectedRun.checkMode ? (
                                                    <Badge
                                                        variant="secondary"
                                                        className="font-mono text-[10px] font-normal"
                                                    >
                                                        dry run
                                                    </Badge>
                                                ) : null}
                                            </div>
                                            <span className="text-muted-foreground font-mono text-xs">
                                                {selectedRun.targetLabel} · {selectedRun.startedAt} ·{' '}
                                                {selectedRun.duration}
                                            </span>
                                        </div>
                                        <Button variant="outline" size="sm" onClick={() => setRunDialogOpen(true)}>
                                            <Play data-icon="inline-start" />
                                            Re-run
                                        </Button>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        {selectedRun.recap.map((host) => (
                                            <Badge
                                                key={host.host}
                                                variant="outline"
                                                className="gap-1.5 font-mono text-xs font-normal"
                                            >
                                                <ShieldCheck className="size-3" />
                                                {host.host}: ok={host.ok} changed={host.changed} failed={host.failed}
                                            </Badge>
                                        ))}
                                    </div>

                                    <LogConsole
                                        title={`${selectedRun.playbookName} · ${selectedRun.targetLabel}`}
                                        badge={`${selectedRun.duration} · Reverb stream`}
                                        lines={selectedRun.output}
                                        heightClass="h-[380px]"
                                    />
                                </>
                            ) : (
                                <EmptyState
                                    icon={<History className="size-4" />}
                                    title="No runs yet"
                                    description="Launch a playbook to stream live ANSI output and host recaps here."
                                />
                            )}
                        </section>
                    </div>
                </TabsContent>
            </Tabs>

            <Dialog open={runDialogOpen} onOpenChange={setRunDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Run {selectedPlaybook.name}</DialogTitle>
                        <DialogDescription>
                            Executes ansible-playbook via laravel::process using RAII 0600 ephemeral SSH keys.
                        </DialogDescription>
                    </DialogHeader>
                    <FieldGroup>
                        <Field>
                            <FieldLabel htmlFor="run-target">Target Inventory Group</FieldLabel>
                            <Select value={targetGroup} onValueChange={setTargetGroup}>
                                <SelectTrigger id="run-target">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        {groups.map((g) => (
                                            <SelectItem key={g.id} value={g.name}>
                                                {g.name} ({g.server_ids.length} servers)
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="run-tags">Ansible Tags (optional)</FieldLabel>
                            <Input
                                id="run-tags"
                                placeholder="docker,security"
                                value={tags}
                                onChange={(e) => setTags(e.target.value)}
                            />
                            <FieldDescription>
                                Passed as explicit argv --tags without shell interpolation.
                            </FieldDescription>
                        </Field>
                        <Field orientation="horizontal">
                            <Switch id="run-check" checked={checkMode} onCheckedChange={setCheckMode} />
                            <FieldLabel htmlFor="run-check">Dry run (--check --diff)</FieldLabel>
                        </Field>
                    </FieldGroup>
                    <DialogFooter>
                        <Button onClick={handleLaunchRun}>
                            <Play data-icon="inline-start" />
                            Start Run
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

function ValidationSummary({ result }: { result: ValidationResult }) {
    const errorCount = result.diagnostics.filter((d) => d.severity === 'error').length;
    const warningCount = result.diagnostics.filter((d) => d.severity === 'warning').length;

    return (
        <Alert variant={result.valid ? 'default' : 'destructive'}>
            {result.valid ? <CheckCircle2 /> : <AlertCircle />}
            <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                <span>
                    {result.valid
                        ? warningCount > 0
                            ? `Syntax valid (${warningCount} lint warning${warningCount === 1 ? '' : 's'})`
                            : 'Playbook syntax & lint checks passed'
                        : `Validation failed (${errorCount} error${errorCount === 1 ? '' : 's'}, ${warningCount} warning${warningCount === 1 ? '' : 's'})`}
                </span>
                <span className="text-muted-foreground font-mono text-[11px] font-normal">
                    checked {result.checkedAt}
                </span>
            </AlertTitle>
            {result.diagnostics.length > 0 ? (
                <AlertDescription className="mt-2 flex flex-col gap-1.5">
                    {result.diagnostics.map((item, idx) => (
                        <div key={`${idx}-${item.rule}`} className="flex items-start gap-2 font-mono text-xs">
                            {item.severity === 'error' ? (
                                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                            ) : (
                                <TriangleAlert className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                            )}
                            <span className="flex-1">
                                {item.line ? `L${item.line} ` : ''}
                                <Badge variant="outline" className="mr-1.5 h-5 px-1.5 text-[10px] font-normal">
                                    {item.rule}
                                </Badge>
                                {item.message}
                            </span>
                        </div>
                    ))}
                </AlertDescription>
            ) : null}
        </Alert>
    );
}
