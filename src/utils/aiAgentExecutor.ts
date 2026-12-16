import {
  AdminModule,
  AutomationActionType,
  AutomationFlow,
  AutomationStep,
  AutomationTriggerType,
  CurrencyCode,
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  OnboardingInviteItem,
  ProjectItem,
  ProjectMilestone,
  SopStep,
  TeamMemberItem,
  UserRole,
  WorkTemplateItem,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';
import {
  EMAIL_PATTERN,
  generateSafeId,
  PHONE_PATTERN,
} from './erpLogic';

export type AgentToolName =
  | 'create_project_with_setup'
  | 'assign_work_task'
  | 'update_work_task'
  | 'delete_work_task'
  | 'add_project_sop_steps'
  | 'update_project_status'
  | 'add_linkedin_client'
  | 'update_client_stage'
  | 'create_marketing_campaign'
  | 'add_team_member'
  | 'create_candidate_invite_link'
  | 'update_workspace_customization'
  | 'navigate_admin_view'
  | 'create_automation_flow'
  | 'launch_30day_social_plan'
  | 'triage_linkedin_inbox_lead';

export interface RawAgentToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface AgentActionExecutionResult {
  actionId: string;
  toolName: AgentToolName;
  summary: string;
  details: string;
  status: 'planned' | 'executed' | 'skipped' | 'failed';
  targetModule?: AdminModule;
  focusProjectId?: string;
  whatsappMemberId?: string;
  reportProjectId?: string;
}

export interface PlannedAgentBundle {
  actions: Array<{
    id: string;
    toolName: AgentToolName;
    summary: string;
    details: string;
    targetModule?: AdminModule;
    focusProjectId?: string;
    whatsappMemberId?: string;
    reportProjectId?: string;
    payload:
      | { kind: 'create_project_with_setup'; project: ProjectItem; tasks: DailyTaskItem[] }
      | { kind: 'assign_work_task'; task: DailyTaskItem }
      | {
          kind: 'update_work_task';
          taskId: string;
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
            >
          >;
        }
      | { kind: 'delete_work_task'; taskId: string }
      | { kind: 'add_project_sop_steps'; projectId: string; steps: SopStep[] }
      | { kind: 'update_project_status'; projectId: string; status: ProjectItem['status'] }
      | { kind: 'add_linkedin_client'; client: LinkedInClientItem }
      | { kind: 'update_client_stage'; clientId: string; stage: LinkedInClientItem['stage'] }
      | { kind: 'create_marketing_campaign'; campaign: MarketingCampaignItem }
      | { kind: 'add_team_member'; member: TeamMemberItem }
      | { kind: 'create_candidate_invite_link'; invite: OnboardingInviteItem }
      | {
          kind: 'update_workspace_customization';
          patch: Partial<WorkspaceSettings>;
          newTemplate?: WorkTemplateItem;
        }
      | { kind: 'navigate_admin_view'; module?: AdminModule; openReportProjectId?: string }
      | { kind: 'create_automation_flow'; flow: AutomationFlow }
      | {
          kind: 'launch_30day_social_plan';
          project: ProjectItem;
          tasks: DailyTaskItem[];
          campaign: MarketingCampaignItem;
          flow?: AutomationFlow;
        }
      | {
          kind: 'triage_linkedin_inbox_lead';
          client: LinkedInClientItem;
          tasks: DailyTaskItem[];
        };
  }>;
  warnings: string[];
}

function asCleanString(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function asSafeHttpUrl(val: unknown, maxLen = 260): string | undefined {
  const s = asCleanString(val, maxLen);
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s)) return s;
  return undefined;
}

function asSafeDate(val: unknown, offsetDays = 7): string {
  const s = asCleanString(val, 32);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

function asPositiveNumber(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(String(val ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.round(n), 100_000_000);
}

function resolveTeamMember(
  members: TeamMemberItem[],
  hint?: string
): TeamMemberItem | undefined {
  if (members.length === 0) return undefined;
  const clean = (hint || '').trim().toLowerCase();
  if (!clean) {
    return members.find((m) => m.role !== 'admin') || members[0];
  }
  return (
    members.find(
      (m) =>
        (m.userId || '').toLowerCase() === clean ||
        (m.id || '').toLowerCase() === clean
    ) ||
    members.find((m) => (m.fullName || '').toLowerCase() === clean) ||
    members.find((m) => (m.fullName || '').toLowerCase().includes(clean)) ||
    members.find((m) => clean.includes((m.fullName || '').toLowerCase().split(' ')[0])) ||
    members.find((m) =>
      `${m.role || ''} ${m.department || ''} ${m.skills || ''}`.toLowerCase().includes(clean)
    ) ||
    members.find((m) => m.role !== 'admin') ||
    members[0]
  );
}

function resolveProject(
  projects: ProjectItem[],
  hint?: string
): ProjectItem | undefined {
  if (projects.length === 0) return undefined;
  const clean = (hint || '').trim().toLowerCase();
  if (!clean) return projects[0];
  return (
    projects.find((p) => p.id.toLowerCase() === clean) ||
    projects.find((p) => p.name.toLowerCase() === clean) ||
    projects.find((p) => p.name.toLowerCase().includes(clean)) ||
    projects.find((p) => p.clientName.toLowerCase().includes(clean)) ||
    projects.find((p) => clean.includes(p.name.toLowerCase())) ||
    projects[0]
  );
}

function resolveTask(
  tasks: DailyTaskItem[],
  hintId?: string,
  hintTitle?: string
): DailyTaskItem | undefined {
  const cleanId = (hintId || '').trim().toLowerCase();
  const cleanTitle = (hintTitle || '').trim().toLowerCase();
  if (cleanId) {
    const byId = tasks.find((t) => t.id.toLowerCase() === cleanId);
    if (byId) return byId;
  }
  if (cleanTitle) {
    return (
      tasks.find((t) => t.title.toLowerCase() === cleanTitle) ||
      tasks.find((t) => t.title.toLowerCase().includes(cleanTitle)) ||
      tasks.find((t) => cleanTitle.includes(t.title.toLowerCase().slice(0, 18)))
    );
  }
  return undefined;
}

function resolveClient(
  clients: LinkedInClientItem[],
  hintId?: string,
  hintNameOrCompany?: string
): LinkedInClientItem | undefined {
  const cleanId = (hintId || '').trim().toLowerCase();
  const cleanQuery = (hintNameOrCompany || '').trim().toLowerCase();
  if (cleanId) {
    const byId = clients.find((c) => c.id.toLowerCase() === cleanId);
    if (byId) return byId;
  }
  if (cleanQuery) {
    return (
      clients.find(
        (c) =>
          c.name.toLowerCase() === cleanQuery || c.company.toLowerCase() === cleanQuery
      ) ||
      clients.find(
        (c) =>
          c.name.toLowerCase().includes(cleanQuery) ||
          c.company.toLowerCase().includes(cleanQuery)
      )
    );
  }
  return undefined;
}

export function buildFullWorkspaceContextForAgent(
  workspace: WorkspaceState,
  settings: WorkspaceSettings
) {
  return {
    today: new Date().toISOString().slice(0, 10),
    businessName: settings.businessName,
    currencyCode: settings.currencyCode,
    workspaceMode: settings.workspaceMode,
    teamMembers: workspace.teamMembers.slice(0, 25).map((m) => ({
      userId: m.userId,
      fullName: m.fullName,
      role: m.role,
      department: m.department,
      engagementType: m.engagementType,
      skills: m.skills,
      status: m.status,
    })),
    projects: workspace.projects.slice(0, 20).map((p) => ({
      id: p.id,
      name: p.name,
      clientName: p.clientName,
      category: p.category,
      status: p.status,
      budget: p.budget,
      deadline: p.deadline,
      leadName: p.leadName,
      sopCount: p.sopSteps.length,
    })),
    tasks: workspace.tasks.slice(0, 30).map((t) => ({
      id: t.id,
      title: t.title,
      projectId: t.projectId,
      projectName: t.projectName,
      assigneeName: t.assigneeName,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
    })),
    clients: workspace.clients.slice(0, 20).map((c) => ({
      id: c.id,
      name: c.name,
      company: c.company,
      stage: c.stage,
      monthlyValue: c.monthlyValue,
      nextFollowUp: c.nextFollowUp,
    })),
    campaigns: workspace.campaigns.slice(0, 10).map((c) => ({
      id: c.id,
      name: c.name,
      channel: c.channel,
      status: c.status,
      budget: c.budget,
      leadsGenerated: c.leadsGenerated,
    })),
    workTemplates: settings.workTemplates.slice(0, 10).map((t) => ({
      name: t.name,
      defaultPriority: t.defaultPriority,
    })),
  };
}

/**
 * Pure deterministic planner/validator that converts raw Gemini function calls
 * into strict, schema-safe workspace mutations ready to execute or preview.
 */
export function normalizeAndPlanAgentActions(
  toolCalls: RawAgentToolCall[],
  workspace: WorkspaceState,
  ownerId: string
): PlannedAgentBundle {
  const actions: PlannedAgentBundle['actions'] = [];
  const warnings: string[] = [];

  // Track virtual projects & members created earlier in the same multi-tool turn
  const virtualProjects: ProjectItem[] = [...workspace.projects];
  const virtualMembers: TeamMemberItem[] = [...workspace.teamMembers];
  const virtualTasks: DailyTaskItem[] = [...workspace.tasks];
  const virtualClients: LinkedInClientItem[] = [...workspace.clients];

  const validProjectStatuses = new Set<ProjectItem['status']>([
    'planning',
    'active',
    'in_review',
    'completed',
  ]);
  const validPriorities = new Set<DailyTaskItem['priority']>([
    'low',
    'medium',
    'high',
    'urgent',
  ]);
  const validTaskStatuses = new Set<DailyTaskItem['status']>([
    'assigned',
    'in_progress',
    'submitted',
    'completed',
  ]);
  const validClientStages = new Set<LinkedInClientItem['stage']>([
    'outreach',
    'qualified',
    'proposal',
    'active_client',
    'retainer',
  ]);
  const validRoles = new Set<UserRole>([
    'admin',
    'hr_manager',
    'ops_manager',
    'marketing_manager',
    'employee',
    'freelancer',
    'field_staff',
  ]);
  const validEngagements = new Set<TeamMemberItem['engagementType']>([
    'full_time',
    'part_time',
    'freelancer',
    'field_contractor',
  ]);
  const validCurrencies = new Set<CurrencyCode>(['USD', 'INR', 'EUR', 'GBP', 'AED']);
  const validModules = new Set<AdminModule>([
    'overview',
    'projects',
    'daily_work',
    'clients',
    'hr',
    'sheets',
    'automations',
    'ai',
    'settings',
  ]);

  const normalizeProjectCategory = (raw: string): ProjectItem['category'] => {
    const k = raw.toLowerCase();
    if (k === 'field_operations' || k.includes('field')) return 'field_operations';
    if (k === 'marketing_launch' || k.includes('market') || k.includes('launch')) {
      return 'marketing_launch';
    }
    if (k === 'internal_product' || k.includes('internal')) return 'internal_product';
    return 'client_delivery';
  };

  const normalizeProjectStatus = (raw: string): ProjectItem['status'] => {
    const k = raw.toLowerCase();
    if (k === 'in_review' || k === 'review') return 'in_review';
    if (validProjectStatuses.has(k as ProjectItem['status'])) {
      return k as ProjectItem['status'];
    }
    return 'active';
  };

  const normalizeCampaignChannel = (raw: string): MarketingCampaignItem['channel'] => {
    const k = raw.toLowerCase();
    if (k === 'whatsapp_broadcast' || k.includes('whatsapp')) return 'whatsapp_broadcast';
    if (k === 'paid_ads' || k.includes('ad')) return 'paid_ads';
    if (k === 'content_seo' || k.includes('seo') || k.includes('content')) return 'content_seo';
    if (k === 'referral' || k.includes('refer')) return 'referral';
    return 'linkedin_outreach';
  };

  for (const call of toolCalls.slice(0, 15)) {
    const args = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
      string,
      unknown
    >;
    const actionId = generateSafeId('act');

    switch (call.name) {
      case 'create_project_with_setup': {
        const name = asCleanString(args.name, 120);
        const clientName = asCleanString(args.clientName, 120) || 'Internal Client';
        if (name.length < 2) {
          warnings.push('Skipped project creation because project name was missing.');
          break;
        }
        const category = normalizeProjectCategory(asCleanString(args.category, 32));
        const status = normalizeProjectStatus(asCleanString(args.status, 32));
        const budget = asPositiveNumber(args.budget, 5000);
        const deadline = asSafeDate(args.deadline, 21);
        const leadMember = resolveTeamMember(virtualMembers, asCleanString(args.leadName, 80));
        const leadName = leadMember?.fullName || asCleanString(args.leadName, 80) || 'Operations Lead';
        const description =
          asCleanString(args.description || args.summary, 600) ||
          `Structured project rollout for ${clientName} managed via OpsPulse AI PM.`;

        const rawSops = Array.isArray(args.sopSteps) ? args.sopSteps : [];
        const sopSteps: SopStep[] = rawSops
          .slice(0, 15)
          .map((item) => {
            if (typeof item === 'string') {
              return {
                id: generateSafeId('sop'),
                title: item.trim().slice(0, 160),
                ownerRole: 'Operations',
                completed: false,
              };
            }
            const obj = (item || {}) as Record<string, unknown>;
            const title = asCleanString(obj.title, 160);
            if (!title) return null;
            return {
              id: generateSafeId('sop'),
              title,
              ownerRole: asCleanString(obj.ownerRole, 60) || 'Team Member',
              completed: false,
              ...(asCleanString(obj.verificationNote, 240)
                ? { verificationNote: asCleanString(obj.verificationNote, 240) }
                : {}),
            };
          })
          .filter((s): s is SopStep => Boolean(s && s.title.length >= 2));

        const projectId = generateSafeId('prj');
        const assignedUserSet = new Set<string>([ownerId]);
        if (leadMember?.userId) assignedUserSet.add(leadMember.userId);

        const rawTasks = Array.isArray(args.initialTasks) ? args.initialTasks : [];
        const tasks: DailyTaskItem[] = [];
        for (const item of rawTasks.slice(0, 12)) {
          const obj = (item || {}) as Record<string, unknown>;
          const title = asCleanString(obj.title, 160);
          if (title.length < 2) continue;
          const assignee = resolveTeamMember(
            virtualMembers,
            asCleanString(obj.assigneeName, 80)
          );
          if (assignee?.userId) assignedUserSet.add(assignee.userId);
          const rawPrio = asCleanString(obj.priority, 20) as DailyTaskItem['priority'];
          const priority = validPriorities.has(rawPrio) ? rawPrio : 'high';
          const guidance = asCleanString(obj.guidance, 1000);
          const guidanceUrl = asSafeHttpUrl(obj.guidanceUrl);
          const task: DailyTaskItem = {
            id: generateSafeId('tsk'),
            title,
            projectId,
            projectName: name,
            assigneeId: assignee?.userId || ownerId,
            assigneeName: assignee?.fullName || asCleanString(obj.assigneeName, 80) || 'Unassigned',
            assigneePhone: assignee?.whatsappPhone || '+14155550101',
            priority,
            status: 'assigned',
            dueDate: asSafeDate(obj.dueDate, 5),
            workNotes: asCleanString(obj.workNotes, 400),
            ...(guidance ? { guidance } : {}),
            ...(guidanceUrl ? { guidanceUrl } : {}),
            followupCount: 0,
            ownerId,
          };
          tasks.push(task);
          virtualTasks.unshift(task);
        }

        const project: ProjectItem = {
          id: projectId,
          name,
          clientName,
          category,
          status,
          budget,
          deadline,
          leadName,
          description,
          assignedUserIds: Array.from(assignedUserSet),
          sopSteps,
          ownerId,
        };
        virtualProjects.unshift(project);

        actions.push({
          id: actionId,
          toolName: 'create_project_with_setup',
          summary: `Create project "${project.name}" (${project.clientName})`,
          details: `${sopSteps.length} SOP step(s) · ${tasks.length} assigned task(s) · Lead: ${leadName} · Due ${deadline}`,
          targetModule: 'projects',
          focusProjectId: project.id,
          reportProjectId: project.id,
          payload: { kind: 'create_project_with_setup', project, tasks },
        });
        break;
      }

      case 'assign_work_task': {
        const title = asCleanString(args.title, 160);
        if (title.length < 2) {
          warnings.push('Skipped task assignment because task title was missing.');
          break;
        }
        let project = resolveProject(
          virtualProjects,
          asCleanString(args.projectId || args.projectName, 120)
        );
        const assignee = resolveTeamMember(
          virtualMembers,
          asCleanString(args.assigneeId || args.assigneeName, 80)
        );

        // Firestore rules enforce that every task references an existing project document.
        // If the workspace currently has zero projects, auto-create a real project first.
        if (!project) {
          const fallbackName = asCleanString(args.projectName, 120) || 'General Operations';
          const autoProject: ProjectItem = {
            id: generateSafeId('prj'),
            name: fallbackName,
            clientName: 'Internal Operations',
            category: 'client_delivery',
            status: 'active',
            budget: 0,
            deadline: asSafeDate(args.dueDate, 14),
            leadName: assignee?.fullName || 'Operations Lead',
            description: `Automatically created to house "${title}" and related work deliverables.`,
            assignedUserIds: Array.from(
              new Set([ownerId, ...(assignee?.userId ? [assignee.userId] : [])])
            ),
            sopSteps: [],
            ownerId,
          };
          virtualProjects.unshift(autoProject);
          project = autoProject;
          actions.push({
            id: generateSafeId('act'),
            toolName: 'create_project_with_setup',
            summary: `Create project "${autoProject.name}" (${autoProject.clientName})`,
            details: `Auto-created container project for assigned work · Due ${autoProject.deadline}`,
            targetModule: 'projects',
            focusProjectId: autoProject.id,
            reportProjectId: autoProject.id,
            payload: { kind: 'create_project_with_setup', project: autoProject, tasks: [] },
          });
        }

        const rawPrio = asCleanString(args.priority, 20) as DailyTaskItem['priority'];
        const priority = validPriorities.has(rawPrio) ? rawPrio : 'high';
        const guidance = asCleanString(args.guidance, 1000);
        const guidanceUrl = asSafeHttpUrl(args.guidanceUrl);

        const task: DailyTaskItem = {
          id: generateSafeId('tsk'),
          title,
          projectId: project.id,
          projectName: project.name,
          assigneeId: assignee?.userId || ownerId,
          assigneeName: assignee?.fullName || asCleanString(args.assigneeName, 80) || 'Team Member',
          assigneePhone: assignee?.whatsappPhone || '+14155550101',
          priority,
          status: 'assigned',
          dueDate: asSafeDate(args.dueDate, 3),
          workNotes: asCleanString(args.workNotes, 400),
          ...(guidance ? { guidance } : {}),
          ...(guidanceUrl ? { guidanceUrl } : {}),
          followupCount: 0,
          ownerId,
        };
        virtualTasks.unshift(task);

        actions.push({
          id: actionId,
          toolName: 'assign_work_task',
          summary: `Assign "${task.title}" to ${task.assigneeName}`,
          details: `Project: ${task.projectName} · Priority: ${task.priority} · Due ${task.dueDate}`,
          targetModule: 'daily_work',
          focusProjectId: project.id,
          whatsappMemberId: task.assigneeId,
          payload: { kind: 'assign_work_task', task },
        });
        break;
      }

      case 'update_work_task': {
        const existing = resolveTask(
          virtualTasks,
          asCleanString(args.taskId, 128),
          asCleanString(args.taskTitleMatch || args.title, 160)
        );
        if (!existing) {
          warnings.push(`Could not find task matching "${asCleanString(args.taskTitleMatch || args.taskId, 80)}".`);
          break;
        }
        const updates: Partial<DailyTaskItem> = {};
        const newTitle = asCleanString(args.newTitle, 160);
        if (newTitle.length >= 2) updates.title = newTitle;

        const rawStatus = asCleanString(args.status, 20) as DailyTaskItem['status'];
        if (validTaskStatuses.has(rawStatus)) {
          updates.status = rawStatus;
          if (rawStatus === 'completed') {
            updates.completedAt = new Date().toISOString().slice(0, 10);
            updates.completedBy = existing.assigneeName;
          }
        }
        const rawPrio = asCleanString(args.priority, 20) as DailyTaskItem['priority'];
        if (validPriorities.has(rawPrio)) updates.priority = rawPrio;

        if (args.dueDate) updates.dueDate = asSafeDate(args.dueDate, 3);
        const guidance = asCleanString(args.guidance, 1000);
        if (guidance) updates.guidance = guidance;
        const completionNotes = asCleanString(args.completionNotes, 1000);
        if (completionNotes) updates.completionNotes = completionNotes;

        const assigneeHint = asCleanString(args.assigneeName, 80);
        if (assigneeHint) {
          const member = resolveTeamMember(virtualMembers, assigneeHint);
          if (member) {
            updates.assigneeId = member.userId;
            updates.assigneeName = member.fullName;
            updates.assigneePhone = member.whatsappPhone;
          }
        }

        if (Object.keys(updates).length === 0) {
          warnings.push(`No valid update fields supplied for task "${existing.title}".`);
          break;
        }

        actions.push({
          id: actionId,
          toolName: 'update_work_task',
          summary: `Update task "${existing.title}"`,
          details: Object.entries(updates)
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(' · '),
          targetModule: 'daily_work',
          payload: { kind: 'update_work_task', taskId: existing.id, updates },
        });
        break;
      }

      case 'delete_work_task': {
        const existing = resolveTask(
          virtualTasks,
          asCleanString(args.taskId, 128),
          asCleanString(args.taskTitleMatch, 160)
        );
        if (!existing) {
          warnings.push(`Could not find task to remove.`);
          break;
        }
        actions.push({
          id: actionId,
          toolName: 'delete_work_task',
          summary: `Remove task "${existing.title}"`,
          details: `Previously assigned to ${existing.assigneeName} (${existing.projectName})`,
          targetModule: 'daily_work',
          payload: { kind: 'delete_work_task', taskId: existing.id },
        });
        break;
      }

      case 'add_project_sop_steps': {
        const project = resolveProject(
          virtualProjects,
          asCleanString(args.projectId || args.projectName, 120)
        );
        if (!project) {
          warnings.push('No project found to attach SOP steps.');
          break;
        }
        const rawSteps = Array.isArray(args.steps) ? args.steps : [];
        const steps: SopStep[] = rawSteps
          .slice(0, 15)
          .map((item) => {
            if (typeof item === 'string') {
              return {
                id: generateSafeId('sop'),
                title: item.trim().slice(0, 160),
                ownerRole: 'Field Staff',
                completed: false,
              };
            }
            const obj = (item || {}) as Record<string, unknown>;
            const title = asCleanString(obj.title, 160);
            if (!title) return null;
            return {
              id: generateSafeId('sop'),
              title,
              ownerRole: asCleanString(obj.ownerRole, 60) || 'Field Staff',
              completed: false,
            };
          })
          .filter((s): s is SopStep => Boolean(s && s.title.length >= 2));

        if (steps.length === 0) break;
        actions.push({
          id: actionId,
          toolName: 'add_project_sop_steps',
          summary: `Add ${steps.length} SOP step(s) to "${project.name}"`,
          details: steps.map((s) => s.title).slice(0, 3).join(' · '),
          targetModule: 'projects',
          payload: { kind: 'add_project_sop_steps', projectId: project.id, steps },
        });
        break;
      }

      case 'update_project_status': {
        const project = resolveProject(
          virtualProjects,
          asCleanString(args.projectId || args.projectName, 120)
        );
        const rawStatusInput = asCleanString(args.status, 32);
        const normalizedStatus = normalizeProjectStatus(rawStatusInput);
        if (!project || !rawStatusInput) {
          warnings.push('Could not update project status (invalid project or status).');
          break;
        }
        actions.push({
          id: actionId,
          toolName: 'update_project_status',
          summary: `Set "${project.name}" status to ${normalizedStatus}`,
          details: `Client: ${project.clientName}`,
          targetModule: 'projects',
          payload: { kind: 'update_project_status', projectId: project.id, status: normalizedStatus },
        });
        break;
      }

      case 'add_linkedin_client': {
        const name = asCleanString(args.name, 120);
        const company = asCleanString(args.company, 120);
        if (name.length < 2 || company.length < 2) {
          warnings.push('Skipped client creation because contact name or company was missing.');
          break;
        }
        const rawStage = asCleanString(args.stage, 32) as LinkedInClientItem['stage'];
        const stage = validClientStages.has(rawStage) ? rawStage : 'outreach';
        const rawPhone = asCleanString(args.whatsappPhone, 24);
        const whatsappPhone = PHONE_PATTERN.test(rawPhone) ? rawPhone : '+14155550199';
        const rawEmail = asCleanString(args.email, 160);
        const email = EMAIL_PATTERN.test(rawEmail)
          ? rawEmail
          : `${name.toLowerCase().replace(/[^a-z0-9]/g, '.').slice(0, 20) || 'contact'}@${company.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'client'}.com`;
        const linkedinUrl = asSafeHttpUrl(args.linkedinUrl) || 'https://linkedin.com';

        const client: LinkedInClientItem = {
          id: generateSafeId('cli'),
          name,
          company,
          linkedinUrl,
          whatsappPhone,
          email,
          stage,
          monthlyValue: asPositiveNumber(args.monthlyValue, 2500),
          nextFollowUp: asSafeDate(args.nextFollowUp, 3),
          notes: asCleanString(args.notes, 800) || 'Added via AI Project Manager Agent.',
          ownerId,
        };
        virtualClients.unshift(client);

        actions.push({
          id: actionId,
          toolName: 'add_linkedin_client',
          summary: `Add client ${client.name} (${client.company})`,
          details: `Stage: ${client.stage} · Monthly Value: ${client.monthlyValue} · Follow-up ${client.nextFollowUp}`,
          targetModule: 'clients',
          payload: { kind: 'add_linkedin_client', client },
        });
        break;
      }

      case 'update_client_stage': {
        const client = resolveClient(
          virtualClients,
          asCleanString(args.clientId, 128),
          asCleanString(args.clientNameOrCompany, 120)
        );
        const rawStage = asCleanString(args.stage, 32) as LinkedInClientItem['stage'];
        if (!client || !validClientStages.has(rawStage)) {
          warnings.push('Could not update client CRM stage.');
          break;
        }
        actions.push({
          id: actionId,
          toolName: 'update_client_stage',
          summary: `Move ${client.name} (${client.company}) to "${rawStage}"`,
          details: `LinkedIn CRM pipeline updated`,
          targetModule: 'clients',
          payload: { kind: 'update_client_stage', clientId: client.id, stage: rawStage },
        });
        break;
      }

      case 'create_marketing_campaign': {
        const name = asCleanString(args.name, 120);
        if (name.length < 2) break;
        const channel = normalizeCampaignChannel(asCleanString(args.channel, 32));
        const rawStatus = asCleanString(args.status, 24);
        const status = (
          ['planned', 'active', 'paused', 'completed'].includes(rawStatus) ? rawStatus : 'active'
        ) as MarketingCampaignItem['status'];
        const campaign: MarketingCampaignItem = {
          id: generateSafeId('cmp'),
          name,
          channel,
          status,
          budget: asPositiveNumber(args.budget, 1500),
          leadsGenerated: asPositiveNumber(args.leadsGenerated, 0),
          ownerName: asCleanString(args.ownerName, 80) || 'Marketing Lead',
          ownerId,
        };
        actions.push({
          id: actionId,
          toolName: 'create_marketing_campaign',
          summary: `Launch campaign "${campaign.name}" (${campaign.channel})`,
          details: `Budget: ${campaign.budget} · Status: ${campaign.status}`,
          targetModule: 'clients',
          payload: { kind: 'create_marketing_campaign', campaign },
        });
        break;
      }

      case 'add_team_member': {
        const fullName = asCleanString(args.fullName, 120);
        if (fullName.length < 2) break;
        const rawRole = asCleanString(args.role, 32) as UserRole;
        const role = validRoles.has(rawRole) ? rawRole : 'freelancer';
        const rawEng = asCleanString(args.engagementType, 32) as TeamMemberItem['engagementType'];
        const engagementType = validEngagements.has(rawEng) ? rawEng : 'freelancer';
        const rawPhone = asCleanString(args.whatsappPhone, 24);
        const whatsappPhone = PHONE_PATTERN.test(rawPhone) ? rawPhone : '+14155550155';
        const rawEmail = asCleanString(args.email, 160);
        const email = EMAIL_PATTERN.test(rawEmail)
          ? rawEmail
          : `${fullName.toLowerCase().replace(/[^a-z0-9]/g, '.').slice(0, 24) || 'member'}@team.opspulse.app`;

        const userId = generateSafeId('usr');
        const member: TeamMemberItem = {
          id: userId,
          userId,
          fullName,
          email,
          whatsappPhone,
          role,
          department: asCleanString(args.department, 80) || 'Operations',
          engagementType,
          skills: asCleanString(args.skills, 260) || 'Project Delivery',
          rateLabel: asCleanString(args.rateLabel, 60) || '$35/hr',
          linkedinOrPortfolio: asSafeHttpUrl(args.linkedinOrPortfolio) || '',
          status: 'active',
        };
        virtualMembers.push(member);

        actions.push({
          id: actionId,
          toolName: 'add_team_member',
          summary: `Add ${member.fullName} (${member.role}) to team`,
          details: `Dept: ${member.department} · ${member.engagementType} · ${member.rateLabel}`,
          targetModule: 'hr',
          payload: { kind: 'add_team_member', member },
        });
        break;
      }

      case 'create_candidate_invite_link': {
        const rawRole = asCleanString(args.role, 32) as UserRole;
        const role: OnboardingInviteItem['role'] =
          validRoles.has(rawRole) && rawRole !== 'admin' ? rawRole : 'freelancer';
        const rawEng = asCleanString(args.engagementType, 32) as TeamMemberItem['engagementType'];
        const engagementType = validEngagements.has(rawEng) ? rawEng : 'freelancer';
        const department = asCleanString(args.department, 80) || 'Operations';
        const token = `JOIN-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const invite: OnboardingInviteItem = {
          id: generateSafeId('inv'),
          token,
          role,
          department,
          engagementType,
          status: 'open',
          createdBy: ownerId,
        };
        actions.push({
          id: actionId,
          toolName: 'create_candidate_invite_link',
          summary: `Generate candidate invite link (${invite.token})`,
          details: `Role: ${invite.role} · Dept: ${invite.department} · ${invite.engagementType}`,
          targetModule: 'hr',
          payload: { kind: 'create_candidate_invite_link', invite },
        });
        break;
      }

      case 'update_workspace_customization': {
        const patch: Partial<WorkspaceSettings> = {};
        const businessName = asCleanString(args.businessName, 80);
        if (businessName.length >= 2) patch.businessName = businessName;
        const rawCurr = asCleanString(args.currencyCode, 8) as CurrencyCode;
        if (validCurrencies.has(rawCurr)) patch.currencyCode = rawCurr;
        const rawMode = asCleanString(args.workspaceMode, 16);
        if (rawMode === 'focused' || rawMode === 'full') patch.workspaceMode = rawMode;
        const greeting = asCleanString(args.whatsappGreeting, 180);
        if (greeting) patch.whatsappGreeting = greeting;
        const footer = asCleanString(args.whatsappFooter, 240);
        if (footer) patch.whatsappFooter = footer;

        let newTemplate: WorkTemplateItem | undefined;
        const tplName = asCleanString(args.newTemplateName, 80);
        const tplGuidance = asCleanString(args.newTemplateGuidance, 800);
        if (tplName.length >= 2 && tplGuidance.length >= 4) {
          const rawPrio = asCleanString(args.newTemplatePriority, 20) as DailyTaskItem['priority'];
          newTemplate = {
            id: generateSafeId('tpl'),
            name: tplName,
            titlePrefix: asCleanString(args.newTemplatePrefix, 120) || tplName,
            defaultPriority: validPriorities.has(rawPrio) ? rawPrio : 'high',
            guidance: tplGuidance,
          };
        }

        if (Object.keys(patch).length === 0 && !newTemplate) break;
        const summaryParts: string[] = [];
        if (patch.businessName) summaryParts.push(`Brand: ${patch.businessName}`);
        if (patch.currencyCode) summaryParts.push(`Currency: ${patch.currencyCode}`);
        if (patch.workspaceMode) summaryParts.push(`Mode: ${patch.workspaceMode}`);
        if (newTemplate) summaryParts.push(`Template: ${newTemplate.name}`);

        actions.push({
          id: actionId,
          toolName: 'update_workspace_customization',
          summary: `Update workspace settings`,
          details: summaryParts.join(' · ') || 'Custom preferences updated',
          targetModule: 'settings',
          payload: { kind: 'update_workspace_customization', patch, newTemplate },
        });
        break;
      }

      case 'navigate_admin_view': {
        const rawMod = asCleanString(args.module, 32) as AdminModule;
        const module = validModules.has(rawMod) ? rawMod : undefined;
        const openReport = Boolean(args.openClientReport);
        const reportProject = openReport
          ? resolveProject(virtualProjects, asCleanString(args.projectName, 120))
          : undefined;

        if (!module && !reportProject) break;
        actions.push({
          id: actionId,
          toolName: 'navigate_admin_view',
          summary: reportProject
            ? `Open Client Delivery Report for "${reportProject.name}"`
            : `Open ${module} workspace`,
          details: reportProject ? `Ready to share with ${reportProject.clientName}` : 'Switched active module',
          targetModule: module,
          reportProjectId: reportProject?.id,
          payload: {
            kind: 'navigate_admin_view',
            module,
            openReportProjectId: reportProject?.id,
          },
        });
        break;
      }

      case 'create_automation_flow': {
        const flowName = asCleanString(args.name, 120) || 'Automated Make / n8n Workflow';
        const validTriggers = new Set<AutomationTriggerType>([
          'project.created',
          'task.assigned',
          'task.submitted',
          'task.completed',
          'client.added',
          'candidate.onboarded',
        ]);
        const validActionTypes = new Set<AutomationActionType>([
          'n8n_webhook',
          'whatsapp_followup',
          'google_sheets_row',
          'crm_followup',
          'slack_or_email_notify',
        ]);
        const rawTrigger = asCleanString(args.trigger, 40) as AutomationTriggerType;
        const trigger: AutomationTriggerType = validTriggers.has(rawTrigger)
          ? rawTrigger
          : 'task.assigned';
        const webhookUrl = asSafeHttpUrl(args.webhookUrl, 260) || '';
        const rawSteps = Array.isArray(args.actionSteps)
          ? args.actionSteps
          : Array.isArray(args.actionTypes)
            ? args.actionTypes.map((t) => ({ type: t }))
            : [];
        const steps: AutomationStep[] = rawSteps
          .slice(0, 6)
          .map((st) => {
            const obj =
              typeof st === 'string'
                ? { type: st }
                : st && typeof st === 'object'
                  ? (st as Record<string, unknown>)
                  : {};
            const rawType = asCleanString(obj.type, 40) as AutomationActionType;
            const type: AutomationActionType = validActionTypes.has(rawType)
              ? rawType
              : 'n8n_webhook';
            return {
              id: generateSafeId('stp'),
              type,
              label: asCleanString(obj.label, 90) || 'Execute Automation Step',
              configSummary:
                asCleanString(obj.configSummary, 180) ||
                'Dispatches structured ERP payload to Make.com / n8n endpoint',
            };
          });
        if (steps.length === 0) {
          steps.push(
            {
              id: generateSafeId('stp'),
              type: 'n8n_webhook',
              label: 'Trigger Make.com / n8n Webhook',
              configSummary: 'Send real-time ERP JSON payload to your external scenario',
            },
            {
              id: generateSafeId('stp'),
              type: 'google_sheets_row',
              label: 'Track Run in Google Sheets',
              configSummary: 'Log event execution & growth metrics automatically',
            }
          );
        }

        const flow: AutomationFlow = {
          id: generateSafeId('auto'),
          name: flowName,
          description:
            asCleanString(args.description, 420) ||
            `Automated workflow created from founder prompt for ${trigger}.`,
          trigger,
          conditionLabel: asCleanString(args.conditionLabel, 120) || 'All matching events',
          n8nWebhookUrl: webhookUrl,
          active: true,
          steps,
          runCount: 0,
          createdAt: new Date().toISOString().slice(0, 10),
        };

        actions.push({
          id: actionId,
          toolName: 'create_automation_flow',
          summary: `Create & activate automation "${flow.name}"`,
          details: `Trigger: ${flow.trigger} · ${flow.steps.length} steps · ${webhookUrl ? 'Live webhook attached' : 'Ready for Make.com / n8n webhook URL'}`,
          targetModule: 'automations',
          payload: { kind: 'create_automation_flow', flow },
        });
        break;
      }

      case 'launch_30day_social_plan': {
        const brand =
          asCleanString(args.brandOrClient ?? args.brandName, 100) || 'Brand Growth';
        const segment = asCleanString(args.businessSegment, 60) || 'D2C / SMB Growth';
        const goal =
          asCleanString(args.campaignGoal ?? args.primaryGoal, 240) ||
          '30-day multi-channel social media growth, reels engagement & lead conversion';
        const rawChannels = Array.isArray(args.channels)
          ? args.channels.map((c) => asCleanString(c, 40)).filter(Boolean)
          : [];
        const channels =
          rawChannels.length > 0
            ? rawChannels
            : ['Instagram Reels', 'LinkedIn', 'Meta Ads', 'Influencers & UGC', 'WhatsApp'];
        const pillars = Array.isArray(args.customContentPillars)
          ? args.customContentPillars.map((c) => asCleanString(c, 80)).filter(Boolean)
          : [];

        const startIso = asSafeDate(args.startDate, 0);
        const startMs = Date.parse(`${startIso}T12:00:00Z`) || Date.now();
        const addDaysIso = (days: number) =>
          new Date(startMs + days * 86400000).toISOString().slice(0, 10);

        const budget = asPositiveNumber(args.budget ?? args.monthlyBudget, 4500);
        const marketingLead =
          resolveTeamMember(virtualMembers, 'marketing') ||
          resolveTeamMember(virtualMembers, 'content') ||
          resolveTeamMember(virtualMembers, '');
        const creativeMember =
          resolveTeamMember(virtualMembers, 'design') ||
          resolveTeamMember(virtualMembers, 'freelancer') ||
          marketingLead;
        const opsMember =
          resolveTeamMember(virtualMembers, 'ops') ||
          resolveTeamMember(virtualMembers, 'field') ||
          marketingLead;

        const projectId = generateSafeId('proj');
        const projectName = `${brand} — 30-Day Social & Omnichannel Growth Plan`;
        const milestones: ProjectMilestone[] = [
          {
            id: generateSafeId('ms'),
            title: 'Week 1: Brand Positioning, 30-Day Calendar & Influencer Shortlist',
            dueDate: addDaysIso(7),
            status: 'in_progress',
            ownerName: marketingLead?.fullName || 'Ananya (CMO)',
            notes: `Segment: ${segment}. Channels: ${channels.join(', ')}. ${pillars.length > 0 ? `Pillars: ${pillars.join(' · ')}` : 'Lock USP hooks & creator shortlist.'}`,
          },
          {
            id: generateSafeId('ms'),
            title: 'Week 2: Reels, Carousels, UGC Creatives & Paid Ads Launch',
            dueDate: addDaysIso(14),
            status: 'upcoming',
            ownerName: creativeMember?.fullName || 'Creative Team',
            notes: 'Edit & publish Batch 1 Reels/Shorts, carousels, and launch Meta/Google test sets.',
          },
          {
            id: generateSafeId('ms'),
            title: 'Week 3: Influencer Collabs, Retargeting & WhatsApp Conversion Flow',
            dueDate: addDaysIso(21),
            status: 'upcoming',
            ownerName: marketingLead?.fullName || 'Ananya (CMO)',
            notes: 'Activate creator whitelisting, comment-to-DM replies, and warm WhatsApp follow-up loop.',
          },
          {
            id: generateSafeId('ms'),
            title: 'Week 4: Full Growth Analytics, ROAS Audit & Month-2 Scale Plan',
            dueDate: addDaysIso(30),
            status: 'upcoming',
            ownerName: opsMember?.fullName || 'Meera (COO)',
            notes: 'Compile engagement, CPA/ROAS, ChatGPT/AEO visibility, and client handover report.',
          },
        ];

        const sopSteps: SopStep[] = [
          {
            id: generateSafeId('sop'),
            title: 'Audit USP, 5-Stage Awareness Funnel & Competitor Hooks (1950–2030 Framework)',
            ownerRole: 'marketing_manager',
            completed: false,
          },
          {
            id: generateSafeId('sop'),
            title: 'Approve 30-Day Content Calendar (Reels, LinkedIn Posts, Carousels & Stories)',
            ownerRole: 'marketing_manager',
            completed: false,
          },
          {
            id: generateSafeId('sop'),
            title: 'Produce & QA Short-Form Reels Editing, Subtitles & Thumbstop Visuals',
            ownerRole: 'freelancer',
            completed: false,
          },
          {
            id: generateSafeId('sop'),
            title: 'Source 15 Micro/Mid Influencers, Send Seeding Briefs & Negotiate UGC Rights',
            ownerRole: 'marketing_manager',
            completed: false,
          },
          {
            id: generateSafeId('sop'),
            title: 'Connect Make.com / n8n Auto-Scheduler & Meta/Google Pixel Conversion Tracking',
            ownerRole: 'ops_manager',
            completed: false,
          },
          {
            id: generateSafeId('sop'),
            title: 'Publish Weekly Engagement, ROAS & AEO/GEO Growth Scorecard',
            ownerRole: 'marketing_manager',
            completed: false,
          },
        ];

        const assignedIds = Array.from(
          new Set(
            [marketingLead?.userId, creativeMember?.userId, opsMember?.userId].filter(
              (x): x is string => Boolean(x)
            )
          )
        );

        const project: ProjectItem = {
          id: projectId,
          name: projectName.slice(0, 140),
          clientName: brand,
          category: 'marketing_launch',
          status: 'active',
          leadName: marketingLead?.fullName || 'Ananya (CMO)',
          budget,
          deadline: addDaysIso(30),
          description: `${segment} 30-day growth sprint (${channels.join(', ')}). Goal: ${goal}.`,
          ownerId,
          assignedUserIds: assignedIds.slice(0, 25),
          sopSteps,
          milestones,
        };

        const taskTemplates: Array<{
          title: string;
          member: TeamMemberItem | undefined;
          priority: DailyTaskItem['priority'];
          dueOffset: number;
          guidance: string;
        }> = [
          {
            title: `Day 1–5: Build 30-Day Content Calendar & Viral Hooks (${brand})`,
            member: marketingLead,
            priority: 'urgent',
            dueOffset: 4,
            guidance: `Map 12 Reels, 12 LinkedIn/Carousel posts, and 6 conversion offers across ${channels.join(', ')} tailored for ${segment}.`,
          },
          {
            title: `Day 6–12: Design Creatives & Edit Batch-1 Reels (6 Videos + Captions)`,
            member: creativeMember,
            priority: 'high',
            dueOffset: 10,
            guidance: 'Deliver vertical 9:16 Reels with 2-second visual hooks, kinetic captions, and brand CTA end-cards.',
          },
          {
            title: `Day 8–16: Influencer Discovery, Outreach & Creator UGC Briefs`,
            member: marketingLead,
            priority: 'high',
            dueOffset: 14,
            guidance: `Shortlist 15 relevant ${segment} creators, pitch barter/paid collabs, and secure paid-ad whitelisting rights.`,
          },
          {
            title: `Day 12–20: Launch Meta & Google Ads + WhatsApp Follow-Up Loop`,
            member: opsMember,
            priority: 'high',
            dueOffset: 18,
            guidance: 'Launch CBO creative tests, verify pixel/UTM tracking, and wire lead capture into WhatsApp & CRM.',
          },
          {
            title: `Day 22–30: Compile 30-Day Growth Analytics, ROAS & Month-2 Roadmap`,
            member: marketingLead,
            priority: 'medium',
            dueOffset: 29,
            guidance: 'Report reach, engagement rate, leads, CPA/ROAS, and ChatGPT/AEO brand mentions for client review.',
          },
        ];

        const tasks: DailyTaskItem[] = taskTemplates.map((tpl) => {
          const m = tpl.member || virtualMembers[0];
          return {
            id: generateSafeId('tsk'),
            title: tpl.title.slice(0, 180),
            projectId,
            projectName: project.name,
            assigneeId: m?.userId || ownerId,
            assigneeName: m?.fullName || 'Marketing Team',
            assigneePhone: m?.whatsappPhone || '+15550100000',
            priority: tpl.priority,
            status: 'assigned',
            dueDate: addDaysIso(tpl.dueOffset),
            workNotes: `30-day social media execution sprint for ${brand} (${segment}).`,
            guidance: tpl.guidance,
            ownerId,
          };
        });

        const primaryChannel: MarketingCampaignItem['channel'] = channels.some((c) =>
          /meta|google|paid|ads/i.test(c)
        )
          ? 'paid_ads'
          : channels.some((c) => /linkedin/i.test(c))
            ? 'linkedin_outreach'
            : channels.some((c) => /whatsapp/i.test(c))
              ? 'whatsapp_broadcast'
              : 'content_seo';

        const campaign: MarketingCampaignItem = {
          id: generateSafeId('cmp'),
          name: `${brand} — 30-Day Omnichannel Social & Growth Sprint`.slice(0, 140),
          channel: primaryChannel,
          status: 'active',
          budget,
          leadsGenerated: 0,
          ownerName: marketingLead?.fullName || 'Ananya (CMO)',
          ownerId,
        };

        let flow: AutomationFlow | undefined;
        if (args.includeAutomationFlow !== false) {
          flow = {
            id: generateSafeId('auto'),
            name: `${brand} — 30-Day Social Auto-Publisher (Make/n8n)`.slice(0, 120),
            description: `Automatically sends approved ${brand} Reels, creatives, and scheduled post payloads to Make.com / n8n for multi-channel publishing and Google Sheets growth tracking.`,
            trigger: 'task.completed',
            conditionLabel: `Project is ${brand} 30-Day Social Plan`,
            n8nWebhookUrl: '',
            active: true,
            steps: [
              {
                id: generateSafeId('stp'),
                type: 'n8n_webhook',
                label: 'Send Approved Creative to Make.com / n8n',
                configSummary: 'Dispatch caption, asset URL, scheduled date & platform tags',
              },
              {
                id: generateSafeId('stp'),
                type: 'google_sheets_row',
                label: 'Log Scheduled Post & Analytics Row',
                configSummary: 'Track publishing timestamp, channel & engagement KPIs in Sheets',
              },
              {
                id: generateSafeId('stp'),
                type: 'whatsapp_followup',
                label: 'Notify Founder on Published Asset',
                configSummary: 'Send confirmation link via WhatsApp once live',
              },
            ],
            runCount: 0,
            createdAt: startIso,
          };
        }

        virtualProjects.unshift(project);
        actions.push({
          id: actionId,
          toolName: 'launch_30day_social_plan',
          summary: `Launch 30-day social & growth plan for "${brand}"`,
          details: `4 weekly milestones · ${sopSteps.length} SOP gates · ${tasks.length} scheduled tasks · Campaign tracker${flow ? ' · Make/n8n auto-publisher flow' : ''}`,
          targetModule: 'projects',
          focusProjectId: project.id,
          payload: {
            kind: 'launch_30day_social_plan',
            project,
            tasks,
            campaign,
            flow,
          },
        });
        break;
      }

      case 'triage_linkedin_inbox_lead': {
        const senderName = asCleanString(args.senderName, 120) || 'LinkedIn Prospect';
        const company = asCleanString(args.company, 120) || 'LinkedIn Account';
        const rawStage = asCleanString(args.stage, 30) as LinkedInClientItem['stage'];
        const stage: LinkedInClientItem['stage'] = validClientStages.has(rawStage)
          ? rawStage
          : 'qualified';
        const nextFollowUp = asSafeDate(args.nextFollowUp, 2);
        const monthlyValue = asPositiveNumber(
          args.monthlyValue ?? args.estimatedMonthlyValue,
          3000
        );
        const meetingTitle = asCleanString(args.meetingTitle, 140);
        const summaryNote = asCleanString(args.opportunitySummary, 600);
        const rawPhone = asCleanString(args.whatsappPhone, 24);
        const rawEmail = asCleanString(args.email, 160);

        const client: LinkedInClientItem = {
          id: generateSafeId('cli'),
          name: senderName,
          company,
          linkedinUrl: asSafeHttpUrl(args.linkedinUrl, 260) || 'https://www.linkedin.com',
          whatsappPhone: PHONE_PATTERN.test(rawPhone) ? rawPhone : '',
          email: EMAIL_PATTERN.test(rawEmail) ? rawEmail : '',
          stage,
          monthlyValue,
          nextFollowUp,
          notes: [
            summaryNote || 'Triaged from LinkedIn inbox by CEO Agent (Nitya).',
            meetingTitle ? `Proposed Meeting: ${meetingTitle}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
            .slice(0, 1000),
          ownerId,
        };

        const activeProject = virtualProjects[0];
        const rawTasks = Array.isArray(args.delegatedTasks) ? args.delegatedTasks : [];
        const delegatedInputs =
          rawTasks.length > 0
            ? rawTasks.slice(0, 5)
            : [
                {
                  title: meetingTitle
                    ? `Prepare & host meeting: ${meetingTitle}`
                    : `Follow up & book discovery call with ${senderName} (${company})`,
                  assigneeName: 'sales',
                  priority: 'high',
                  dueDate: nextFollowUp,
                  guidance: `Review LinkedIn inbox context (${summaryNote || 'warm reply'}) and send meeting invite + tailored deck.`,
                },
              ];

        const tasks: DailyTaskItem[] = delegatedInputs.map((dt) => {
          const obj = dt && typeof dt === 'object' ? (dt as Record<string, unknown>) : {};
          const member = resolveTeamMember(virtualMembers, asCleanString(obj.assigneeName, 80));
          const rawPrio = asCleanString(obj.priority, 20) as DailyTaskItem['priority'];
          return {
            id: generateSafeId('tsk'),
            title: asCleanString(obj.title, 180) || `LinkedIn follow-up: ${senderName}`,
            projectId: activeProject?.id || 'proj_linkedin_ops',
            projectName: activeProject?.name || 'LinkedIn Opportunity Pipeline',
            assigneeId: member?.userId || ownerId,
            assigneeName: member?.fullName || 'Sales & Ops Team',
            assigneePhone: member?.whatsappPhone || '+15550100000',
            priority: validPriorities.has(rawPrio) ? rawPrio : 'high',
            status: 'assigned',
            dueDate: asSafeDate(obj.dueDate, 2),
            workNotes: `Delegated by CEO Agent from LinkedIn inbox (${senderName} · ${company}).`,
            guidance: asCleanString(obj.guidance, 1000) || undefined,
            ownerId,
          };
        });

        actions.push({
          id: actionId,
          toolName: 'triage_linkedin_inbox_lead',
          summary: `Triage LinkedIn inbox lead "${senderName}" (${company})`,
          details: `Added to CRM (${stage}) · ${tasks.length} delegated task(s) assigned`,
          targetModule: 'clients',
          payload: {
            kind: 'triage_linkedin_inbox_lead',
            client,
            tasks,
          },
        });
        break;
      }

      default:
        warnings.push(`Unsupported tool call "${call.name}" ignored.`);
    }
  }

  return { actions, warnings };
}

/**
 * Detects when an admin likely requested a workspace mutation (creating a project,
 * assigning a task, adding a client/campaign/invite, setting up an automation, or 30-day plan)
 * yet the model returned zero tool calls.
 */
export function detectUnrecordedActionIntent(prompt: string, plannedActionCount: number): boolean {
  if (plannedActionCount > 0) return false;
  const clean = prompt.trim().toLowerCase();
  if (!clean) return false;
  // Ignore explicit read-only / audit instructions
  if (clean.includes('without changing') || clean.includes('do not change') || clean.includes('audit')) {
    return false;
  }
  return /\b(create|add|assign|launch|set up|setup|automate|automation|30.?day|make a new|start a new|new project|onboard|generate.*invite|approve|delete|remove|triage)\b/i.test(
    clean
  );
}

