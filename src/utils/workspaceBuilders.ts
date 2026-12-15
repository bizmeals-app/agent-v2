import {
  CurrencyCode,
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  ProjectItem,
  WorkspaceState,
} from '../types';
import { formatCurrency } from './erpLogic';
import {
  formatShortTimelineDate,
  getTodayIsoDate,
  isMilestoneOverdue,
  isValidIsoDate,
  shiftIsoDate,
  sortMilestonesChronologically,
  summarizeMilestones,
} from './milestoneLogic';

export interface SlideDraft {
  title: string;
  subtitle?: string;
  bullets: string[];
}

export interface CalendarEventDraft {
  summary: string;
  description: string;
  startDate: string; // YYYY-MM-DD (all-day)
  endDate: string; // YYYY-MM-DD (exclusive all-day end)
}

export interface ErpMarketingReadiness {
  activeProjects: number;
  totalProjects: number;
  milestoneCompletionPct: number;
  overdueMilestones: number;
  sopCompliancePct: number;
  activeCampaigns: number;
  totalCampaignLeads: number;
  totalCampaignBudget: number;
  blendedCostPerLead: number;
  pipelineMonthlyValue: number;
  retainerMonthlyValue: number;
  openTasksCount: number;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function computeErpMarketingReadiness(
  workspace: WorkspaceState,
  referenceDateIso: string = getTodayIsoDate()
): ErpMarketingReadiness {
  const totalProjects = workspace.projects.length;
  const activeProjects = workspace.projects.filter(
    (p) => p.status === 'active' || p.status === 'in_review'
  ).length;

  let totalMilestones = 0;
  let completedMilestones = 0;
  let overdueMilestones = 0;
  let totalSops = 0;
  let completedSops = 0;

  for (const proj of workspace.projects) {
    const msSummary = summarizeMilestones(proj.milestones || [], referenceDateIso);
    totalMilestones += msSummary.total;
    completedMilestones += msSummary.completed;
    overdueMilestones += msSummary.overdue;

    totalSops += proj.sopSteps.length;
    completedSops += proj.sopSteps.filter((s) => s.completed).length;
  }

  const milestoneCompletionPct =
    totalMilestones === 0 ? 0 : Math.round((completedMilestones / totalMilestones) * 100);
  const sopCompliancePct = totalSops === 0 ? 0 : Math.round((completedSops / totalSops) * 100);

  const activeCampaigns = workspace.campaigns.filter((c) => c.status === 'active').length;
  const totalCampaignLeads = workspace.campaigns.reduce(
    (sum, c) => sum + (Number(c.leadsGenerated) || 0),
    0
  );
  const totalCampaignBudget = workspace.campaigns.reduce(
    (sum, c) => sum + (Number(c.budget) || 0),
    0
  );
  const blendedCostPerLead =
    totalCampaignLeads > 0 ? Math.round(totalCampaignBudget / totalCampaignLeads) : 0;

  const pipelineMonthlyValue = workspace.clients.reduce(
    (sum, c) => sum + (Number(c.monthlyValue) || 0),
    0
  );
  const retainerMonthlyValue = workspace.clients
    .filter((c) => c.stage === 'retainer' || c.stage === 'active_client')
    .reduce((sum, c) => sum + (Number(c.monthlyValue) || 0), 0);

  const openTasksCount = workspace.tasks.filter((t) => t.status !== 'completed').length;

  return {
    activeProjects,
    totalProjects,
    milestoneCompletionPct,
    overdueMilestones,
    sopCompliancePct,
    activeCampaigns,
    totalCampaignLeads,
    totalCampaignBudget,
    blendedCostPerLead,
    pipelineMonthlyValue,
    retainerMonthlyValue,
    openTasksCount,
  };
}

export function buildProjectCharterDocContent(
  project: ProjectItem,
  tasks: DailyTaskItem[],
  businessName: string,
  currencyCode: CurrencyCode
): { title: string; body: string } {
  const milestones = sortMilestonesChronologically(project.milestones || []);
  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const sopDone = project.sopSteps.filter((s) => s.completed).length;
  const title = `${project.name} — Project Charter & SOP Manual`;

  const lines: string[] = [
    `${project.name}`,
    `Prepared by ${businessName} · Project Charter, Milestone Roadmap & Field SOP Playbook`,
    `Client: ${project.clientName} | Project Lead: ${project.leadName} | Status: ${project.status.toUpperCase()}`,
    `Budget: ${formatCurrency(project.budget, currencyCode)} | Target Deadline: ${project.deadline}`,
    '',
    '1. EXECUTIVE SCOPE & OBJECTIVES',
    project.description || 'Managed end-to-end inside OpsPulse ERP.',
    '',
    `2. MILESTONE TIMELINE (${milestones.filter((m) => m.status === 'completed').length}/${milestones.length} Completed)`,
  ];

  if (milestones.length === 0) {
    lines.push('- No milestones scheduled yet.');
  } else {
    for (const ms of milestones) {
      lines.push(
        `- [${ms.status.replace('_', ' ').toUpperCase()}] ${ms.title} — Target: ${formatShortTimelineDate(ms.dueDate)}${
          ms.ownerName ? ` (Owner: ${ms.ownerName})` : ''
        }${ms.notes ? ` · ${ms.notes}` : ''}`
      );
    }
  }

  lines.push('');
  lines.push(`3. STANDARD OPERATING PROCEDURE (SOP) CHECKLIST (${sopDone}/${project.sopSteps.length} Verified)`);
  if (project.sopSteps.length === 0) {
    lines.push('- No SOP steps attached.');
  } else {
    project.sopSteps.forEach((step, idx) => {
      lines.push(
        `${idx + 1}. [${step.completed ? 'DONE' : 'OPEN'}] ${step.title} (Role: ${step.ownerRole})${
          step.verificationNote ? ` — Verification: ${step.verificationNote}` : ''
        }`
      );
    });
  }

  lines.push('');
  lines.push(`4. ACTIVE DELIVERABLES & ASSIGNMENTS (${projectTasks.length})`);
  if (projectTasks.length === 0) {
    lines.push('- No daily tasks currently linked.');
  } else {
    for (const task of projectTasks) {
      lines.push(
        `- ${task.title} | Assignee: ${task.assigneeName} | Due: ${task.dueDate} | Status: ${task.status.replace('_', ' ')}`
      );
    }
  }

  return { title, body: lines.join('\n') };
}

export function buildMarketingCampaignBriefDocContent(
  campaign: MarketingCampaignItem,
  clients: LinkedInClientItem[],
  businessName: string,
  currencyCode: CurrencyCode
): { title: string; body: string } {
  const cpl =
    campaign.leadsGenerated > 0 ? Math.round(campaign.budget / campaign.leadsGenerated) : 0;
  const title = `${campaign.name} — Marketing Campaign Brief & GTM Playbook`;
  const topProspects = clients.slice(0, 6);

  const lines: string[] = [
    `${campaign.name}`,
    `${businessName} · Marketing Management & Demand Generation Brief`,
    `Channel: ${campaign.channel.replace('_', ' ')} | Owner: ${campaign.ownerName} | Status: ${campaign.status.toUpperCase()}`,
    `Allocated Budget: ${formatCurrency(campaign.budget, currencyCode)} | Leads Generated: ${campaign.leadsGenerated} | Blended CPL: ${
      cpl > 0 ? formatCurrency(cpl, currencyCode) : 'Pending first leads'
    }`,
    '',
    '1. CAMPAIGN OBJECTIVE & ATTRIBUTION TARGET',
    `Drive qualified B2B pipeline and recurring retainer conversions via ${campaign.channel.replace('_', ' ')} with weekly CRM & Google Sheets attribution.`,
    '',
    '2. TARGET ACCOUNT PIPELINE SNAPSHOT',
  ];

  if (topProspects.length === 0) {
    lines.push('- No CRM accounts attached yet.');
  } else {
    for (const cli of topProspects) {
      lines.push(
        `- ${cli.company} (${cli.name}) — Stage: ${cli.stage.replace('_', ' ')} | Est. Value: ${formatCurrency(
          cli.monthlyValue,
          currencyCode
        )}/mo | Next Follow-Up: ${cli.nextFollowUp}`
      );
    }
  }

  lines.push('');
  lines.push('3. EXECUTION CADENCE & CREATIVE CHECKLIST');
  lines.push('1. Finalize creative assets & brand messaging in Google Drive Campaign Assets folder.');
  lines.push('2. Publish executive presentation deck in Google Slides for stakeholder sign-off.');
  lines.push('3. Sync weekly lead attribution & CPL metrics to Master Google Sheet.');
  lines.push('4. Schedule weekly pipeline review on Google Calendar and dispatch Gmail client recaps.');

  return { title, body: lines.join('\n') };
}

export function buildExecutiveDeckSlides(
  archetype: 'project_review' | 'marketing_pitch' | 'executive_board',
  context: {
    workspace: WorkspaceState;
    project?: ProjectItem | null;
    campaign?: MarketingCampaignItem | null;
    businessName: string;
    currencyCode: CurrencyCode;
  }
): { title: string; slides: SlideDraft[] } {
  const { workspace, project, campaign, businessName, currencyCode } = context;
  const readiness = computeErpMarketingReadiness(workspace);

  if (archetype === 'project_review' && project) {
    const milestones = sortMilestonesChronologically(project.milestones || []);
    const projectTasks = workspace.tasks.filter((t) => t.projectId === project.id);
    const sopDone = project.sopSteps.filter((s) => s.completed).length;
    const msSummary = summarizeMilestones(milestones);

    return {
      title: `${project.name} — Executive Delivery Review`,
      slides: [
        {
          title: project.name,
          subtitle: `${businessName} · Client Executive Review for ${project.clientName} · Lead: ${project.leadName}`,
          bullets: [
            `Status: ${project.status.replace('_', ' ').toUpperCase()} | Target Deadline: ${project.deadline}`,
            `Budget Allocation: ${formatCurrency(project.budget, currencyCode)}`,
            `Milestone Progress: ${msSummary.completed}/${msSummary.total} (${msSummary.completionPct}%) | SOP Compliance: ${sopDone}/${project.sopSteps.length}`,
          ],
        },
        {
          title: 'Milestone Roadmap & Schedule Health',
          bullets:
            milestones.length > 0
              ? milestones.slice(0, 6).map(
                  (m) =>
                    `${formatShortTimelineDate(m.dueDate)} — ${m.title} (${m.status.replace('_', ' ')}${
                      isMilestoneOverdue(m) ? ', Overdue' : ''
                    })`
                )
              : ['No milestones configured yet — add timeline checkpoints in Projects & SOPs.'],
        },
        {
          title: 'SOP Verification & Quality Governance',
          bullets:
            project.sopSteps.length > 0
              ? project.sopSteps
                  .slice(0, 6)
                  .map(
                    (s, i) =>
                      `Step ${i + 1}: ${s.title} — ${s.completed ? 'Verified' : 'Pending'} (${s.ownerRole})`
                  )
              : ['SOP workflow ready to be populated for field and delivery execution.'],
        },
        {
          title: 'Active Deliverables & Next Actions',
          bullets:
            projectTasks.length > 0
              ? projectTasks
                  .slice(0, 6)
                  .map(
                    (t) =>
                      `${t.title} — ${t.assigneeName} (Due ${t.dueDate}, ${t.status.replace('_', ' ')})`
                  )
              : ['All linked deliverables are cleared. Ready for client handover and Phase 2 expansion.'],
        },
      ],
    };
  }

  if (archetype === 'marketing_pitch' && campaign) {
    const cpl =
      campaign.leadsGenerated > 0 ? Math.round(campaign.budget / campaign.leadsGenerated) : 0;
    return {
      title: `${campaign.name} — Marketing Strategy & Pipeline Deck`,
      slides: [
        {
          title: campaign.name,
          subtitle: `${businessName} · Growth & Marketing Campaign Presentation · Owner: ${campaign.ownerName}`,
          bullets: [
            `Primary Channel: ${campaign.channel.replace('_', ' ')} | Status: ${campaign.status.toUpperCase()}`,
            `Budget: ${formatCurrency(campaign.budget, currencyCode)} | Leads Captured: ${campaign.leadsGenerated}`,
            `Blended Cost per Lead: ${cpl > 0 ? formatCurrency(cpl, currencyCode) : 'Pending attribution'}`,
          ],
        },
        {
          title: 'Commercial Pipeline & Retainer Impact',
          bullets: [
            `Total CRM Pipeline Value: ${formatCurrency(readiness.pipelineMonthlyValue, currencyCode)}/mo`,
            `Active Retainer Run-Rate: ${formatCurrency(readiness.retainerMonthlyValue, currencyCode)}/mo`,
            `Total Portfolio Leads Generated: ${readiness.totalCampaignLeads} across ${workspace.campaigns.length} campaigns`,
          ],
        },
        {
          title: 'Priority Target Accounts',
          bullets:
            workspace.clients.length > 0
              ? workspace.clients
                  .slice(0, 5)
                  .map(
                    (c) =>
                      `${c.company} (${c.name}) — ${c.stage.replace('_', ' ')} · ${formatCurrency(
                        c.monthlyValue,
                        currencyCode
                      )}/mo`
                  )
              : ['Add prospect accounts in Clients & Marketing to populate account slides.'],
        },
        {
          title: 'Next 30-Day Growth Sprint & Owners',
          bullets: [
            'Refresh high-converting LinkedIn & paid creative kits inside Google Drive.',
            'Automate daily lead attribution into Master Google Sheets dashboard.',
            'Run weekly Gmail executive follow-ups for proposal & qualified accounts.',
            'Review milestone conversion velocity during Monday Google Calendar sync.',
          ],
        },
      ],
    };
  }

  return {
    title: `${businessName} — Executive Operations & Growth Board Deck`,
    slides: [
      {
        title: `${businessName} Executive Operating Review`,
        subtitle: `Integrated Project Delivery, Marketing Pipeline & Team Operations Snapshot`,
        bullets: [
          `Active Projects: ${readiness.activeProjects} of ${readiness.totalProjects} | Milestone Completion: ${readiness.milestoneCompletionPct}%`,
          `SOP Compliance Rate: ${readiness.sopCompliancePct}% | Open Work Items: ${readiness.openTasksCount}`,
          `Active Retainer MRR: ${formatCurrency(readiness.retainerMonthlyValue, currencyCode)}/mo | Total Pipeline: ${formatCurrency(readiness.pipelineMonthlyValue, currencyCode)}/mo`,
        ],
      },
      {
        title: 'Active Project Portfolio & Delivery Status',
        bullets:
          workspace.projects.length > 0
            ? workspace.projects.slice(0, 6).map((p) => {
                const ms = summarizeMilestones(p.milestones || []);
                return `${p.name} (${p.clientName}) — ${p.status.replace('_', ' ')} · Budget ${formatCurrency(
                  p.budget,
                  currencyCode
                )} · Milestones ${ms.completed}/${ms.total}`;
              })
            : ['No projects recorded yet.'],
      },
      {
        title: 'Marketing Growth & Attribution Summary',
        bullets: [
          `Active Campaigns: ${readiness.activeCampaigns} | Total Leads Generated: ${readiness.totalCampaignLeads}`,
          `Total Marketing Spend: ${formatCurrency(readiness.totalCampaignBudget, currencyCode)} | Blended CPL: ${
            readiness.blendedCostPerLead > 0
              ? formatCurrency(readiness.blendedCostPerLead, currencyCode)
              : 'N/A'
          }`,
          ...workspace.campaigns
            .slice(0, 4)
            .map(
              (c) =>
                `${c.name} (${c.channel.replace('_', ' ')}) — ${c.leadsGenerated} leads · ${formatCurrency(
                  c.budget,
                  currencyCode
                )}`
            ),
        ],
      },
      {
        title: 'Immediate Leadership Priorities',
        bullets: [
          readiness.overdueMilestones > 0
            ? `Resolve ${readiness.overdueMilestones} overdue project milestone(s) before weekly client review.`
            : 'All tracked project milestones are currently on schedule.',
          `Advance ${readiness.openTasksCount} open daily deliverable(s) across ${workspace.teamMembers.length} team members.`,
          'Sync live ERP sheets, Drive asset folders, and client recap emails via Google Workspace.',
        ],
      },
    ],
  };
}

export function buildCalendarEventPayloadsFromProject(
  project: ProjectItem,
  businessName: string
): CalendarEventDraft[] {
  const openMilestones = sortMilestonesChronologically(project.milestones || []).filter(
    (m) => m.status !== 'completed' && isValidIsoDate(m.dueDate)
  );

  if (openMilestones.length > 0) {
    return openMilestones.map((ms) => ({
      summary: `[${project.clientName}] Milestone: ${ms.title}`,
      description: [
        `Project: ${project.name}`,
        `Workspace: ${businessName}`,
        `Owner: ${ms.ownerName || project.leadName}`,
        `Status: ${ms.status.replace('_', ' ')}`,
        ms.notes ? `Notes: ${ms.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      startDate: ms.dueDate,
      endDate: shiftIsoDate(ms.dueDate, 1),
    }));
  }

  const fallbackDate = isValidIsoDate(project.deadline) ? project.deadline : getTodayIsoDate();
  return [
    {
      summary: `[${project.clientName}] Project Deadline: ${project.name}`,
      description: `Lead: ${project.leadName}\nWorkspace: ${businessName}\n${project.description}`,
      startDate: fallbackDate,
      endDate: shiftIsoDate(fallbackDate, 1),
    },
  ];
}

export function validateEmailDraftInput(input: {
  to: string;
  subject: string;
  body: string;
}): { ok: boolean; error?: string } {
  const to = input.to.trim();
  const subject = input.subject.trim();
  const body = input.body.trim();

  if (!EMAIL_PATTERN.test(to)) {
    return { ok: false, error: 'Enter a valid recipient email address.' };
  }
  if (subject.length < 2) {
    return { ok: false, error: 'Email subject must be at least 2 characters.' };
  }
  if (body.length < 5) {
    return { ok: false, error: 'Email message body must be at least 5 characters.' };
  }
  return { ok: true };
}

export function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function buildRfc2822EmailRaw(input: {
  to: string;
  subject: string;
  body: string;
}): string {
  const cleanTo = input.to.replace(/[\r\n]+/g, '').trim();
  const cleanSubject = input.subject.replace(/[\r\n]+/g, ' ').trim();
  const cleanBody = input.body.replace(/\r?\n/g, '\r\n');
  const mime = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    cleanBody,
  ].join('\r\n');
  return encodeBase64UrlUtf8(mime);
}

export type DriveFileCategory = 'folder' | 'doc' | 'slides' | 'sheet' | 'pdf' | 'file';

export function classifyDriveFile(mimeType: string): {
  category: DriveFileCategory;
  label: string;
} {
  switch (mimeType) {
    case 'application/vnd.google-apps.folder':
      return { category: 'folder', label: 'Drive Folder' };
    case 'application/vnd.google-apps.document':
      return { category: 'doc', label: 'Google Doc' };
    case 'application/vnd.google-apps.presentation':
      return { category: 'slides', label: 'Google Slides' };
    case 'application/vnd.google-apps.spreadsheet':
      return { category: 'sheet', label: 'Google Sheet' };
    case 'application/pdf':
      return { category: 'pdf', label: 'PDF' };
    default:
      return { category: 'file', label: 'File' };
  }
}

export function extractGoogleDocId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}
