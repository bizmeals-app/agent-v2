import {
  AdminModule,
  CurrencyCode,
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  ProjectItem,
  TeamMemberItem,
  UserRole,
  WorkTemplateItem,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';

export const DEFAULT_WORK_TEMPLATES: WorkTemplateItem[] = [
  {
    id: 'tpl_reels',
    name: 'Social Media Reels Sprint',
    titlePrefix: 'Create & deliver 3 short-form reels for',
    defaultPriority: 'high',
    guidance:
      'Use approved client brand kit, keep hook under 3 seconds, add clean burned-in captions, and export 1080x1920 MP4.',
    guidanceUrl: 'https://drive.google.com',
  },
  {
    id: 'tpl_field_audit',
    name: 'Field Site Audit & Photo Log',
    titlePrefix: 'Complete on-site audit & photo log for',
    defaultPriority: 'urgent',
    guidance:
      'Capture daylight wide + close-up photos, verify all safety & display checks, and collect store manager sign-off before departure.',
  },
  {
    id: 'tpl_linkedin_outreach',
    name: 'LinkedIn Lead Research & Outreach',
    titlePrefix: 'Build 25 qualified LinkedIn decision-maker leads for',
    defaultPriority: 'medium',
    guidance:
      'Verify company headcount, decision-maker role, email, and personalized first-line outreach note in the CRM sheet.',
  },
];

export function createDefaultWorkspaceSettings(): WorkspaceSettings {
  return {
    businessName: 'BizMeals ERP',
    currencyCode: 'USD',
    adminWhatsappPhone: '+14155550101',
    workspaceMode: 'full',
    visibleModules: [
      'overview',
      'projects',
      'daily_work',
      'clients',
      'hr',
      'sheets',
      'automations',
      'ai',
      'settings',
    ],
    whatsappGreeting: 'Hi {name}, here is your daily work brief for {date}:',
    whatsappFooter:
      'Once finished, submit your completion details & proof link in our portal so it automatically records in our completed log.',
    workTemplates: DEFAULT_WORK_TEMPLATES.map((t) => ({ ...t })),
  };
}

export function normalizeWorkspaceSettings(
  raw: Partial<WorkspaceSettings> | null | undefined
): WorkspaceSettings {
  const defaults = createDefaultWorkspaceSettings();
  if (!raw || typeof raw !== 'object') return defaults;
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
  const currencyCode: CurrencyCode =
    raw.currencyCode && validCurrencies.has(raw.currencyCode) ? raw.currencyCode : defaults.currencyCode;
  const workspaceMode = raw.workspaceMode === 'focused' ? 'focused' : 'full';
  const rawBusinessName =
    typeof raw.businessName === 'string' ? raw.businessName.trim().slice(0, 80) : '';
  const businessName =
    rawBusinessName.length >= 2 && rawBusinessName !== 'OpsPulse ERP'
      ? rawBusinessName
      : defaults.businessName;
  const adminWhatsappPhone =
    typeof raw.adminWhatsappPhone === 'string' && PHONE_PATTERN.test(raw.adminWhatsappPhone.trim())
      ? raw.adminWhatsappPhone.trim().slice(0, 24)
      : defaults.adminWhatsappPhone;
  const visibleSet = new Set<AdminModule>(
    Array.isArray(raw.visibleModules)
      ? raw.visibleModules.filter((m): m is AdminModule => validModules.has(m as AdminModule))
      : defaults.visibleModules
  );
  // Always preserve overview, daily_work, and settings so the admin is never locked out
  visibleSet.add('overview');
  visibleSet.add('daily_work');
  visibleSet.add('settings');

  const workTemplates = Array.isArray(raw.workTemplates)
    ? raw.workTemplates
        .filter((t) => t && typeof t.name === 'string' && t.name.trim().length >= 2)
        .slice(0, 20)
        .map((t) => ({
          id: sanitizeId(t.id || generateSafeId('tpl')),
          name: t.name.trim().slice(0, 80),
          titlePrefix: String(t.titlePrefix || '').trim().slice(0, 120),
          defaultPriority: (['low', 'medium', 'high', 'urgent'].includes(t.defaultPriority)
            ? t.defaultPriority
            : 'high') as DailyTaskItem['priority'],
          guidance: String(t.guidance || '').trim().slice(0, 1000),
          guidanceUrl: t.guidanceUrl ? String(t.guidanceUrl).trim().slice(0, 260) : undefined,
        }))
    : defaults.workTemplates;

  return {
    businessName,
    currencyCode,
    adminWhatsappPhone,
    workspaceMode,
    visibleModules: Array.from(visibleSet),
    whatsappGreeting:
      typeof raw.whatsappGreeting === 'string' && raw.whatsappGreeting.trim()
        ? raw.whatsappGreeting.trim().slice(0, 180)
        : defaults.whatsappGreeting,
    whatsappFooter:
      typeof raw.whatsappFooter === 'string' && raw.whatsappFooter.trim()
        ? raw.whatsappFooter.trim().slice(0, 240)
        : defaults.whatsappFooter,
    workTemplates,
  };
}

export const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const PHONE_PATTERN = /^[+]?[0-9\s\-()]{7,24}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${sanitizeId(prefix)}_${Date.now().toString(36)}_${rand}`;
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export interface WhatsAppTemplateOptions {
  greeting?: string;
  footer?: string;
  businessName?: string;
}

export function buildWhatsAppDailyBrief(
  memberName: string,
  tasks: DailyTaskItem[],
  dateLabel: string,
  options?: WhatsAppTemplateOptions
): string {
  const brand = options?.businessName?.trim() || 'BizMeals ERP';
  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  if (activeTasks.length === 0) {
    return `Hi ${memberName}, quick daily check-in for ${dateLabel}: you currently have no pending tasks assigned in ${brand}. Please reply here if you have bandwidth for new deliverables.`;
  }

  const lines = activeTasks.map((task, idx) => {
    const priorityTag = task.priority.toUpperCase();
    const guidancePart = task.guidance ? `\n   Guidance: ${task.guidance}` : '';
    const linkPart = task.guidanceUrl ? `\n   Reference: ${task.guidanceUrl}` : '';
    const notePart = task.workNotes ? ` | Notes: ${task.workNotes}` : '';
    return `${idx + 1}. [${priorityTag}] ${task.title} — Project: ${task.projectName} (Due: ${task.dueDate})${notePart}${guidancePart}${linkPart}`;
  });

  const greetingTemplate =
    options?.greeting?.trim() || 'Hi {name}, here is your daily work brief for {date}:';
  const greeting = greetingTemplate
    .replace(/\{name\}/gi, memberName)
    .replace(/\{date\}/gi, dateLabel)
    .replace(/\{business\}/gi, brand);

  const footer =
    options?.footer?.trim() ||
    `Once finished, submit your completion details & proof link in ${brand} so it automatically records in our completed log.`;

  return [greeting, '', ...lines, '', footer].join('\n');
}

export function buildFollowUpNudgeMessage(
  memberName: string,
  tasks: DailyTaskItem[],
  options?: WhatsAppTemplateOptions
): string {
  const brand = options?.businessName?.trim() || 'BizMeals ERP';
  const open = tasks.filter((t) => t.status !== 'completed');
  if (open.length === 0) {
    return `Hi ${memberName}, thank you for finishing your assigned tasks! Let me know when you are ready for your next deliverable.`;
  }
  const summary = open
    .map((t, idx) => `${idx + 1}. ${t.title} (${t.projectName} — Due ${t.dueDate})`)
    .join('\n');
  return [
    `Hi ${memberName}, quick progress check-in on your active work:`,
    '',
    summary,
    '',
    `Could you share a quick update or submit your finish details & deliverable link in ${brand}? Reply here if you need any guidance.`,
  ].join('\n');
}

export interface EmployeeWorkloadSummary {
  member: TeamMemberItem;
  activeTasks: DailyTaskItem[];
  submittedTasks: DailyTaskItem[];
  completedTasks: DailyTaskItem[];
  needsFollowUp: boolean;
  lastSentLabel: string;
  totalFollowUps: number;
  availability: 'available' | 'active' | 'heavy';
}

export function buildEmployeeWorkloadSummary(
  teamMembers: TeamMemberItem[],
  tasks: DailyTaskItem[]
): EmployeeWorkloadSummary[] {
  return teamMembers.map((member) => {
    const memberTasks = tasks.filter((t) => t.assigneeId === member.userId);
    const activeTasks = memberTasks.filter(
      (t) => t.status === 'assigned' || t.status === 'in_progress'
    );
    const submittedTasks = memberTasks.filter((t) => t.status === 'submitted');
    const completedTasks = memberTasks.filter((t) => t.status === 'completed');
    const openTasks = [...activeTasks, ...submittedTasks];
    const totalFollowUps = openTasks.reduce((sum, t) => sum + (t.followupCount || 0), 0);
    const lastSentTask = openTasks.find((t) => Boolean(t.whatsappSentAt));
    const needsFollowUp = openTasks.length > 0 && openTasks.some((t) => !t.whatsappSentAt);
    const availability: EmployeeWorkloadSummary['availability'] =
      activeTasks.length === 0 ? 'available' : activeTasks.length >= 3 ? 'heavy' : 'active';

    return {
      member,
      activeTasks,
      submittedTasks,
      completedTasks,
      needsFollowUp,
      lastSentLabel: lastSentTask?.whatsappSentAt || 'Not sent today',
      totalFollowUps,
      availability,
    };
  });
}

export function validateFinishSubmission(
  completionNotes: string,
  deliverableUrl: string
): Record<string, string> {
  const errors: Record<string, string> = {};
  const notes = completionNotes.trim();
  const url = deliverableUrl.trim();
  if (notes.length < 4 || notes.length > 1200) {
    errors.completionNotes = 'Enter a short summary of what was finished (at least 4 characters).';
  }
  if (url && (!/^https?:\/\//i.test(url) || url.length > 260)) {
    errors.deliverableUrl = 'Deliverable link must start with http:// or https:// (max 260 chars).';
  }
  return errors;
}

export interface ProjectClientReport {
  project: ProjectItem;
  totalTasks: number;
  completedTasks: DailyTaskItem[];
  inProgressTasks: DailyTaskItem[];
  completionPercent: number;
  sopCompleted: number;
  sopTotal: number;
  sopPercent: number;
  contributors: Array<{ name: string; completedCount: number; openCount: number }>;
  clientSummaryText: string;
}

export function buildProjectClientReport(
  project: ProjectItem,
  allTasks: DailyTaskItem[],
  includeTeamNames = false
): ProjectClientReport {
  const projectTasks = allTasks.filter((t) => t.projectId === project.id);
  const completedTasks = projectTasks.filter((t) => t.status === 'completed');
  const inProgressTasks = projectTasks.filter((t) => t.status !== 'completed');
  const totalTasks = projectTasks.length;
  const completionPercent =
    totalTasks === 0 ? 0 : Math.round((completedTasks.length / totalTasks) * 100);

  const sopTotal = project.sopSteps.length;
  const sopCompleted = project.sopSteps.filter((s) => s.completed).length;
  const sopPercent = sopTotal === 0 ? 0 : Math.round((sopCompleted / sopTotal) * 100);

  const contribMap = new Map<string, { name: string; completedCount: number; openCount: number }>();
  for (const t of projectTasks) {
    const person = t.completedBy || t.assigneeName || 'Team Member';
    const existing = contribMap.get(person) || { name: person, completedCount: 0, openCount: 0 };
    if (t.status === 'completed') existing.completedCount += 1;
    else existing.openCount += 1;
    contribMap.set(person, existing);
  }
  const contributors = Array.from(contribMap.values()).sort(
    (a, b) => b.completedCount - a.completedCount
  );

  const completedLines =
    completedTasks.length === 0
      ? ['- No deliverables finalized yet (work in progress).']
      : completedTasks.map((t, idx) => {
          const who = includeTeamNames ? ` [Handled by: ${t.completedBy || t.assigneeName}]` : '';
          const proof = t.completionNotes ? ` — ${t.completionNotes}` : '';
          const link = t.deliverableUrl ? ` (${t.deliverableUrl})` : '';
          return `${idx + 1}. ${t.title}${who}${proof}${link}`;
        });

  const clientSummaryText = [
    `Project Progress & Delivery Report: ${project.name}`,
    `Client: ${project.clientName} | Target Deadline: ${project.deadline}`,
    `Overall Deliverable Progress: ${completedTasks.length}/${totalTasks} (${completionPercent}%) | SOP Verification: ${sopCompleted}/${sopTotal} (${sopPercent}%)`,
    '',
    'Completed Deliverables:',
    ...completedLines,
    '',
    inProgressTasks.length > 0
      ? `Currently In Progress (${inProgressTasks.length}): ${inProgressTasks.map((t) => t.title).join('; ')}`
      : 'All scheduled project deliverables are completed and ready for final client sign-off.',
  ].join('\n');

  return {
    project,
    totalTasks,
    completedTasks,
    inProgressTasks,
    completionPercent,
    sopCompleted,
    sopTotal,
    sopPercent,
    contributors,
    clientSummaryText,
  };
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function canAccessModule(role: UserRole, module: AdminModule): boolean {
  if (role === 'admin') return true;
  if (role === 'ops_manager') {
    return ['overview', 'projects', 'daily_work', 'sheets', 'automations', 'ai', 'settings'].includes(module);
  }
  if (role === 'hr_manager') {
    return ['overview', 'hr', 'daily_work', 'sheets', 'ai'].includes(module);
  }
  if (role === 'marketing_manager') {
    return ['overview', 'clients', 'projects', 'sheets', 'automations', 'ai'].includes(module);
  }
  return false;
}

const FOCUSED_MODE_MODULES: AdminModule[] = ['overview', 'daily_work', 'clients', 'settings'];

export function isModuleVisibleInNav(
  role: UserRole,
  module: AdminModule,
  settings: WorkspaceSettings
): boolean {
  if (!canAccessModule(role, module)) return false;
  if (module === 'overview' || module === 'daily_work' || module === 'settings') return true;
  if (settings.workspaceMode === 'focused') {
    return FOCUSED_MODE_MODULES.includes(module);
  }
  return settings.visibleModules.includes(module);
}

export function isManagementRole(role: UserRole): boolean {
  return ['admin', 'hr_manager', 'ops_manager', 'marketing_manager'].includes(role);
}

export function formatRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    admin: 'Admin',
    hr_manager: 'HR Manager',
    ops_manager: 'Operations Manager',
    marketing_manager: 'Marketing Manager',
    employee: 'Employee',
    freelancer: 'Freelancer',
    field_staff: 'Field Staff',
  };
  return labels[role] || role;
}

export interface DashboardMetrics {
  activeProjects: number;
  totalProjects: number;
  pendingTasks: number;
  completedTasks: number;
  taskCompletionRate: number;
  sopCompletedSteps: number;
  sopTotalSteps: number;
  sopComplianceRate: number;
  activePipelineValue: number;
  retainerMonthlyRevenue: number;
  activeTeamCount: number;
  freelancerCount: number;
  totalMarketingLeads: number;
}

export function computeDashboardMetrics(state: WorkspaceState): DashboardMetrics {
  const activeProjects = state.projects.filter((p) => p.status !== 'completed').length;
  const completedTasks = state.tasks.filter((t) => t.status === 'completed').length;
  const pendingTasks = state.tasks.length - completedTasks;
  const taskCompletionRate =
    state.tasks.length === 0 ? 0 : Math.round((completedTasks / state.tasks.length) * 100);

  let sopTotalSteps = 0;
  let sopCompletedSteps = 0;
  for (const project of state.projects) {
    sopTotalSteps += project.sopSteps.length;
    sopCompletedSteps += project.sopSteps.filter((s) => s.completed).length;
  }
  const sopComplianceRate =
    sopTotalSteps === 0 ? 0 : Math.round((sopCompletedSteps / sopTotalSteps) * 100);

  const activePipelineValue = state.clients
    .filter((c) => c.stage !== 'outreach')
    .reduce((sum, c) => sum + (Number(c.monthlyValue) || 0), 0);

  const retainerMonthlyRevenue = state.clients
    .filter((c) => c.stage === 'active_client' || c.stage === 'retainer')
    .reduce((sum, c) => sum + (Number(c.monthlyValue) || 0), 0);

  const activeTeamCount = state.teamMembers.filter((m) => m.status === 'active').length;
  const freelancerCount = state.teamMembers.filter(
    (m) => m.engagementType === 'freelancer' || m.engagementType === 'part_time'
  ).length;

  const totalMarketingLeads = state.campaigns.reduce(
    (sum, c) => sum + (Number(c.leadsGenerated) || 0),
    0
  );

  return {
    activeProjects,
    totalProjects: state.projects.length,
    pendingTasks,
    completedTasks,
    taskCompletionRate,
    sopCompletedSteps,
    sopTotalSteps,
    sopComplianceRate,
    activePipelineValue,
    retainerMonthlyRevenue,
    activeTeamCount,
    freelancerCount,
    totalMarketingLeads,
  };
}

export interface CandidateOnboardingInput {
  fullName: string;
  email: string;
  whatsappPhone: string;
  skills: string;
  rateLabel: string;
  linkedinOrPortfolio: string;
}

export function validateCandidateOnboarding(
  input: CandidateOnboardingInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.fullName.trim();
  const email = input.email.trim();
  const phone = input.whatsappPhone.trim();

  if (name.length < 2 || name.length > 120) {
    errors.fullName = 'Full name must be between 2 and 120 characters.';
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    errors.email = 'Please enter a valid work or personal email address.';
  }
  if (!PHONE_PATTERN.test(phone)) {
    errors.whatsappPhone = 'Enter a valid WhatsApp phone number with country code (7–24 digits).';
  }
  if (input.skills.trim().length > 300) {
    errors.skills = 'Skills summary cannot exceed 300 characters.';
  }
  if (input.rateLabel.trim().length > 60) {
    errors.rateLabel = 'Rate label cannot exceed 60 characters.';
  }
  if (input.linkedinOrPortfolio.trim().length > 260) {
    errors.linkedinOrPortfolio = 'Portfolio or LinkedIn URL cannot exceed 260 characters.';
  }
  return errors;
}

export type SheetDatasetKey = 'projects' | 'tasks' | 'clients' | 'team';

export function serializeDatasetToMatrix(
  dataset: SheetDatasetKey,
  state: WorkspaceState
): string[][] {
  if (dataset === 'projects') {
    return [
      ['ID', 'Project Name', 'Client', 'Category', 'Status', 'Lead', 'Budget (USD)', 'Deadline', 'SOP Progress'],
      ...state.projects.map((p: ProjectItem) => {
        const done = p.sopSteps.filter((s) => s.completed).length;
        return [
          p.id,
          p.name,
          p.clientName,
          p.category,
          p.status,
          p.leadName,
          String(p.budget),
          p.deadline,
          `${done}/${p.sopSteps.length}`,
        ];
      }),
    ];
  }
  if (dataset === 'tasks') {
    return [
      ['ID', 'Task Title', 'Project', 'Assignee', 'WhatsApp', 'Priority', 'Status', 'Due Date', 'Notes'],
      ...state.tasks.map((t: DailyTaskItem) => [
        t.id,
        t.title,
        t.projectName,
        t.assigneeName,
        t.assigneePhone,
        t.priority,
        t.status,
        t.dueDate,
        t.workNotes,
      ]),
    ];
  }
  if (dataset === 'clients') {
    return [
      ['ID', 'Contact Name', 'Company', 'LinkedIn URL', 'WhatsApp', 'Email', 'Stage', 'Monthly Value (USD)', 'Next Follow-Up'],
      ...state.clients.map((c: LinkedInClientItem) => [
        c.id,
        c.name,
        c.company,
        c.linkedinUrl,
        c.whatsappPhone,
        c.email,
        c.stage,
        String(c.monthlyValue),
        c.nextFollowUp,
      ]),
    ];
  }
  return [
    ['ID', 'Full Name', 'Email', 'WhatsApp', 'Role', 'Department', 'Engagement', 'Skills', 'Rate', 'Status'],
    ...state.teamMembers.map((m: TeamMemberItem) => [
      m.id,
      m.fullName,
      m.email,
      m.whatsappPhone,
      m.role,
      m.department,
      m.engagementType,
      m.skills,
      m.rateLabel,
      m.status,
    ]),
  ];
}

export function parseClientsFromMatrix(rows: string[][], ownerId: string): LinkedInClientItem[] {
  if (rows.length < 2) return [];
  const validStages = new Set(['outreach', 'qualified', 'proposal', 'active_client', 'retainer']);
  const results: LinkedInClientItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;
    const name = (row[1] || '').trim().slice(0, 120);
    const company = (row[2] || '').trim().slice(0, 120);
    if (name.length < 2 || company.length < 1) continue;
    const rawStage = (row[6] || 'outreach').trim().toLowerCase();
    const stage = (validStages.has(rawStage) ? rawStage : 'outreach') as LinkedInClientItem['stage'];
    const monthlyValue = Math.max(0, Number(String(row[7] || '0').replace(/[^0-9.]/g, '')) || 0);
    results.push({
      id: ID_PATTERN.test((row[0] || '').trim()) ? row[0].trim() : generateSafeId('cli'),
      name,
      company,
      linkedinUrl: (row[3] || '').trim().slice(0, 260),
      whatsappPhone: (row[4] || '').trim().slice(0, 24),
      email: (row[5] || '').trim().slice(0, 160),
      stage,
      monthlyValue,
      nextFollowUp: (row[8] || new Date().toISOString().slice(0, 10)).trim().slice(0, 32),
      notes: 'Imported from Google Sheets',
      ownerId,
    });
  }
  return results;
}

export function matrixToCsv(matrix: string[][]): string {
  return matrix
    .map((row) =>
      row
        .map((cell) => {
          const safe = String(cell ?? '');
          return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(',')
    )
    .join('\n');
}

export function completedTasksToMatrix(tasks: DailyTaskItem[]): string[][] {
  return [
    ['Task ID', 'Deliverable', 'Project', 'Completed By', 'Finished On', 'Finish Details', 'Proof Link'],
    ...tasks
      .filter((t) => t.status === 'completed')
      .map((t) => [
        t.id,
        t.title,
        t.projectName,
        t.completedBy || t.assigneeName,
        t.completedAt || t.dueDate,
        t.completionNotes || '',
        t.deliverableUrl || '',
      ]),
  ];
}

export function formatCurrency(amount: number, currencyCode: CurrencyCode = 'USD'): string {
  const localeMap: Record<CurrencyCode, string> = {
    USD: 'en-US',
    INR: 'en-IN',
    EUR: 'de-DE',
    GBP: 'en-GB',
    AED: 'en-AE',
  };
  return new Intl.NumberFormat(localeMap[currencyCode] || 'en-US', {
    style: 'currency',
    currency: currencyCode || 'USD',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export interface GlobalSearchResult {
  id: string;
  type: 'project' | 'task' | 'client' | 'member';
  title: string;
  subtitle: string;
  targetModule: AdminModule;
  metaId?: string;
}

export function searchWorkspaceItems(
  state: WorkspaceState,
  rawQuery: string
): GlobalSearchResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results: GlobalSearchResult[] = [];

  for (const p of state.projects) {
    if (`${p.name} ${p.clientName} ${p.leadName}`.toLowerCase().includes(q)) {
      results.push({
        id: `p_${p.id}`,
        type: 'project',
        title: p.name,
        subtitle: `Project · ${p.clientName} · Due ${p.deadline}`,
        targetModule: 'projects',
        metaId: p.id,
      });
    }
  }
  for (const t of state.tasks) {
    if (`${t.title} ${t.projectName} ${t.assigneeName} ${t.guidance || ''}`.toLowerCase().includes(q)) {
      results.push({
        id: `t_${t.id}`,
        type: 'task',
        title: t.title,
        subtitle: `Work (${t.status}) · ${t.assigneeName} · ${t.projectName}`,
        targetModule: 'daily_work',
        metaId: t.assigneeId,
      });
    }
  }
  for (const c of state.clients) {
    if (`${c.name} ${c.company} ${c.stage} ${c.notes}`.toLowerCase().includes(q)) {
      results.push({
        id: `c_${c.id}`,
        type: 'client',
        title: `${c.name} (${c.company})`,
        subtitle: `Client CRM · ${c.stage} · Follow-up ${c.nextFollowUp}`,
        targetModule: 'clients',
        metaId: c.id,
      });
    }
  }
  for (const m of state.teamMembers) {
    if (`${m.fullName} ${m.department} ${m.skills} ${m.role}`.toLowerCase().includes(q)) {
      results.push({
        id: `m_${m.id}`,
        type: 'member',
        title: m.fullName,
        subtitle: `Team · ${formatRoleLabel(m.role)} · ${m.department}`,
        targetModule: 'hr',
        metaId: m.userId,
      });
    }
  }

  return results.slice(0, 12);
}

export function summarizeWorkspaceForAi(state: WorkspaceState) {
  const metrics = computeDashboardMetrics(state);
  return {
    metrics,
    projects: state.projects.slice(0, 10).map((p) => ({
      name: p.name,
      client: p.clientName,
      status: p.status,
      deadline: p.deadline,
      sopCompleted: p.sopSteps.filter((s) => s.completed).length,
      sopTotal: p.sopSteps.length,
    })),
    pendingTasks: state.tasks
      .filter((t) => t.status !== 'completed')
      .slice(0, 12)
      .map((t) => ({
        title: t.title,
        assignee: t.assigneeName,
        project: t.projectName,
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
      })),
    clients: state.clients.slice(0, 10).map((c) => ({
      name: c.name,
      company: c.company,
      stage: c.stage,
      monthlyValue: c.monthlyValue,
      nextFollowUp: c.nextFollowUp,
    })),
    campaigns: state.campaigns.slice(0, 6).map((c: MarketingCampaignItem) => ({
      name: c.name,
      channel: c.channel,
      status: c.status,
      budget: c.budget,
      leadsGenerated: c.leadsGenerated,
    })),
    teamCount: state.teamMembers.length,
  };
}
