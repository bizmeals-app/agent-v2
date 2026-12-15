import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Flag,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { MilestoneStatus, ProjectItem, ProjectMilestone, TeamMemberItem } from '../types';
import { generateSafeId } from '../utils/erpLogic';
import {
  buildDefaultMilestonesForProject,
  formatShortTimelineDate,
  getNextMilestoneStatus,
  getTodayIsoDate,
  isMilestoneOverdue,
  sortMilestonesChronologically,
  summarizeMilestones,
  validateMilestoneInput,
} from '../utils/milestoneLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';

interface ProjectMilestoneTimelineProps {
  project: ProjectItem;
  teamMembers: TeamMemberItem[];
  onSaveMilestones: (projectId: string, milestones: ProjectMilestone[]) => Promise<void>;
}

const STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: 'Upcoming',
  in_progress: 'In Progress',
  at_risk: 'At Risk',
  completed: 'Completed',
};

const MAX_MILESTONES = 30;

export function ProjectMilestoneTimeline({
  project,
  teamMembers,
  onSaveMilestones,
}: ProjectMilestoneTimelineProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Milestone form state
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState(project.deadline || getTodayIsoDate());
  const [newOwner, setNewOwner] = useState(project.leadName || teamMembers[0]?.fullName || '');
  const [newStatus, setNewStatus] = useState<MilestoneStatus>('upcoming');
  const [newNotes, setNewNotes] = useState('');
  const [addError, setAddError] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline Edit Milestone state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editOwner, setEditOwner] = useState('');
  const [editStatus, setEditStatus] = useState<MilestoneStatus>('upcoming');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');

  const todayIso = getTodayIsoDate();
  const orderedMilestones = sortMilestonesChronologically(project.milestones || []);
  const summary = summarizeMilestones(orderedMilestones, todayIso);

  const visibleMilestones = orderedMilestones.filter((m) => {
    if (filter === 'open') return m.status !== 'completed';
    if (filter === 'completed') return m.status === 'completed';
    return true;
  });

  const handlePersist = async (next: ProjectMilestone[]) => {
    setSaving(true);
    try {
      await onSaveMilestones(project.id, sortMilestonesChronologically(next).slice(0, MAX_MILESTONES));
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (orderedMilestones.length >= MAX_MILESTONES) {
      setAddError(`A project can have up to ${MAX_MILESTONES} milestones.`);
      return;
    }
    const check = validateMilestoneInput({ title: newTitle, dueDate: newDueDate });
    if (!check.ok) {
      setAddError(check.error || 'Please enter a valid milestone title and date.');
      return;
    }
    const created: ProjectMilestone = {
      id: generateSafeId('ms'),
      title: newTitle.trim().slice(0, 120),
      dueDate: newDueDate.trim(),
      status: newStatus,
      ...(newOwner.trim() ? { ownerName: newOwner.trim().slice(0, 100) } : {}),
      ...(newNotes.trim() ? { notes: newNotes.trim().slice(0, 260) } : {}),
    };
    await handlePersist([...orderedMilestones, created]);
    setNewTitle('');
    setNewNotes('');
    setNewStatus('upcoming');
    setNewDueDate(project.deadline || getTodayIsoDate());
    setShowAddForm(false);
  };

  const handleStatusChange = async (milestoneId: string, nextStatus: MilestoneStatus) => {
    const updated = orderedMilestones.map((m) =>
      m.id === milestoneId ? { ...m, status: nextStatus } : m
    );
    await handlePersist(updated);
  };

  const handleCycleStatus = async (milestone: ProjectMilestone) => {
    await handleStatusChange(milestone.id, getNextMilestoneStatus(milestone.status));
  };

  const startEditing = (milestone: ProjectMilestone) => {
    setEditingId(milestone.id);
    setEditTitle(milestone.title);
    setEditDueDate(milestone.dueDate);
    setEditOwner(milestone.ownerName || '');
    setEditStatus(milestone.status);
    setEditNotes(milestone.notes || '');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setEditError('');
    const check = validateMilestoneInput({ title: editTitle, dueDate: editDueDate });
    if (!check.ok) {
      setEditError(check.error || 'Please enter a valid milestone title and date.');
      return;
    }
    const updated = orderedMilestones.map((m) => {
      if (m.id !== editingId) return m;
      const next: ProjectMilestone = {
        id: m.id,
        title: editTitle.trim().slice(0, 120),
        dueDate: editDueDate.trim(),
        status: editStatus,
      };
      if (editOwner.trim()) next.ownerName = editOwner.trim().slice(0, 100);
      if (editNotes.trim()) next.notes = editNotes.trim().slice(0, 260);
      return next;
    });
    await handlePersist(updated);
    setEditingId(null);
  };

  const handleDelete = async (milestoneId: string) => {
    const updated = orderedMilestones.filter((m) => m.id !== milestoneId);
    if (editingId === milestoneId) setEditingId(null);
    await handlePersist(updated);
  };

  const handleLoadStarterTimeline = async () => {
    const starter = buildDefaultMilestonesForProject(project.deadline, project.leadName);
    await handlePersist(starter);
  };

  const ownerSuggestions = Array.from(
    new Set([project.leadName, ...teamMembers.map((m) => m.fullName)].filter(Boolean))
  );

  return (
    <section
      aria-label="Project milestone timeline"
      data-testid="project-milestone-timeline"
      className="space-y-3.5 pt-3 border-t border-slate-100"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">Project Milestone Timeline</h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            <span className="font-mono text-slate-700">
              {summary.completed} of {summary.total}
            </span>{' '}
            completed ({summary.completionPct}%)
            {summary.overdue > 0 && (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="font-medium text-red-700">{summary.overdue} overdue</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {orderedMilestones.length > 0 && (
            <div
              role="group"
              aria-label="Filter milestones"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: `All (${summary.total})` },
                  { id: 'open', label: `Open (${summary.total - summary.completed})` },
                  { id: 'completed', label: `Done (${summary.completed})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setAddError('');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-blue-700" />
            {showAddForm ? 'Close' : 'Add Milestone'}
          </button>
        </div>
      </div>

      {/* Slim Progress Track + Next Milestone Cue */}
      {summary.total > 0 && (
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-label="Milestone timeline progress"
            aria-valuenow={summary.completionPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden"
          >
            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              className="w-full h-full block"
              aria-hidden="true"
            >
              <rect
                x="0"
                y="0"
                width={summary.completionPct}
                height="6"
                className={summary.completionPct === 100 ? 'fill-emerald-600' : 'fill-blue-700'}
              />
            </svg>
          </div>
          {summary.nextMilestone && (
            <p className="text-xs text-slate-500 truncate">
              Next milestone:{' '}
              <span className="font-medium text-slate-700">{summary.nextMilestone.title}</span>{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="font-mono tabular-nums text-slate-600">
                {formatShortTimelineDate(summary.nextMilestone.dueDate)}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Inline Add Milestone Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          noValidate
          className="erp-card-enter bg-slate-50/80 border border-slate-200 rounded-lg p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">New Project Milestone</span>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setAddError('');
              }}
              aria-label="Close new milestone form"
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {addError && (
            <p
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
            >
              {addError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6">
              <label htmlFor="ms-new-title" className="block text-xs font-medium text-slate-700 mb-1">
                Milestone Title *
              </label>
              <input
                id="ms-new-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Store #4–#6 Signage QA Sign-Off"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="ms-new-date" className="block text-xs font-medium text-slate-700 mb-1">
                Target Date *
              </label>
              <input
                id="ms-new-date"
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="ms-new-status" className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                id="ms-new-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as MilestoneStatus)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="upcoming">Upcoming</option>
                <option value="in_progress">In Progress</option>
                <option value="at_risk">At Risk</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-4">
              <label htmlFor="ms-new-owner" className="block text-xs font-medium text-slate-700 mb-1">
                Milestone Owner
              </label>
              <input
                id="ms-new-owner"
                type="text"
                list="ms-owner-suggestions"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                placeholder="Lead name"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <datalist id="ms-owner-suggestions">
                {ownerSuggestions.map((person) => (
                  <option key={person} value={person} />
                ))}
              </datalist>
            </div>
            <div className="sm:col-span-8">
              <label htmlFor="ms-new-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Deliverable / Verification Note
              </label>
              <input
                id="ms-new-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Key sign-off criteria or deliverable checkpoint..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setAddError('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Milestone'}
            </button>
          </div>
        </form>
      )}

      {/* Timeline Body or Empty State */}
      {orderedMilestones.length === 0 ? (
        <div className="erp-view-enter border border-dashed border-slate-200 rounded-lg px-4 py-5 text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-500 mx-auto">
            <Flag className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-800">No milestones scheduled yet</p>
            <p className="text-xs text-slate-500">
              Track kickoff, checkpoints, and final client sign-off dates in one chronological timeline.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
            >
              Add First Milestone
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleLoadStarterTimeline()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-50"
            >
              Load 3-Phase Starter Timeline
            </button>
          </div>
        </div>
      ) : visibleMilestones.length === 0 ? (
        <div
          key={`ms-empty-${filter}`}
          className="erp-view-enter border border-slate-200 rounded-lg px-4 py-4 text-center text-xs text-slate-500"
        >
          No milestones match the &ldquo;{filter === 'open' ? 'Open' : 'Done'}&rdquo; filter.
        </div>
      ) : (
        <ol
          key={buildFilterTransitionKey(
            `${project.id}-${filter}`,
            visibleMilestones.map((m) => m.id)
          )}
          className="border border-slate-200 rounded-lg px-4 py-3 space-y-0"
        >
          {visibleMilestones.map((milestone, idx) => {
            const isLast = idx === visibleMilestones.length - 1;
            const overdue = isMilestoneOverdue(milestone, todayIso);
            const isEditing = editingId === milestone.id;
            const nextItemCompleted =
              !isLast &&
              milestone.status === 'completed' &&
              visibleMilestones[idx + 1]?.status === 'completed';

            return (
              <li
                key={milestone.id}
                className={`erp-list-item ${getStaggerClass(idx)} relative pl-8 ${
                  isLast ? 'pb-0.5' : 'pb-4'
                }`}
              >
                {/* Vertical Timeline Connector Rail */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[11px] top-6 bottom-0 w-px ${
                      nextItemCompleted ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                )}

                {/* Status Node Button */}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleCycleStatus(milestone)}
                  aria-label={`Cycle status for milestone "${milestone.title}" (currently ${STATUS_LABELS[milestone.status]})`}
                  title="Click to advance milestone status"
                  className={`absolute left-0 top-0.5 w-6 h-6 rounded-full flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 ${
                    milestone.status === 'completed'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : milestone.status === 'at_risk' || overdue
                      ? 'bg-red-50 border-2 border-red-600 text-red-700 hover:bg-red-100'
                      : milestone.status === 'in_progress'
                      ? 'bg-blue-50 border-2 border-blue-700 text-blue-700 hover:bg-blue-100'
                      : 'bg-white border-2 border-slate-300 text-slate-400 hover:border-blue-600'
                  }`}
                >
                  {milestone.status === 'completed' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : milestone.status === 'at_risk' || overdue ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : milestone.status === 'in_progress' ? (
                    <span className="w-2 h-2 rounded-full bg-blue-700" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                  )}
                </button>

                {isEditing ? (
                  <form
                    onSubmit={handleSaveEdit}
                    noValidate
                    className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2.5"
                  >
                    {editError && (
                      <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-2.5 py-1.5 rounded">
                        {editError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-6">
                        <label htmlFor={`ms-edit-title-${milestone.id}`} className="sr-only">
                          Milestone title
                        </label>
                        <input
                          id={`ms-edit-title-${milestone.id}`}
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor={`ms-edit-date-${milestone.id}`} className="sr-only">
                          Target date
                        </label>
                        <input
                          id={`ms-edit-date-${milestone.id}`}
                          type="date"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor={`ms-edit-status-${milestone.id}`} className="sr-only">
                          Milestone status
                        </label>
                        <select
                          id={`ms-edit-status-${milestone.id}`}
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as MilestoneStatus)}
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="in_progress">In Progress</option>
                          <option value="at_risk">At Risk</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-4">
                        <label htmlFor={`ms-edit-owner-${milestone.id}`} className="sr-only">
                          Owner name
                        </label>
                        <input
                          id={`ms-edit-owner-${milestone.id}`}
                          type="text"
                          value={editOwner}
                          onChange={(e) => setEditOwner(e.target.value)}
                          placeholder="Owner"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-8">
                        <label htmlFor={`ms-edit-notes-${milestone.id}`} className="sr-only">
                          Milestone notes
                        </label>
                        <input
                          id={`ms-edit-notes-${milestone.id}`}
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Verification note..."
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200/70 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          milestone.status === 'completed'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {milestone.title}
                      </p>

                      <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          {formatShortTimelineDate(milestone.dueDate)}
                        </span>
                        {milestone.ownerName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Owner: {milestone.ownerName}</span>
                          </>
                        )}
                        {overdue && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-red-700">Overdue</span>
                          </>
                        )}
                        {milestone.status === 'at_risk' && !overdue && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-red-700">At Risk</span>
                          </>
                        )}
                      </p>

                      {milestone.notes && (
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {milestone.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label htmlFor={`ms-status-${milestone.id}`} className="sr-only">
                        Status for {milestone.title}
                      </label>
                      <select
                        id={`ms-status-${milestone.id}`}
                        value={milestone.status}
                        disabled={saving}
                        onChange={(e) =>
                          void handleStatusChange(milestone.id, e.target.value as MilestoneStatus)
                        }
                        className="px-2 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-700"
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="in_progress">In Progress</option>
                        <option value="at_risk">At Risk</option>
                        <option value="completed">Completed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => startEditing(milestone)}
                        aria-label={`Edit milestone "${milestone.title}"`}
                        className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDelete(milestone.id)}
                        aria-label={`Delete milestone "${milestone.title}"`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
