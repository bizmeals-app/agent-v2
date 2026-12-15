import { DailyTaskItem, TeamMemberItem } from '../types';
import {
  buildFollowUpNudgeMessage,
  buildWhatsAppDailyBrief,
  buildWhatsAppUrl,
  EmployeeWorkloadSummary,
  sanitizePhoneForWhatsApp,
  WhatsAppTemplateOptions,
} from './erpLogic';

export type BroadcastMessageMode = 'daily_brief' | 'followup_nudge' | 'custom_announcement';

export type BroadcastAudiencePreset =
  | 'open_work'
  | 'needs_followup'
  | 'freelancers'
  | 'field_staff'
  | 'all_active';

export interface BroadcastRecipientItem {
  memberId: string;
  userId: string;
  fullName: string;
  role: TeamMemberItem['role'];
  department: string;
  engagementType: TeamMemberItem['engagementType'];
  whatsappPhone: string;
  hasValidPhone: boolean;
  openTaskCount: number;
  message: string;
  whatsappUrl: string;
}

export interface BroadcastBatchRecord {
  id: string;
  createdAt: string;
  mode: BroadcastMessageMode;
  label: string;
  totalRecipients: number;
  sentUserIds: string[];
  n8nDispatched?: boolean;
  recipients: Array<{
    userId: string;
    fullName: string;
    whatsappPhone: string;
    openTaskCount: number;
    message: string;
    whatsappUrl: string;
  }>;
}

export function selectAudienceMemberIds(
  summaries: EmployeeWorkloadSummary[],
  preset: BroadcastAudiencePreset
): string[] {
  return summaries
    .filter((item) => {
      if (item.member.status === 'paused') return false;
      const openCount = item.activeTasks.length + item.submittedTasks.length;
      switch (preset) {
        case 'open_work':
          return openCount > 0;
        case 'needs_followup':
          return item.needsFollowUp;
        case 'freelancers':
          return (
            item.member.engagementType === 'freelancer' ||
            item.member.engagementType === 'part_time' ||
            item.member.role === 'freelancer'
          );
        case 'field_staff':
          return (
            item.member.engagementType === 'field_contractor' ||
            item.member.role === 'field_staff'
          );
        case 'all_active':
          return item.member.role !== 'admin';
      }
    })
    .map((item) => item.member.userId);
}

export function renderCustomBroadcastMessage(
  template: string,
  member: TeamMemberItem,
  memberTasks: DailyTaskItem[],
  dateLabel: string,
  includeTaskList: boolean,
  options?: WhatsAppTemplateOptions
): string {
  const brand = options?.businessName?.trim() || 'OpsPulse ERP';
  const openTasks = memberTasks.filter((t) => t.status !== 'completed');

  const body = template
    .trim()
    .replace(/\{name\}/gi, member.fullName)
    .replace(/\{date\}/gi, dateLabel)
    .replace(/\{open_count\}/gi, String(openTasks.length))
    .replace(/\{business\}/gi, brand);

  if (!includeTaskList) {
    return body;
  }

  if (openTasks.length === 0) {
    return `${body}\n\nActive Deliverables: None assigned right now — reply if you have bandwidth for new tasks.`;
  }

  const taskLines = openTasks.map(
    (t, idx) =>
      `${idx + 1}. [${t.priority.toUpperCase()}] ${t.title} — ${t.projectName} (Due: ${t.dueDate})`
  );

  return [body, '', 'Your Active Deliverables:', ...taskLines].join('\n');
}

export function validateBroadcastConfig(
  selectedUserIds: string[],
  mode: BroadcastMessageMode,
  customMessage: string
): string | null {
  if (!selectedUserIds || selectedUserIds.length === 0) {
    return 'Select at least one team member to include in the WhatsApp broadcast.';
  }
  if (mode === 'custom_announcement' && customMessage.trim().length < 5) {
    return 'Enter a broadcast message of at least 5 characters before launching.';
  }
  return null;
}

export function buildBulkWhatsAppBatch(
  teamMembers: TeamMemberItem[],
  selectedUserIds: string[],
  tasks: DailyTaskItem[],
  config: {
    mode: BroadcastMessageMode;
    customMessage: string;
    includeTaskList: boolean;
    dateLabel: string;
    waOptions?: WhatsAppTemplateOptions;
  }
): BroadcastRecipientItem[] {
  const selectedSet = new Set(selectedUserIds);
  const chosenMembers = teamMembers.filter((m) => selectedSet.has(m.userId));

  return chosenMembers.map((member) => {
    const memberTasks = tasks.filter((t) => t.assigneeId === member.userId);
    const openTaskCount = memberTasks.filter((t) => t.status !== 'completed').length;

    let message = '';
    if (config.mode === 'daily_brief') {
      message = buildWhatsAppDailyBrief(
        member.fullName,
        memberTasks,
        config.dateLabel,
        config.waOptions
      );
    } else if (config.mode === 'followup_nudge') {
      message = buildFollowUpNudgeMessage(member.fullName, memberTasks, config.waOptions);
    } else {
      message = renderCustomBroadcastMessage(
        config.customMessage,
        member,
        memberTasks,
        config.dateLabel,
        config.includeTaskList,
        config.waOptions
      );
    }

    const digits = sanitizePhoneForWhatsApp(member.whatsappPhone || '');
    return {
      memberId: member.id,
      userId: member.userId,
      fullName: member.fullName,
      role: member.role,
      department: member.department,
      engagementType: member.engagementType,
      whatsappPhone: member.whatsappPhone,
      hasValidPhone: digits.length >= 7,
      openTaskCount,
      message,
      whatsappUrl: buildWhatsAppUrl(member.whatsappPhone, message),
    };
  });
}

export function formatBroadcastDigestText(
  items: BroadcastRecipientItem[],
  dateLabel: string
): string {
  if (items.length === 0) return '';
  return items
    .map(
      (item, idx) =>
        `--- [${idx + 1}/${items.length}] ${item.fullName} (${item.whatsappPhone || 'No phone'}) · ${dateLabel} ---\n${item.message}`
    )
    .join('\n\n');
}
