export type UserRole =
  | 'admin'
  | 'hr_manager'
  | 'ops_manager'
  | 'marketing_manager'
  | 'employee'
  | 'freelancer'
  | 'field_staff';

export type EngagementType =
  | 'full_time'
  | 'part_time'
  | 'freelancer'
  | 'field_contractor';

export type PortalMode = 'admin' | 'employee';

export type AdminModule =
  | 'overview'
  | 'projects'
  | 'daily_work'
  | 'clients'
  | 'hr'
  | 'sheets'
  | 'automations'
  | 'ai'
  | 'settings';

export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP' | 'AED';
export type WorkspaceMode = 'focused' | 'full';

export interface WorkTemplateItem {
  id: string;
  name: string;
  titlePrefix: string;
  defaultPriority: DailyTaskItem['priority'];
  guidance: string;
  guidanceUrl?: string;
}

export interface WorkspaceSettings {
  businessName: string;
  currencyCode: CurrencyCode;
  adminWhatsappPhone: string;
  workspaceMode: WorkspaceMode;
  visibleModules: AdminModule[];
  whatsappGreeting: string;
  whatsappFooter: string;
  workTemplates: WorkTemplateItem[];
}

export interface SopStep {
  id: string;
  title: string;
  ownerRole: string;
  completed: boolean;
  verificationNote?: string;
}

export type MilestoneStatus = 'upcoming' | 'in_progress' | 'completed' | 'at_risk';

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  status: MilestoneStatus;
  ownerName?: string;
  notes?: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  clientName: string;
  category: 'client_delivery' | 'field_operations' | 'marketing_launch' | 'internal_product';
  status: 'planning' | 'active' | 'in_review' | 'completed';
  leadName: string;
  budget: number;
  deadline: string;
  description: string;
  ownerId: string;
  assignedUserIds: string[];
  sopSteps: SopStep[];
  milestones?: ProjectMilestone[];
}

export interface DailyTaskItem {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  assigneeId: string;
  assigneeName: string;
  assigneePhone: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'assigned' | 'in_progress' | 'submitted' | 'completed';
  dueDate: string;
  workNotes: string;
  guidance?: string;
  guidanceUrl?: string;
  completionNotes?: string;
  deliverableUrl?: string;
  completedBy?: string;
  completedAt?: string;
  followupCount?: number;
  whatsappSentAt?: string;
  ownerId: string;
}

export interface LinkedInClientItem {
  id: string;
  name: string;
  company: string;
  linkedinUrl: string;
  whatsappPhone: string;
  email: string;
  stage: 'outreach' | 'qualified' | 'proposal' | 'active_client' | 'retainer';
  monthlyValue: number;
  nextFollowUp: string;
  notes: string;
  ownerId: string;
}

export interface MarketingCampaignItem {
  id: string;
  name: string;
  channel: 'linkedin_outreach' | 'paid_ads' | 'content_seo' | 'whatsapp_broadcast' | 'referral';
  status: 'planned' | 'active' | 'paused' | 'completed';
  budget: number;
  leadsGenerated: number;
  ownerName: string;
  ownerId: string;
}

export interface TeamMemberItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  whatsappPhone: string;
  role: UserRole;
  department: string;
  engagementType: EngagementType;
  skills: string;
  rateLabel: string;
  linkedinOrPortfolio: string;
  status: 'active' | 'onboarding' | 'paused';
  inviteId?: string;
}

export interface OnboardingInviteItem {
  id: string;
  token: string;
  role: Exclude<UserRole, 'admin'>;
  department: string;
  engagementType: EngagementType;
  status: 'open' | 'redeemed' | 'revoked';
  createdBy: string;
  candidateName?: string;
  candidateEmail?: string;
  redeemedByUid?: string;
}

export interface ClientPortalDeliverable {
  id: string;
  title: string;
  completedAt: string;
  completionNotes?: string;
  deliverableUrl?: string;
  completedBy?: string;
}

export interface ClientPortalRecord {
  token: string;
  projectId: string;
  businessName: string;
  projectName: string;
  clientName: string;
  projectStatus: ProjectItem['status'];
  leadName: string;
  deadline: string;
  description: string;
  milestones: ProjectMilestone[];
  sopCompleted: number;
  sopTotal: number;
  completedDeliverables: ClientPortalDeliverable[];
  showTeamNames: boolean;
  active: boolean;
  label: string;
  ownerId: string;
  createdAtIso: string;
  updatedAtIso: string;
  expiresAtIso?: string;
}

export interface WorkspaceState {
  projects: ProjectItem[];
  tasks: DailyTaskItem[];
  clients: LinkedInClientItem[];
  campaigns: MarketingCampaignItem[];
  teamMembers: TeamMemberItem[];
  invites: OnboardingInviteItem[];
}

export type AutomationTriggerType =
  | 'project.created'
  | 'task.assigned'
  | 'task.submitted'
  | 'task.completed'
  | 'client.added'
  | 'candidate.onboarded';

export type AutomationActionType =
  | 'n8n_webhook'
  | 'whatsapp_followup'
  | 'google_sheets_row'
  | 'crm_followup'
  | 'slack_or_email_notify';

export interface AutomationStep {
  id: string;
  type: AutomationActionType;
  label: string;
  configSummary: string;
}

export interface AutomationFlow {
  id: string;
  name: string;
  description: string;
  trigger: AutomationTriggerType;
  conditionLabel?: string;
  n8nWebhookUrl: string;
  active: boolean;
  steps: AutomationStep[];
  runCount: number;
  lastRunAt?: string;
  createdAt: string;
}

export interface AutomationRunLog {
  id: string;
  flowId: string;
  flowName: string;
  trigger: AutomationTriggerType;
  timestamp: string;
  mode: 'live_n8n' | 'local_dry_run';
  status: 'success' | 'error';
  httpStatus?: number;
  message: string;
  payloadPreview: string;
}

export interface InboundN8nEvent {
  id: string;
  receivedAt: string;
  source: string;
  eventType: 'create_task' | 'add_client' | 'create_project';
  title: string;
  clientName?: string;
  assigneeName?: string;
  priority?: DailyTaskItem['priority'];
  notes?: string;
  applied?: boolean;
}

