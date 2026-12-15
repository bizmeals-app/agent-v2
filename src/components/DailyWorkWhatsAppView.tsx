import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  LayoutGrid,
  List,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { BulkWhatsAppBroadcastPanel } from './BulkWhatsAppBroadcastPanel';
import { BroadcastBatchRecord } from '../utils/whatsappBroadcast';
import {
  DailyTaskItem,
  ProjectItem,
  TeamMemberItem,
  WorkTemplateItem,
  WorkspaceSettings,
} from '../types';
import {
  buildEmployeeWorkloadSummary,
  buildFollowUpNudgeMessage,
  buildWhatsAppDailyBrief,
  buildWhatsAppUrl,
  completedTasksToMatrix,
  formatRoleLabel,
  generateSafeId,
  matrixToCsv,
} from '../utils/erpLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';

interface DailyWorkWhatsAppViewProps {
  tasks: DailyTaskItem[];
  projects: ProjectItem[];
  teamMembers: TeamMemberItem[];
  settings: WorkspaceSettings;
  ownerId: string;
  initialWhatsAppMemberId?: string | null;
  onClearInitialWhatsApp?: () => void;
  onCreateTask: (task: DailyTaskItem) => Promise<void>;
  onUpdateTask: (
    taskId: string,
    updates: Partial<
      Pick<
        DailyTaskItem,
        | 'title'
        | 'projectName'
        | 'assigneeId'
        | 'assigneeName'
        | 'assigneePhone'
        | 'priority'
        | 'dueDate'
        | 'status'
        | 'workNotes'
        | 'guidance'
        | 'guidanceUrl'
        | 'completionNotes'
        | 'deliverableUrl'
        | 'completedBy'
        | 'completedAt'
        | 'followupCount'
        | 'whatsappSentAt'
      >
    >
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onOpenClientReport: (projectId?: string) => void;
  onDispatchBulkN8n?: (batch: BroadcastBatchRecord) => void;
  hasActiveN8nWorkflows?: boolean;
}

type WorkSubTab = 'assign_board' | 'followup_queue' | 'bulk_broadcast' | 'completed_log';
type TasksDisplayMode = 'table' | 'board';

const BOARD_COLUMNS: Array<{ status: DailyTaskItem['status']; label: string }> = [
  { status: 'assigned', label: 'Assigned' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'submitted', label: 'Awaiting Review' },
  { status: 'completed', label: 'Completed' },
];

export function DailyWorkWhatsAppView({
  tasks,
  projects,
  teamMembers,
  settings,
  ownerId,
  initialWhatsAppMemberId,
  onClearInitialWhatsApp,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onOpenClientReport,
  onDispatchBulkN8n,
  hasActiveN8nWorkflows,
}: DailyWorkWhatsAppViewProps) {
  const [subTab, setSubTab] = useState<WorkSubTab>(
    initialWhatsAppMemberId ? 'followup_queue' : 'assign_board'
  );
  const [displayMode, setDisplayMode] = useState<TasksDisplayMode>('table');
  const [statusFilter, setStatusFilter] = useState<'all' | DailyTaskItem['status']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  const [selectedBriefMemberId, setSelectedBriefMemberId] = useState<string>(
    initialWhatsAppMemberId ||
      teamMembers.find((m) => m.role !== 'admin')?.userId ||
      teamMembers[0]?.userId ||
      ''
  );
  const [messageMode, setMessageMode] = useState<'daily_brief' | 'followup_nudge'>('daily_brief');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Simple Client Work Intake & Assignment Form State
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [assigneeId, setAssigneeId] = useState(
    teamMembers.find((m) => m.role !== 'admin')?.userId || teamMembers[0]?.userId || ''
  );
  const [priority, setPriority] = useState<DailyTaskItem['priority']>('high');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [guidance, setGuidance] = useState('');
  const [guidanceUrl, setGuidanceUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline Edit Task Modal State
  const [editingTask, setEditingTask] = useState<DailyTaskItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [editPriority, setEditPriority] = useState<DailyTaskItem['priority']>('high');
  const [editDueDate, setEditDueDate] = useState('');
  const [editGuidance, setEditGuidance] = useState('');
  const [editGuidanceUrl, setEditGuidanceUrl] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const workloadSummaries = buildEmployeeWorkloadSummary(teamMembers, tasks);
  // Pin employees with active/open work to the top of the Daily Follow-Up Queue
  const sortedFollowUpSummaries = [...workloadSummaries].sort((a, b) => {
    const aOpen = a.activeTasks.length + a.submittedTasks.length;
    const bOpen = b.activeTasks.length + b.submittedTasks.length;
    if (bOpen !== aOpen) return bOpen - aOpen;
    return Number(b.needsFollowUp) - Number(a.needsFollowUp);
  });

  const activeBriefMemberId = initialWhatsAppMemberId || selectedBriefMemberId;
  const activeBriefMember =
    teamMembers.find((m) => m.userId === activeBriefMemberId) ||
    sortedFollowUpSummaries[0]?.member ||
    teamMembers[0] ||
    null;

  const filteredTasks = tasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (assigneeFilter !== 'all' && t.assigneeId !== assigneeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${t.title} ${t.projectName} ${t.assigneeName} ${t.guidance || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const briefTasks = activeBriefMember
    ? tasks.filter((t) => t.assigneeId === activeBriefMember.userId)
    : [];
  const todayStr = new Date().toISOString().slice(0, 10);

  const waOptions = {
    businessName: settings.businessName,
    greeting: settings.whatsappGreeting,
    footer: settings.whatsappFooter,
  };
  const generatedMessage = activeBriefMember
    ? messageMode === 'daily_brief'
      ? buildWhatsAppDailyBrief(activeBriefMember.fullName, briefTasks, todayStr, waOptions)
      : buildFollowUpNudgeMessage(activeBriefMember.fullName, briefTasks, waOptions)
    : '';
  const whatsappUrl = activeBriefMember
    ? buildWhatsAppUrl(activeBriefMember.whatsappPhone, generatedMessage)
    : '#';

  const applyTemplate = (tpl: WorkTemplateItem) => {
    const selectedProj = projects.find((p) => p.id === projectId) || projects[0];
    const suffix = selectedProj ? ` ${selectedProj.clientName}` : '';
    setTitle(`${tpl.titlePrefix}${suffix}`.trim().slice(0, 180));
    setPriority(tpl.defaultPriority);
    setGuidance(tpl.guidance);
    setGuidanceUrl(tpl.guidanceUrl || '');
    setFormError('');
  };

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (title.trim().length < 2) {
      setFormError('Deliverable title must be at least 2 characters.');
      return;
    }
    const cleanUrl = guidanceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setFormError('Reference link must start with http:// or https://.');
      return;
    }
    const project = projects.find((p) => p.id === projectId) || projects[0];
    const member = teamMembers.find((m) => m.userId === assigneeId) || teamMembers[0];
    if (!project) {
      setFormError('Create at least one project before assigning work.');
      return;
    }
    if (!member) {
      setFormError('Add at least one employee or freelancer before assigning work.');
      return;
    }

    const task: DailyTaskItem = {
      id: generateSafeId('task'),
      title: title.trim().slice(0, 180),
      projectId: project.id,
      projectName: project.name,
      assigneeId: member.userId,
      assigneeName: member.fullName,
      assigneePhone: member.whatsappPhone,
      priority,
      status: 'assigned',
      dueDate: dueDate || todayStr,
      workNotes: '',
      guidance: guidance.trim().slice(0, 1200) || undefined,
      guidanceUrl: cleanUrl.slice(0, 260) || undefined,
      followupCount: 0,
      ownerId,
    };

    setSaving(true);
    try {
      await onCreateTask(task);
      setTitle('');
      setGuidance('');
      setGuidanceUrl('');
      setSelectedBriefMemberId(member.userId);
      if (onClearInitialWhatsApp) onClearInitialWhatsApp();
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (task: DailyTaskItem) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditAssigneeId(task.assigneeId);
    setEditPriority(task.priority);
    setEditDueDate(task.dueDate);
    setEditGuidance(task.guidance || '');
    setEditGuidanceUrl(task.guidanceUrl || '');
    setEditError('');
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    setEditError('');
    if (editTitle.trim().length < 2) {
      setEditError('Deliverable title must be at least 2 characters.');
      return;
    }
    const cleanUrl = editGuidanceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setEditError('Reference link must start with http:// or https://.');
      return;
    }
    const assignedMember =
      teamMembers.find((m) => m.userId === editAssigneeId) ||
      teamMembers.find((m) => m.userId === editingTask.assigneeId);

    setEditSaving(true);
    try {
      await onUpdateTask(editingTask.id, {
        title: editTitle.trim().slice(0, 180),
        assigneeId: assignedMember ? assignedMember.userId : editingTask.assigneeId,
        assigneeName: assignedMember ? assignedMember.fullName : editingTask.assigneeName,
        assigneePhone: assignedMember ? assignedMember.whatsappPhone : editingTask.assigneePhone,
        priority: editPriority,
        dueDate: editDueDate || editingTask.dueDate,
        guidance: editGuidance.trim().slice(0, 1200),
        guidanceUrl: cleanUrl.slice(0, 260),
      });
      setEditingTask(null);
    } finally {
      setEditSaving(false);
    }
  };

  const handleStatusChange = async (task: DailyTaskItem, nextStatus: DailyTaskItem['status']) => {
    if (nextStatus === 'completed') {
      const nowStamp = `${todayStr} ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
      await onUpdateTask(task.id, {
        status: 'completed',
        completedBy: task.completedBy || task.assigneeName,
        completedAt: task.completedAt || nowStamp,
        completionNotes: task.completionNotes || 'Approved and marked completed by Admin.',
      });
    } else {
      await onUpdateTask(task.id, { status: nextStatus });
    }
  };

  const handleLogFollowUpForMember = async (memberUserId: string) => {
    const stamp = `Sent ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    const open = tasks.filter(
      (t) => t.assigneeId === memberUserId && t.status !== 'completed'
    );
    await Promise.all(
      open.map((t) =>
        onUpdateTask(t.id, {
          whatsappSentAt: stamp,
          followupCount: (t.followupCount || 0) + 1,
        })
      )
    );
  };

  const handleLogBroadcastForMembers = async (memberUserIds: string[]) => {
    const idSet = new Set(memberUserIds);
    const stamp = `Broadcast ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    const open = tasks.filter((t) => idSet.has(t.assigneeId) && t.status !== 'completed');
    await Promise.all(
      open.map((t) =>
        onUpdateTask(t.id, {
          whatsappSentAt: stamp,
          followupCount: (t.followupCount || 0) + 1,
        })
      )
    );
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleExportCompletedCsv = () => {
    const csv = matrixToCsv(completedTasksToMatrix(tasks));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'completed-work-ledger.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const needsFollowUpCount = workloadSummaries.filter((w) => w.needsFollowUp).length;

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation + Client Report Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('assign_board')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'assign_board'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Assign &amp; Who Handles What
          </button>
          <button
            type="button"
            onClick={() => setSubTab('followup_queue')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'followup_queue'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily Follow-Up Queue ({needsFollowUpCount} pending)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bulk_broadcast')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'bulk_broadcast'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 text-emerald-700" />
            Bulk Broadcast
          </button>
          <button
            type="button"
            onClick={() => setSubTab('completed_log')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'completed_log'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Completed Work Log ({completedTasks.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenClientReport(projects[0]?.id)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-4 h-4 text-blue-700" />
          Client Delivery Report
        </button>
      </div>

      {/* TAB 1: Client Work Intake + Who Handles What Board */}
      {subTab === 'assign_board' && (
        <div key="tab-assign-board" className="erp-view-enter space-y-6">
          {/* Quick Client Brief -> Assign Employee Form */}
          <form
            onSubmit={handleAssignTask}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Client Work Intake &amp; Simple Assignment
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a reusable template or type a brief once—automatically queues into the employee&apos;s portal and WhatsApp follow-up.
                </p>
              </div>
            </div>

            {/* 1-Click Reusable Custom Work Templates */}
            {settings.workTemplates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Quick templates:</span>
                {settings.workTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    + {tpl.name}
                  </button>
                ))}
              </div>
            )}

            {formError && (
              <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label htmlFor="task-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Client Work / Deliverable Title *
                </label>
                <input
                  id="task-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Design 3 Instagram Reels for MetroMart launch"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  required
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="task-assignee" className="block text-xs font-medium text-slate-700 mb-1">
                  Assign to Employee / Freelancer
                </label>
                <select
                  id="task-assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.userId}>
                      {m.fullName} ({formatRoleLabel(m.role)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="task-project" className="block text-xs font-medium text-slate-700 mb-1">
                  Client Project
                </label>
                <select
                  id="task-project"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.clientName} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label htmlFor="task-guidance" className="block text-xs font-medium text-slate-700 mb-1">
                  Shared Guidance &amp; Creative / Field Instructions
                </label>
                <input
                  id="task-guidance"
                  type="text"
                  value={guidance}
                  onChange={(e) => setGuidance(e.target.value)}
                  placeholder="Step-by-step guidance shown in Employee Portal & WhatsApp brief..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="task-guidance-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Reference / Brand Guide URL
                </label>
                <input
                  id="task-guidance-url"
                  type="url"
                  value={guidanceUrl}
                  onChange={(e) => setGuidanceUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="task-due" className="block text-xs font-medium text-slate-700 mb-1">
                  Due Date
                </label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="task-priority" className="sr-only">
                  Priority
                </label>
                <div className="flex gap-2">
                  <select
                    id="task-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as DailyTaskItem['priority'])}
                    className="w-20 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Med</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    Assign
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Who Is Handling What — Employee & Freelancer Workload Board */}
          <section className="space-y-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Who Is Handling What (Live Workload Board)
              </h3>
              <p className="text-xs text-slate-500">
                See each employee or freelancer&apos;s active work, spot who is free for new deliverables, and trigger WhatsApp follow-ups in one click.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {workloadSummaries.map((item, idx) => (
                <div
                  key={item.member.id}
                  className={`erp-card-enter ${getStaggerClass(idx)} bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {item.member.fullName}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatRoleLabel(item.member.role)} <span aria-hidden="true">·</span>{' '}
                          {item.member.department}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          item.availability === 'available'
                            ? 'text-emerald-700'
                            : item.availability === 'heavy'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {item.availability === 'available'
                          ? 'Ready for work'
                          : `${item.activeTasks.length} active`}
                      </span>
                    </div>

                    {item.activeTasks.length === 0 && item.submittedTasks.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">
                        No pending tasks — available to assign next client deliverable.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {[...item.activeTasks, ...item.submittedTasks].map((task) => (
                          <li
                            key={task.id}
                            className="text-xs pb-2 border-b border-slate-100 last:border-b-0 last:pb-0"
                          >
                            <div className="font-medium text-slate-900">{task.title}</div>
                            <div className="text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                              <span className="truncate">{task.projectName}</span>
                              <span className="font-mono whitespace-nowrap">Due {task.dueDate}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {item.completedTasks.length} completed
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAssigneeId(item.member.userId);
                          document.getElementById('task-title')?.focus();
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        Assign Next
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBriefMemberId(item.member.userId);
                          if (onClearInitialWhatsApp) onClearInitialWhatsApp();
                          setSubTab('followup_queue');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Follow Up
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Master All-Tasks Tracker with Search, Filter, Table vs Kanban Board & Inline Editing */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                  All Work Assignments ({filteredTasks.length})
                </h3>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <label htmlFor="work-search-input" className="sr-only">
                    Search work assignments
                  </label>
                  <input
                    id="work-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search work, project, or person..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-56 focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <label htmlFor="work-assignee-filter" className="sr-only">
                  Filter by employee
                </label>
                <select
                  id="work-assignee-filter"
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
                >
                  <option value="all">All Team Members</option>
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.userId}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {displayMode === 'table' && (
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['all', 'assigned', 'in_progress', 'submitted', 'completed'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            statusFilter === st
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {st === 'all'
                            ? 'All'
                            : st === 'in_progress'
                            ? 'In Progress'
                            : st.charAt(0).toUpperCase() + st.slice(1)}
                        </button>
                      )
                    )}
                  </div>
                )}

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('table')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      displayMode === 'table'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('board')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      displayMode === 'board'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Status Board
                  </button>
                </div>
              </div>
            </div>

            {displayMode === 'table' ? (
              <div key="mode-table" className="erp-view-enter overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 px-4">Deliverable &amp; Guidance</th>
                      <th className="py-2.5 px-3">Assigned To</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Follow-Up</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody
                    key={buildFilterTransitionKey(
                      `${statusFilter}-${assigneeFilter}`,
                      filteredTasks.map((t) => t.id)
                    )}
                    className="divide-y divide-slate-100 text-sm"
                  >
                    {filteredTasks.length === 0 ? (
                      <tr className="erp-list-item erp-stagger-0">
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                          No assignments match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTasks.map((task, idx) => (
                        <tr
                          key={task.id}
                          className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80 transition-colors`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{task.title}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {task.projectName} <span aria-hidden="true">·</span> Due{' '}
                              <span className="font-mono whitespace-nowrap">{task.dueDate}</span>
                              {task.guidance ? ` · Guidance attached` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                            {task.assigneeName}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <label htmlFor={`status-${task.id}`} className="sr-only">
                                Status for {task.title}
                              </label>
                              <select
                                id={`status-${task.id}`}
                                value={task.status}
                                onChange={(e) =>
                                  void handleStatusChange(
                                    task,
                                    e.target.value as DailyTaskItem['status']
                                  )
                                }
                                className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                              >
                                <option value="assigned">Assigned</option>
                                <option value="in_progress">In Progress</option>
                                <option value="submitted">Submitted</option>
                                <option value="completed">Completed</option>
                              </select>
                              {task.status === 'submitted' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(task, 'completed')}
                                  className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded whitespace-nowrap"
                                >
                                  Approve
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap font-mono">
                            {task.whatsappSentAt || 'Pending'} ({task.followupCount || 0}x)
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(task)}
                                aria-label={`Edit task ${task.title}`}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBriefMemberId(task.assigneeId);
                                  if (onClearInitialWhatsApp) onClearInitialWhatsApp();
                                  setSubTab('followup_queue');
                                }}
                                aria-label={`Open WhatsApp follow-up for ${task.assigneeName}`}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteTask(task.id)}
                                aria-label={`Delete task ${task.title}`}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Kanban Status Board View */
              <div
                key={`mode-board-${buildFilterTransitionKey(assigneeFilter, filteredTasks.map((t) => t.id))}`}
                className="erp-view-enter p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 bg-slate-50/50"
              >
                {BOARD_COLUMNS.map((col, colIdx) => {
                  const colTasks = filteredTasks.filter((t) => t.status === col.status);
                  return (
                    <div
                      key={col.status}
                      className={`erp-card-enter ${getStaggerClass(colIdx)} bg-white border border-slate-200 rounded-lg flex flex-col`}
                    >
                      <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">{col.label}</span>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          {colTasks.length}
                        </span>
                      </div>
                      <div className="p-2.5 space-y-2.5 flex-1">
                        {colTasks.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-6">No items</p>
                        ) : (
                          colTasks.map((task, idx) => (
                            <div
                              key={task.id}
                              className={`erp-list-item ${getStaggerClass(idx)} border border-slate-200 rounded-md p-3 space-y-2 bg-white`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-900 leading-snug">
                                  {task.title}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(task)}
                                  aria-label={`Edit task ${task.title}`}
                                  className="p-1 text-slate-400 hover:text-blue-700 rounded shrink-0"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {task.assigneeName} · <span className="font-mono">{task.dueDate}</span>
                              </p>
                              <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-medium capitalize ${
                                    task.priority === 'urgent'
                                      ? 'text-red-700'
                                      : task.priority === 'high'
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {task.priority}
                                </span>
                                {task.status !== 'completed' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleStatusChange(
                                        task,
                                        task.status === 'assigned'
                                          ? 'in_progress'
                                          : task.status === 'in_progress'
                                          ? 'submitted'
                                          : 'completed'
                                      )
                                    }
                                    className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                                  >
                                    {task.status === 'submitted' ? 'Approve →' : 'Advance →'}
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-medium text-emerald-700">
                                    Recorded
                                  </span>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Automated Daily Follow-Up Queue & WhatsApp Dispatcher */}
      {subTab === 'followup_queue' && (
        <div key="tab-followup-queue" className="erp-view-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Employee Follow-Up Checklist (Sorted by Open Work First) */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Daily Automated Follow-Up Queue
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Employees with open work are automatically pinned to the top—no manual calling or forgotten WhatsApp follow-ups.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('bulk_broadcast')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Megaphone className="w-3.5 h-3.5" />
                Bulk Broadcast
              </button>
            </div>

            <ul className="divide-y divide-slate-100">
              {sortedFollowUpSummaries.map((w, idx) => {
                const openCount = w.activeTasks.length + w.submittedTasks.length;
                const isSelected = activeBriefMember?.userId === w.member.userId;
                return (
                  <li
                    key={w.member.id}
                    className={`erp-list-item ${getStaggerClass(idx)} px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {w.member.fullName}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {formatRoleLabel(w.member.role)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 font-mono">
                        {openCount} open · {w.submittedTasks.length} awaiting approval · Last brief:{' '}
                        {w.lastSentLabel} ({w.totalFollowUps} sent)
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBriefMemberId(w.member.userId);
                          if (onClearInitialWhatsApp) onClearInitialWhatsApp();
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        Preview Brief
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLogFollowUpForMember(w.member.userId)}
                        disabled={openCount === 0}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Log Follow-Up
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Right 5 Cols: Ready-to-Send WhatsApp Composer */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="space-y-1 border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                WhatsApp Brief &amp; Guidance Sender
              </h3>
              <p className="text-xs text-slate-500">
                Uses your custom greeting &amp; footer from Workspace Settings, plus each task&apos;s guidance and reference link.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setMessageMode('daily_brief')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  messageMode === 'daily_brief'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daily Work &amp; Guidance
              </button>
              <button
                type="button"
                onClick={() => setMessageMode('followup_nudge')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  messageMode === 'followup_nudge'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Progress Follow-Up
              </button>
            </div>

            <div>
              <label htmlFor="wa-member-select" className="block text-xs font-medium text-slate-700 mb-1">
                Recipient
              </label>
              <select
                id="wa-member-select"
                value={activeBriefMember?.userId || ''}
                onChange={(e) => {
                  setSelectedBriefMemberId(e.target.value);
                  if (onClearInitialWhatsApp) onClearInitialWhatsApp();
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.userId}>
                    {m.fullName} — {m.whatsappPhone}
                  </option>
                ))}
              </select>
            </div>

            {activeBriefMember && (
              <div
                key={`${activeBriefMember.userId}-${messageMode}`}
                className="erp-panel-enter space-y-4"
              >
                <pre className="p-3.5 text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-lg whitespace-pre-wrap font-sans max-h-64 overflow-y-auto">
                  {generatedMessage}
                </pre>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleLogFollowUpForMember(activeBriefMember.userId)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Send on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(activeBriefMember.userId, generatedMessage)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copiedId === activeBriefMember.userId ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy Text
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2B: Bulk WhatsApp Broadcast to Multiple Team Members */}
      {subTab === 'bulk_broadcast' && (
        <div key="tab-bulk-broadcast" className="erp-view-enter">
          <BulkWhatsAppBroadcastPanel
            teamMembers={teamMembers}
            tasks={tasks}
            workloadSummaries={workloadSummaries}
            settings={settings}
            onLogBroadcastToTasks={handleLogBroadcastForMembers}
            onDispatchBulkN8n={onDispatchBulkN8n}
            hasActiveN8nWorkflows={hasActiveN8nWorkflows}
          />
        </div>
      )}

      {/* TAB 3: Automatic Completed Work Log & Proof Archive */}
      {subTab === 'completed_log' && (
        <section
          key="tab-completed-log"
          className="erp-view-enter bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Completed Work Ledger (Auto-Recorded Proof &amp; Attribution)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Whenever an employee submits finish details in their portal, it logs automatically here for client handover reports.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCompletedCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => onOpenClientReport(projects[0]?.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Present to Client
              </button>
            </div>
          </div>

          {completedTasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No completed tasks recorded yet. Completed items submitted by employees appear here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-5">Completed Deliverable &amp; Finish Details</th>
                    <th className="py-2.5 px-4">Project</th>
                    <th className="py-2.5 px-4">Completed By</th>
                    <th className="py-2.5 px-4">Finished On</th>
                    <th className="py-2.5 px-5 text-right">Proof &amp; Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {completedTasks.map((t, idx) => (
                    <tr key={t.id} className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80`}>
                      <td className="py-3.5 px-5 max-w-md">
                        <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>{t.title}</span>
                        </div>
                        {t.completionNotes && (
                          <p className="text-slate-600 mt-1 leading-relaxed">
                            {t.completionNotes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{t.projectName}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {t.completedBy || t.assigneeName}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {t.completedAt || t.dueDate}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {t.deliverableUrl && (
                            <a
                              href={t.deliverableUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                            >
                              Deliverable <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenClientReport(t.projectId)}
                            className="text-slate-700 hover:text-blue-700 font-medium"
                          >
                            Client Report
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Edit Task Modal */}
      {editingTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-task-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveTaskEdit}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="edit-task-modal-title" className="text-base font-bold text-slate-900">
                Edit Deliverable &amp; Guidance
              </h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                aria-label="Close edit task dialog"
                className="p-1 text-slate-400 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
                {editError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="edit-task-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Deliverable Title *
                </label>
                <input
                  id="edit-task-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="edit-task-assignee" className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned To
                  </label>
                  <select
                    id="edit-task-assignee"
                    value={editAssigneeId}
                    onChange={(e) => setEditAssigneeId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.userId}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-task-priority" className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    id="edit-task-priority"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as DailyTaskItem['priority'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-task-due" className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    id="edit-task-due"
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-task-guidance" className="block text-xs font-medium text-slate-700 mb-1">
                  Shared Guidance &amp; Instructions
                </label>
                <textarea
                  id="edit-task-guidance"
                  rows={3}
                  value={editGuidance}
                  onChange={(e) => setEditGuidance(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div>
                <label htmlFor="edit-task-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Reference / Brand Guide URL
                </label>
                <input
                  id="edit-task-url"
                  type="url"
                  value={editGuidanceUrl}
                  onChange={(e) => setEditGuidanceUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
