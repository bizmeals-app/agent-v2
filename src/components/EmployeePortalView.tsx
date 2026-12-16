import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  MessageSquare,
  Square,
} from 'lucide-react';
import { DailyTaskItem, ProjectItem, TeamMemberItem } from '../types';
import {
  buildWhatsAppUrl,
  formatRoleLabel,
  validateFinishSubmission,
} from '../utils/erpLogic';
import { getStaggerClass } from '../utils/motionHelpers';

interface EmployeePortalViewProps {
  activeMember: TeamMemberItem | null;
  allMembers: TeamMemberItem[];
  canSwitchMember: boolean;
  onSelectMember: (userId: string) => void;
  projects: ProjectItem[];
  tasks: DailyTaskItem[];
  adminPhone: string;
  onUpdateTask: (
    taskId: string,
    updates: Partial<
      Pick<
        DailyTaskItem,
        | 'status'
        | 'workNotes'
        | 'completionNotes'
        | 'deliverableUrl'
        | 'completedBy'
        | 'completedAt'
      >
    >
  ) => Promise<void>;
  onToggleSopStep: (projectId: string, stepId: string) => Promise<void>;
}

export function EmployeePortalView({
  activeMember,
  allMembers,
  canSwitchMember,
  onSelectMember,
  projects,
  tasks,
  adminPhone,
  onUpdateTask,
  onToggleSopStep,
}: EmployeePortalViewProps) {
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [finishNotesDrafts, setFinishNotesDrafts] = useState<Record<string, string>>({});
  const [finishUrlDrafts, setFinishUrlDrafts] = useState<Record<string, string>>({});
  const [finishErrors, setFinishErrors] = useState<Record<string, Record<string, string>>>({});
  const [submittingTaskId, setSubmittingTaskId] = useState<string | null>(null);

  if (!activeMember) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-600">
        No employee or freelancer profile found yet. Ask your Admin for an onboarding invite link.
      </div>
    );
  }

  const myTasks = tasks.filter((t) => t.assigneeId === activeMember.userId);
  const openTasks = myTasks.filter((t) => t.status !== 'completed');
  const completedTasks = myTasks.filter((t) => t.status === 'completed');
  const myProjects = projects.filter((p) => p.assignedUserIds.includes(activeMember.userId));
  const totalSop = myProjects.reduce((sum, p) => sum + p.sopSteps.length, 0);
  const completedSop = myProjects.reduce(
    (sum, p) => sum + p.sopSteps.filter((s) => s.completed).length,
    0
  );

  const checkInMessage = `Hi Admin, daily status update from ${activeMember.fullName}: ${completedTasks.length}/${myTasks.length} tasks finished and ${completedSop}/${totalSop} SOP steps verified in BizMeals ERP.`;

  const handleSubmitFinishProof = async (task: DailyTaskItem) => {
    const notesVal = finishNotesDrafts[task.id] ?? '';
    const urlVal = finishUrlDrafts[task.id] ?? '';
    const errors = validateFinishSubmission(notesVal, urlVal);
    if (Object.keys(errors).length > 0) {
      setFinishErrors((prev) => ({ ...prev, [task.id]: errors }));
      return;
    }

    setFinishErrors((prev) => {
      const next = { ...prev };
      delete next[task.id];
      return next;
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const completedAt = `${todayStr} ${timeStr}`;

    setSubmittingTaskId(task.id);
    try {
      await onUpdateTask(task.id, {
        status: 'completed',
        completionNotes: notesVal.trim().slice(0, 1200),
        deliverableUrl: urlVal.trim().slice(0, 260) || undefined,
        completedBy: activeMember.fullName,
        completedAt,
      });
      setFinishNotesDrafts((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setFinishUrlDrafts((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    } finally {
      setSubmittingTaskId(null);
    }
  };

  return (
    <div key={activeMember.userId} className="erp-view-enter space-y-6">
      {/* Employee Identity & Quick Check-In Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">
            Employee &amp; Freelancer Workspace <span aria-hidden="true">·</span>{' '}
            {activeMember.department}
          </p>
          <h2 className="text-xl font-bold text-slate-900">
            Welcome, {activeMember.fullName}
          </h2>
          <p className="text-xs text-slate-600">
            {formatRoleLabel(activeMember.role)} <span aria-hidden="true">·</span>{' '}
            {activeMember.rateLabel || 'Active Member'} <span aria-hidden="true">·</span> WhatsApp:{' '}
            <span className="font-mono">{activeMember.whatsappPhone}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canSwitchMember && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="emp-preview-select"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Preview as:
              </label>
              <select
                id="emp-preview-select"
                value={activeMember.userId}
                onChange={(e) => onSelectMember(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {allMembers.map((m) => (
                  <option key={m.id} value={m.userId}>
                    {m.fullName} ({formatRoleLabel(m.role)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <a
            href={buildWhatsAppUrl(adminPhone, checkInMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            WhatsApp Check-In to Admin
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </section>

      {/* Personal Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="erp-card-enter erp-stagger-0 bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Active Assigned Work</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {openTasks.length}{' '}
            <span className="text-xs font-normal text-slate-500">
              open · {completedTasks.length} completed
            </span>
          </p>
        </div>
        <div className="erp-card-enter erp-stagger-1 bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Assigned Projects</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {myProjects.length}
          </p>
        </div>
        <div className="erp-card-enter erp-stagger-2 bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Field SOP Steps Verified</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {completedSop}{' '}
            <span className="text-xs font-normal text-slate-500">/ {totalSop}</span>
          </p>
        </div>
      </div>

      {/* Main Split: Active Work & Finish Proof Submission + Field SOP Checklists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              My Active Work &amp; Guidance ({openTasks.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Review Admin guidance, update progress, and submit finish details to automatically record completed work
            </p>
          </div>

          {openTasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              All assigned tasks are finished. Great work!
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {openTasks.map((task, idx) => {
                const currentNote = noteDrafts[task.id] ?? task.workNotes;
                const finishNotes = finishNotesDrafts[task.id] ?? '';
                const finishUrl = finishUrlDrafts[task.id] ?? '';
                const taskErrors = finishErrors[task.id] || {};
                const isSubmitting = submittingTaskId === task.id;

                return (
                  <li key={task.id} className={`erp-list-item ${getStaggerClass(idx)} p-5 space-y-4`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{task.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {task.projectName} <span aria-hidden="true">·</span> Due{' '}
                          <span className="font-mono">{task.dueDate}</span>
                        </p>
                      </div>
                      <label htmlFor={`emp-task-${task.id}`} className="sr-only">
                        Update status for {task.title}
                      </label>
                      <select
                        id={`emp-task-${task.id}`}
                        value={task.status}
                        onChange={(e) =>
                          void onUpdateTask(task.id, {
                            status: e.target.value as DailyTaskItem['status'],
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-900 shrink-0"
                      >
                        <option value="assigned">Assigned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="submitted">Submitted for Review</option>
                      </select>
                    </div>

                    {/* Admin Shared Guidance & Reference Link */}
                    {(task.guidance || task.guidanceUrl) && (
                      <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <BookOpen className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          <span>Admin Guidance &amp; Instructions</span>
                        </div>
                        {task.guidance && (
                          <p className="text-xs text-slate-700 leading-relaxed">{task.guidance}</p>
                        )}
                        {task.guidanceUrl && (
                          <a
                            href={task.guidanceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline break-all"
                          >
                            Open Reference Guide <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        )}
                      </div>
                    )}

                    {/* Quick Progress Note */}
                    <div className="flex gap-2">
                      <label htmlFor={`emp-note-${task.id}`} className="sr-only">
                        Progress update note for {task.title}
                      </label>
                      <input
                        id={`emp-note-${task.id}`}
                        type="text"
                        value={currentNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        placeholder="Quick progress note or blocker..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateTask(task.id, {
                            workNotes: currentNote.trim().slice(0, 1000),
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        Save Note
                      </button>
                    </div>

                    {/* Submit Finish Details & Auto-Record Completed Work */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs font-semibold text-slate-800">
                        Finished? Submit Completion Details
                      </p>

                      {(taskErrors.completionNotes || taskErrors.deliverableUrl) && (
                        <div
                          role="alert"
                          className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md space-y-0.5"
                        >
                          {taskErrors.completionNotes && <p>{taskErrors.completionNotes}</p>}
                          {taskErrors.deliverableUrl && <p>{taskErrors.deliverableUrl}</p>}
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={`finish-notes-${task.id}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          What was completed? (shown in Admin &amp; Client Report) *
                        </label>
                        <textarea
                          id={`finish-notes-${task.id}`}
                          rows={2}
                          value={finishNotes}
                          onChange={(e) =>
                            setFinishNotesDrafts((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          placeholder="Describe finished deliverables, counts, or handover summary..."
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1">
                          <label htmlFor={`finish-url-${task.id}`} className="sr-only">
                            Deliverable proof URL for {task.title}
                          </label>
                          <input
                            id={`finish-url-${task.id}`}
                            type="url"
                            value={finishUrl}
                            onChange={(e) =>
                              setFinishUrlDrafts((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional proof link (https://drive.google.com/...)"
                            className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSubmitFinishProof(task)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isSubmitting ? 'Recording...' : 'Submit Completed Work'}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Column: Field Work SOP Checklists + My Completed Work History */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                My Project &amp; Field SOP Checklists
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Check off each required step as you execute work
              </p>
            </div>

            {myProjects.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No active projects with SOPs assigned to your profile yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {myProjects.map((project, idx) => {
                  const done = project.sopSteps.filter((s) => s.completed).length;
                  return (
                    <div key={project.id} className={`erp-list-item ${getStaggerClass(idx)} p-5 space-y-3`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">{project.name}</h4>
                          <p className="text-xs text-slate-500">
                            Client: {project.clientName} <span aria-hidden="true">·</span> Due:{' '}
                            <span className="font-mono">{project.deadline}</span>
                          </p>
                        </div>
                        <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                          {done}/{project.sopSteps.length}
                        </span>
                      </div>

                      <ul className="space-y-2">
                        {project.sopSteps.map((step) => (
                          <li key={step.id} className="flex items-start gap-2.5 text-sm">
                            <button
                              type="button"
                              onClick={() => void onToggleSopStep(project.id, step.id)}
                              aria-label={`Toggle field SOP step "${step.title}"`}
                              className="mt-0.5 text-slate-500 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
                            >
                              {step.completed ? (
                                <CheckSquare className="w-4 h-4 text-emerald-700" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                            <span
                              className={
                                step.completed ? 'line-through text-slate-400' : 'text-slate-800'
                              }
                            >
                              {step.title}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* My Completed Work History */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                My Completed Work ({completedTasks.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically synced to the Admin Completed Work Ledger
              </p>
            </div>

            {completedTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No finished tasks submitted yet. Submit finish details on an active task above to record it here.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {completedTasks.map((task) => (
                  <li key={task.id} className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>{task.title}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                        {task.completedAt || task.dueDate}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{task.projectName}</p>
                    {task.completionNotes && (
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {task.completionNotes}
                      </p>
                    )}
                    {task.deliverableUrl && (
                      <a
                        href={task.deliverableUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        View Submitted Proof <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
