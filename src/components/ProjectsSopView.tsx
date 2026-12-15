import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckSquare,
  FileText,
  Layers,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DailyTaskItem,
  ProjectItem,
  ProjectMilestone,
  SopStep,
  TeamMemberItem,
} from '../types';
import { formatCurrency, generateSafeId } from '../utils/erpLogic';
import { buildDefaultMilestonesForProject } from '../utils/milestoneLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';
import { WorkspaceLaunchTarget } from './GoogleWorkspaceSuiteView';
import { ProjectMilestoneTimeline } from './ProjectMilestoneTimeline';

interface ProjectsSopViewProps {
  projects: ProjectItem[];
  tasks: DailyTaskItem[];
  teamMembers: TeamMemberItem[];
  ownerId: string;
  currencyCode?: CurrencyCode;
  initialSelectedProjectId?: string | null;
  onCreateProject: (project: ProjectItem) => Promise<void>;
  onUpdateProject?: (
    projectId: string,
    updates: Partial<
      Pick<
        ProjectItem,
        | 'name'
        | 'clientName'
        | 'category'
        | 'leadName'
        | 'budget'
        | 'deadline'
        | 'description'
        | 'assignedUserIds'
      >
    >
  ) => Promise<void>;
  onDeleteProject?: (projectId: string) => Promise<void>;
  onToggleSopStep: (projectId: string, stepId: string) => Promise<void>;
  onAddSopStep: (projectId: string, title: string, ownerRole: string) => Promise<void>;
  onDeleteSopStep?: (projectId: string, stepId: string) => Promise<void>;
  onUpdateProjectMilestones?: (projectId: string, milestones: ProjectMilestone[]) => Promise<void>;
  onUpdateProjectStatus: (projectId: string, status: ProjectItem['status']) => Promise<void>;
  onOpenClientReport?: (projectId: string) => void;
  onOpenWorkHub?: () => void;
  onOpenGoogleWorkspace?: (target: WorkspaceLaunchTarget) => void;
}

const CATEGORY_LABELS: Record<ProjectItem['category'], string> = {
  client_delivery: 'Client Delivery',
  field_operations: 'Field Operations',
  marketing_launch: 'Marketing Launch',
  internal_product: 'Internal Product',
};

export function ProjectsSopView({
  projects,
  tasks,
  teamMembers,
  ownerId,
  currencyCode = 'USD',
  initialSelectedProjectId,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onToggleSopStep,
  onAddSopStep,
  onDeleteSopStep,
  onUpdateProjectMilestones,
  onUpdateProjectStatus,
  onOpenClientReport,
  onOpenWorkHub,
  onOpenGoogleWorkspace,
}: ProjectsSopViewProps) {
  const [filter, setFilter] = useState<'all' | ProjectItem['status']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialSelectedProjectId || projects[0]?.id || ''
  );
  const [showNewForm, setShowNewForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit Project Modal State
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editClient, setEditClient] = useState('');
  const [editCategory, setEditCategory] = useState<ProjectItem['category']>('client_delivery');
  const [editLead, setEditLead] = useState('');
  const [editBudget, setEditBudget] = useState('0');
  const [editDeadline, setEditDeadline] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAssignees, setEditAssignees] = useState<string[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    if (initialSelectedProjectId) {
      setSelectedProjectId(initialSelectedProjectId);
    }
  }, [initialSelectedProjectId]);

  // New Project form state
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [category, setCategory] = useState<ProjectItem['category']>('field_operations');
  const [leadName, setLeadName] = useState(teamMembers[0]?.fullName || '');
  const [budget, setBudget] = useState('5000');
  const [deadline, setDeadline] = useState('2026-12-31');
  const [description, setDescription] = useState('');
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [initialSopText, setInitialSopText] = useState(
    'Confirm client brief & scope\nDispatch daily WhatsApp checklist to assigned crew\nComplete quality audit & client handover'
  );
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // New SOP step form
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepRole, setNewStepRole] = useState('Field Staff');

  const filteredProjects = projects.filter((p) => {
    if (filter !== 'all' && p.status !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      if (!`${p.name} ${p.clientName} ${p.leadName}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  const activeProject =
    filteredProjects.find((p) => p.id === selectedProjectId) ||
    projects.find((p) => p.id === selectedProjectId) ||
    filteredProjects[0] ||
    projects[0] ||
    null;
  const activeProjectTasks = activeProject
    ? tasks.filter((t) => t.projectId === activeProject.id)
    : [];

  const openEditProjectModal = (proj: ProjectItem) => {
    setEditingProject(proj);
    setEditName(proj.name);
    setEditClient(proj.clientName);
    setEditCategory(proj.category);
    setEditLead(proj.leadName);
    setEditBudget(String(proj.budget));
    setEditDeadline(proj.deadline);
    setEditDescription(proj.description);
    setEditAssignees(proj.assignedUserIds || []);
    setEditError('');
  };

  const handleSaveProjectEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject || !onUpdateProject) return;
    if (editName.trim().length < 2 || !editClient.trim()) {
      setEditError('Project name and client name are required.');
      return;
    }
    setEditSaving(true);
    try {
      await onUpdateProject(editingProject.id, {
        name: editName.trim().slice(0, 140),
        clientName: editClient.trim().slice(0, 120),
        category: editCategory,
        leadName: editLead.trim().slice(0, 120) || 'Operations Lead',
        budget: Math.max(0, Number(editBudget) || 0),
        deadline: editDeadline || editingProject.deadline,
        description: editDescription.trim().slice(0, 1200),
        assignedUserIds: editAssignees.slice(0, 25),
      });
      setEditingProject(null);
    } finally {
      setEditSaving(false);
    }
  };

  const toggleAssignee = (uid: string) => {
    setSelectedAssignees((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (name.trim().length < 2) {
      setFormError('Project name must be at least 2 characters.');
      return;
    }
    if (!clientName.trim()) {
      setFormError('Client or department name is required.');
      return;
    }
    const sopSteps: SopStep[] = initialSopText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 20)
      .map((title) => ({
        id: generateSafeId('sop'),
        title,
        ownerRole: category === 'field_operations' ? 'Field Staff' : 'Team Member',
        completed: false,
      }));

    const newProj: ProjectItem = {
      id: generateSafeId('proj'),
      name: name.trim().slice(0, 140),
      clientName: clientName.trim().slice(0, 120),
      category,
      status: 'active',
      leadName: (leadName || teamMembers[0]?.fullName || 'Operations Lead').trim().slice(0, 120),
      budget: Math.max(0, Number(budget) || 0),
      deadline: deadline || '2026-12-31',
      description: description.trim().slice(0, 1200) || 'Project workflow managed in OpsPulse ERP.',
      ownerId,
      assignedUserIds: selectedAssignees.slice(0, 25),
      sopSteps,
      milestones: buildDefaultMilestonesForProject(
        deadline || '2026-12-31',
        (leadName || teamMembers[0]?.fullName || 'Operations Lead').trim().slice(0, 120)
      ),
    };

    setSaving(true);
    try {
      await onCreateProject(newProj);
      setSelectedProjectId(newProj.id);
      setName('');
      setClientName('');
      setDescription('');
      setSelectedAssignees([]);
      setShowNewForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newStepTitle.trim()) return;
    await onAddSopStep(activeProject.id, newStepTitle.trim(), newStepRole.trim() || 'Field Staff');
    setNewStepTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Action & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto max-w-full">
          {(['all', 'planning', 'active', 'in_review', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status === 'all'
                ? `All (${projects.length})`
                : status === 'in_review'
                ? 'In Review'
                : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showNewForm ? 'Close Form' : 'Introduce New Project'}
        </button>
      </div>

      {/* Introduce New Project Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="erp-card-enter bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Introduce New Project & SOP Workflow
            </h2>
            <span className="text-xs text-slate-500">Assigned staff see SOPs in Employee Portal</span>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="proj-name" className="block text-xs font-medium text-slate-700 mb-1">
                Project Name *
              </label>
              <input
                id="proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Citywide Warehouse Audit"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
            <div>
              <label htmlFor="proj-client" className="block text-xs font-medium text-slate-700 mb-1">
                Client Name *
              </label>
              <input
                id="proj-client"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Horizon Retail Ltd"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
            <div>
              <label htmlFor="proj-category" className="block text-xs font-medium text-slate-700 mb-1">
                Workflow Category
              </label>
              <select
                id="proj-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProjectItem['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="field_operations">Field Operations</option>
                <option value="client_delivery">Client Delivery</option>
                <option value="marketing_launch">Marketing Launch</option>
                <option value="internal_product">Internal Product</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="proj-lead" className="block text-xs font-medium text-slate-700 mb-1">
                Project Lead
              </label>
              <input
                id="proj-lead"
                type="text"
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="proj-budget" className="block text-xs font-medium text-slate-700 mb-1">
                Budget (USD)
              </label>
              <input
                id="proj-budget"
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="proj-deadline" className="block text-xs font-medium text-slate-700 mb-1">
                Target Deadline
              </label>
              <input
                id="proj-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Scope & Client Notes
              </label>
              <textarea
                id="proj-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key deliverables, location details, and SLA expectations..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="proj-sops" className="block text-xs font-medium text-slate-700 mb-1">
                Initial Field / Delivery SOP Steps (one per line)
              </label>
              <textarea
                id="proj-sops"
                rows={3}
                value={initialSopText}
                onChange={(e) => setInitialSopText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          {teamMembers.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-2">
                Assign Team Members / Freelancers / Field Staff
              </span>
              <div className="flex flex-wrap gap-2">
                {teamMembers.map((member) => {
                  const selected = selectedAssignees.includes(member.userId);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleAssignee(member.userId)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors inline-flex items-center gap-1.5 ${
                        selected
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      {member.fullName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Projects + SOP Split View */}
      <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
        {/* Project List */}
        <div className="@4xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              Project Directory ({filteredProjects.length})
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="project-search" className="sr-only">
                Search projects or clients
              </label>
              <input
                id="project-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search project, client, or lead..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>
          {filteredProjects.length === 0 ? (
            <div
              key={`proj-empty-${filter}`}
              className="erp-view-enter p-6 text-sm text-slate-500 text-center"
            >
              No projects match this filter.
            </div>
          ) : (
            <ul
              key={buildFilterTransitionKey(filter, filteredProjects.map((p) => p.id))}
              className="divide-y divide-slate-100"
            >
              {filteredProjects.map((proj, idx) => {
                const isSelected = activeProject?.id === proj.id;
                const done = proj.sopSteps.filter((s) => s.completed).length;
                const milestones = proj.milestones || [];
                const doneMilestones = milestones.filter((m) => m.status === 'completed').length;
                return (
                  <li
                    key={proj.id}
                    className={`erp-list-item ${getStaggerClass(idx)}`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {proj.name}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                          {formatCurrency(proj.budget, currencyCode)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {proj.clientName} <span aria-hidden="true">·</span> {CATEGORY_LABELS[proj.category]} <span aria-hidden="true">·</span> Milestones {doneMilestones}/{milestones.length} <span aria-hidden="true">·</span> SOP {done}/{proj.sopSteps.length} <span aria-hidden="true">·</span> {tasks.filter((t) => t.projectId === proj.id).length} task(s)
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Selected Project SOP & Field Execution Panel */}
        <div className="@4xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 min-w-0">
          {!activeProject ? (
            <div className="erp-view-enter py-10 text-center text-sm text-slate-500">
              Select a project to inspect its deliverables and field SOP checklist.
            </div>
          ) : (
            <div key={activeProject.id} className="erp-panel-enter space-y-5">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-lg font-bold text-slate-900">{activeProject.name}</h2>
                  <p className="text-xs text-slate-500">
                    Client: {activeProject.clientName} <span aria-hidden="true">·</span> Lead: {activeProject.leadName} <span aria-hidden="true">·</span> Deadline: <span className="font-mono">{activeProject.deadline}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onUpdateProject && (
                    <button
                      type="button"
                      onClick={() => openEditProjectModal(activeProject)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  {onOpenClientReport && (
                    <button
                      type="button"
                      onClick={() => onOpenClientReport(activeProject.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-700" />
                      Client Report
                    </button>
                  )}
                  {onOpenGoogleWorkspace && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenGoogleWorkspace({
                          tab: 'hub',
                          projectId: activeProject.id,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-700" />
                      Google Workspace
                    </button>
                  )}
                  <label htmlFor="active-proj-status" className="sr-only">
                    Project status
                  </label>
                  <select
                    id="active-proj-status"
                    value={activeProject.status}
                    onChange={(e) =>
                      onUpdateProjectStatus(
                        activeProject.id,
                        e.target.value as ProjectItem['status']
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="in_review">In Review</option>
                    <option value="completed">Completed</option>
                  </select>
                  {onDeleteProject && (
                    confirmDeleteId === activeProject.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteProject(activeProject.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeProject.id)}
                        aria-label={`Delete project ${activeProject.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {activeProject.description}
              </p>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Users className="w-4 h-4 text-slate-400" />
                <span>
                  Assigned crew ({activeProject.assignedUserIds.length}):{' '}
                  {activeProject.assignedUserIds.length === 0
                    ? 'No team members assigned yet'
                    : activeProject.assignedUserIds
                        .map(
                          (uid) =>
                            teamMembers.find((m) => m.userId === uid)?.fullName || uid
                        )
                        .join(', ')}
                </span>
              </div>

              {/* Project Milestone Timeline */}
              {onUpdateProjectMilestones && (
                <ProjectMilestoneTimeline
                  project={activeProject}
                  teamMembers={teamMembers}
                  onSaveMilestones={onUpdateProjectMilestones}
                />
              )}

              {/* Field Work SOP Checklist */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Standard Operating Procedure (SOP) Steps
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {activeProject.sopSteps.filter((s) => s.completed).length} of{' '}
                    {activeProject.sopSteps.length} completed
                  </span>
                </div>

                {activeProject.sopSteps.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    No SOP steps attached yet. Add steps below or generate an SOP in the AI Assistant.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProject.sopSteps.map((step, index) => (
                      <li key={step.id} className="px-4 py-3 flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleSopStep(activeProject.id, step.id)}
                          aria-label={`Mark SOP step "${step.title}" as ${step.completed ? 'incomplete' : 'complete'}`}
                          className="mt-0.5 text-slate-500 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
                        >
                          {step.completed ? (
                            <CheckSquare className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm ${
                              step.completed
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 font-medium'
                            }`}
                          >
                            {index + 1}. {step.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Owner: {step.ownerRole}
                            {step.verificationNote ? ` · Note: ${step.verificationNote}` : ''}
                          </p>
                        </div>
                        {onDeleteSopStep && (
                          <button
                            type="button"
                            onClick={() => void onDeleteSopStep(activeProject.id, step.id)}
                            aria-label={`Remove SOP step "${step.title}"`}
                            className="p-1 text-slate-400 hover:text-red-700 rounded transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleAddStep} className="flex flex-col sm:flex-row gap-2 pt-2">
                  <label htmlFor="new-sop-step" className="sr-only">
                    Add SOP step
                  </label>
                  <input
                    id="new-sop-step"
                    type="text"
                    value={newStepTitle}
                    onChange={(e) => setNewStepTitle(e.target.value)}
                    placeholder="Add a new SOP verification step..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  <label htmlFor="new-sop-role" className="sr-only">
                    Responsible role
                  </label>
                  <input
                    id="new-sop-role"
                    type="text"
                    value={newStepRole}
                    onChange={(e) => setNewStepRole(e.target.value)}
                    placeholder="Role (e.g. Field Staff)"
                    className="sm:w-40 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Add Step
                  </button>
                </form>
              </div>

              {/* Linked Project Tasks */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Assigned Project Tasks ({activeProjectTasks.length})
                  </h3>
                  {onOpenWorkHub && (
                    <button
                      type="button"
                      onClick={onOpenWorkHub}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                    >
                      Manage in Work Hub
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {activeProjectTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No tasks assigned to this project yet. Assign work in Work &amp; Follow-Up or ask the AI Project Manager.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {activeProjectTasks.map((task, idx) => (
                      <li
                        key={task.id}
                        className={`erp-list-item ${getStaggerClass(idx)} px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{task.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Assignee: <span className="font-medium text-slate-700">{task.assigneeName}</span>{' '}
                            <span aria-hidden="true">·</span> Due{' '}
                            <span className="font-mono">{task.dueDate}</span>{' '}
                            <span aria-hidden="true">·</span> Priority: {task.priority}
                          </p>
                          {task.guidance && (
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                              Guidance: {task.guidance}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-medium capitalize shrink-0 ${
                            task.status === 'completed'
                              ? 'text-emerald-700'
                              : task.status === 'submitted'
                                ? 'text-blue-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {task.status.replace('_', ' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Project Modal */}
      {editingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-project-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveProjectEdit}
            className="bg-white border border-slate-200 rounded-lg max-w-xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="edit-project-modal-title" className="text-base font-bold text-slate-900">
                Edit Project Details
              </h3>
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                aria-label="Close edit project dialog"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-proj-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Project Name *
                </label>
                <input
                  id="edit-proj-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-proj-client" className="block text-xs font-medium text-slate-700 mb-1">
                  Client Name *
                </label>
                <input
                  id="edit-proj-client"
                  type="text"
                  value={editClient}
                  onChange={(e) => setEditClient(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-proj-lead" className="block text-xs font-medium text-slate-700 mb-1">
                  Project Lead
                </label>
                <input
                  id="edit-proj-lead"
                  type="text"
                  value={editLead}
                  onChange={(e) => setEditLead(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-proj-category" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="edit-proj-category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as ProjectItem['category'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="field_operations">Field Operations</option>
                  <option value="client_delivery">Client Delivery</option>
                  <option value="marketing_launch">Marketing Launch</option>
                  <option value="internal_product">Internal Product</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-proj-budget" className="block text-xs font-medium text-slate-700 mb-1">
                  Budget
                </label>
                <input
                  id="edit-proj-budget"
                  type="number"
                  min={0}
                  value={editBudget}
                  onChange={(e) => setEditBudget(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-proj-deadline" className="block text-xs font-medium text-slate-700 mb-1">
                  Target Deadline
                </label>
                <input
                  id="edit-proj-deadline"
                  type="date"
                  value={editDeadline}
                  onChange={(e) => setEditDeadline(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-proj-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Scope &amp; Notes
              </label>
              <textarea
                id="edit-proj-desc"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            {teamMembers.length > 0 && (
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Assigned Crew
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {teamMembers.map((m) => {
                    const checked = editAssignees.includes(m.userId);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setEditAssignees((prev) =>
                            prev.includes(m.userId)
                              ? prev.filter((id) => id !== m.userId)
                              : [...prev, m.userId]
                          )
                        }
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          checked
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {m.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Project'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
