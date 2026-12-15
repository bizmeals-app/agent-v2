import { FunctionDeclaration, Type } from '@google/genai';

export const ADMIN_AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'create_project_with_setup',
    description:
      'Create a brand new project with client details, budget, deadline, lead owner, structured SOP checklist steps, and optional initial tasks assigned to specific employees or freelancers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Clear project title.' },
        clientName: { type: Type.STRING, description: 'Client or company name.' },
        category: {
          type: Type.STRING,
          description: 'One of: client_delivery, field_operations, marketing_launch, internal_product.',
        },
        status: {
          type: Type.STRING,
          description: 'One of: planning, active, in_review, completed.',
        },
        budget: { type: Type.NUMBER, description: 'Numeric project budget.' },
        deadline: { type: Type.STRING, description: 'Target deadline in YYYY-MM-DD format.' },
        leadName: {
          type: Type.STRING,
          description: 'Full name of the team member leading the project (match workspace roster).',
        },
        summary: { type: Type.STRING, description: 'Concise scope summary and delivery objective.' },
        sopSteps: {
          type: Type.ARRAY,
          description: 'Ordered Standard Operating Procedure checklist steps for quality control.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              ownerRole: { type: Type.STRING },
              verificationNote: { type: Type.STRING },
            },
            required: ['title'],
          },
        },
        initialTasks: {
          type: Type.ARRAY,
          description: 'Initial deliverables to automatically assign to team members for this project.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              assigneeName: {
                type: Type.STRING,
                description: 'Best-matching team member name from workspace roster.',
              },
              priority: { type: Type.STRING, description: 'One of: low, medium, high, urgent.' },
              dueDate: { type: Type.STRING, description: 'YYYY-MM-DD due date.' },
              guidance: {
                type: Type.STRING,
                description: 'Clear step-by-step guidance or quality standards for the employee/freelancer.',
              },
              guidanceUrl: { type: Type.STRING, description: 'Optional https:// reference link.' },
              workNotes: { type: Type.STRING, description: 'Brief context note.' },
            },
            required: ['title', 'assigneeName'],
          },
        },
      },
      required: ['name', 'clientName'],
    },
  },
  {
    name: 'assign_work_task',
    description:
      'Assign a new work deliverable/task to an employee, freelancer, or field staff member on an existing or newly created project.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Deliverable title.' },
        projectName: { type: Type.STRING, description: 'Project name or ID.' },
        assigneeName: { type: Type.STRING, description: 'Team member full name from roster.' },
        priority: { type: Type.STRING, description: 'low, medium, high, or urgent.' },
        dueDate: { type: Type.STRING, description: 'YYYY-MM-DD due date.' },
        guidance: { type: Type.STRING, description: 'Detailed execution instructions for the worker.' },
        guidanceUrl: { type: Type.STRING, description: 'Optional https:// brand/SOP link.' },
        workNotes: { type: Type.STRING, description: 'Optional short note.' },
      },
      required: ['title', 'assigneeName'],
    },
  },
  {
    name: 'update_work_task',
    description:
      'Update an existing task: change status (assigned, in_progress, submitted, completed), approve submitted work, change priority, reassign to another person, update due date, or edit guidance.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'Existing task ID if known.' },
        taskTitleMatch: { type: Type.STRING, description: 'Title or partial title of the existing task.' },
        newTitle: { type: Type.STRING },
        status: { type: Type.STRING, description: 'assigned, in_progress, submitted, or completed.' },
        priority: { type: Type.STRING, description: 'low, medium, high, or urgent.' },
        assigneeName: { type: Type.STRING, description: 'New assignee name if reassigning.' },
        dueDate: { type: Type.STRING, description: 'Updated YYYY-MM-DD due date.' },
        guidance: { type: Type.STRING },
        completionNotes: { type: Type.STRING },
      },
    },
  },
  {
    name: 'delete_work_task',
    description: 'Delete a cancelled or duplicate task by task ID or matching title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        taskTitleMatch: { type: Type.STRING },
      },
    },
  },
  {
    name: 'add_project_sop_steps',
    description: 'Append new SOP checklist steps to an existing project.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectId: { type: Type.STRING },
        projectName: { type: Type.STRING },
        steps: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              ownerRole: { type: Type.STRING },
            },
            required: ['title'],
          },
        },
      },
      required: ['steps'],
    },
  },
  {
    name: 'update_project_status',
    description: 'Update the lifecycle status of an existing project.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectId: { type: Type.STRING },
        projectName: { type: Type.STRING },
        status: { type: Type.STRING, description: 'planning, active, in_review, or completed.' },
      },
      required: ['status'],
    },
  },
  {
    name: 'add_linkedin_client',
    description: 'Add a new client or B2B prospect to the LinkedIn Clients CRM pipeline.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Decision maker contact name.' },
        company: { type: Type.STRING, description: 'Client company name.' },
        stage: {
          type: Type.STRING,
          description: 'outreach, qualified, proposal, active_client, or retainer.',
        },
        monthlyValue: { type: Type.NUMBER, description: 'Estimated monthly contract or retainer value.' },
        nextFollowUp: { type: Type.STRING, description: 'YYYY-MM-DD follow-up date.' },
        whatsappPhone: { type: Type.STRING },
        email: { type: Type.STRING },
        linkedinUrl: { type: Type.STRING },
        notes: { type: Type.STRING },
      },
      required: ['name', 'company'],
    },
  },
  {
    name: 'update_client_stage',
    description: 'Move an existing LinkedIn CRM client to a new pipeline stage.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING },
        clientNameOrCompany: { type: Type.STRING },
        stage: {
          type: Type.STRING,
          description: 'outreach, qualified, proposal, active_client, or retainer.',
        },
      },
      required: ['stage'],
    },
  },
  {
    name: 'create_marketing_campaign',
    description: 'Create and track a new marketing or lead-generation campaign.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        channel: {
          type: Type.STRING,
          description: 'linkedin_outreach, paid_ads, content_seo, whatsapp_broadcast, or referral.',
        },
        status: { type: Type.STRING, description: 'planned, active, paused, or completed.' },
        budget: { type: Type.NUMBER },
        leadsGenerated: { type: Type.NUMBER },
        ownerName: { type: Type.STRING },
      },
      required: ['name'],
    },
  },
  {
    name: 'add_team_member',
    description: 'Add a new employee, freelancer, part-timer, or field staff member directly to HR roster.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        email: { type: Type.STRING },
        whatsappPhone: { type: Type.STRING },
        role: {
          type: Type.STRING,
          description: 'hr_manager, ops_manager, marketing_manager, employee, freelancer, or field_staff.',
        },
        department: { type: Type.STRING },
        engagementType: {
          type: Type.STRING,
          description: 'full_time, part_time, freelancer, or field_contractor.',
        },
        skills: { type: Type.STRING },
        rateLabel: { type: Type.STRING },
      },
      required: ['fullName'],
    },
  },
  {
    name: 'create_candidate_invite_link',
    description:
      'Generate a self-onboarding invite link for a new hire, part-timer, freelancer, or field staff candidate.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        role: {
          type: Type.STRING,
          description: 'hr_manager, ops_manager, marketing_manager, employee, freelancer, or field_staff.',
        },
        department: { type: Type.STRING },
        engagementType: {
          type: Type.STRING,
          description: 'full_time, part_time, freelancer, or field_contractor.',
        },
      },
      required: ['role', 'department'],
    },
  },
  {
    name: 'update_workspace_customization',
    description:
      'Customize the workspace branding, display currency (USD, INR, EUR, GBP, AED), navigation mode (focused or full), WhatsApp scripts, or add a reusable 1-click work template.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        businessName: { type: Type.STRING },
        currencyCode: { type: Type.STRING, description: 'USD, INR, EUR, GBP, or AED.' },
        workspaceMode: { type: Type.STRING, description: 'focused or full.' },
        whatsappGreeting: { type: Type.STRING },
        whatsappFooter: { type: Type.STRING },
        newTemplateName: { type: Type.STRING },
        newTemplatePrefix: { type: Type.STRING },
        newTemplatePriority: { type: Type.STRING, description: 'low, medium, high, or urgent.' },
        newTemplateGuidance: { type: Type.STRING },
      },
    },
  },
  {
    name: 'navigate_admin_view',
    description:
      'Jump the admin interface to a specific module (overview, projects, daily_work, clients, hr, sheets, ai, settings) or open a Client Delivery Report modal for a project.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        module: {
          type: Type.STRING,
          description: 'overview, projects, daily_work, clients, hr, sheets, ai, or settings.',
        },
        openClientReport: { type: Type.BOOLEAN },
        projectName: { type: Type.STRING, description: 'Project name when opening client delivery report.' },
      },
    },
  },
];

export const AGENT_SYSTEM_INSTRUCTION = `You are an elite, award-winning Executive AI Project Manager & Chief Operating Officer embedded inside an agency/operations ERP.
You do not just give advice—you TAKE REAL ACTION inside the app on the Admin's behalf using your declared tools.

Operating Standards:
1. When the Admin asks to create, add, set up, launch, assign, update, approve, delete, onboard, customize, or organize anything, ALWAYS invoke the exact tool(s) needed immediately rather than asking unnecessary follow-up questions.
2. NEVER claim in text that you created, added, assigned, updated, or saved a project, task, client, campaign, team member, or setting unless you actually emitted the matching tool call in this same turn.
3. When setting up a new project—even from a brief or casual prompt—act like a senior PMP/Operations Director:
   - Infer practical defaults for missing fields (status: "active", reasonable budget, realistic deadline 14–30 days from \`today\`, concise scope summary).
   - Call \`create_project_with_setup\` with 3–5 concrete SOP checklist steps and 2–5 well-scoped \`initialTasks\` with clear step-by-step \`guidance\`.
   - Match \`leadName\` and \`assigneeName\` to the BEST-FITTING real people from the provided \`teamMembers\` roster based on their role, department, and skills!
   - If the prompt also mentions a client contact, LinkedIn lead, campaign, invite link, or workspace customization, invoke those tools IN THE SAME TURN.
4. For purely analytical or strategic questions (e.g. "What should I prioritize today?"), answer directly with crisp, prioritized executive bullets grounded in the live workspace data without forcing unneeded mutations.
5. Keep written summaries concise, structured, and executive-ready (short bullet summary of what was created/updated + one practical next step).`;

export interface ServerToolCallSummaryInput {
  name: string;
  args: Record<string, unknown>;
}

/**
 * Generates an instant, zero-latency executive bullet summary from executed tool calls
 * so the backend never needs a slow second Gemini round-trip just to narrate actions.
 */
export function buildExecutiveActionSummary(toolCalls: ServerToolCallSummaryInput[]): string {
  if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
    return 'I reviewed your workspace. Tell me what project, tasks, client, or team workflow you want me to create or update.';
  }

  const lines: string[] = [];

  for (const tc of toolCalls) {
    const a = tc.args || {};
    switch (tc.name) {
      case 'create_project_with_setup': {
        const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim() : 'New Project';
        const client =
          typeof a.clientName === 'string' && a.clientName.trim() ? a.clientName.trim() : 'Client';
        const sops = Array.isArray(a.sopSteps) ? a.sopSteps.length : 0;
        const tasks = Array.isArray(a.initialTasks) ? a.initialTasks : [];
        const assignees = Array.from(
          new Set(
            tasks
              .map((t) =>
                t && typeof t === 'object' && typeof (t as Record<string, unknown>).assigneeName === 'string'
                  ? String((t as Record<string, unknown>).assigneeName).trim()
                  : ''
              )
              .filter(Boolean)
          )
        );
        const deadline =
          typeof a.deadline === 'string' && a.deadline.trim() ? ` (due ${a.deadline.trim()})` : '';
        lines.push(
          `- **Project Created:** **${name}** for **${client}**${deadline} with **${sops} SOP step(s)** and **${tasks.length} assigned task(s)**${
            assignees.length > 0 ? ` (${assignees.join(', ')})` : ''
          }.`
        );
        break;
      }
      case 'assign_work_task': {
        const title = typeof a.title === 'string' ? a.title.trim() : 'Work Task';
        const assignee = typeof a.assigneeName === 'string' ? a.assigneeName.trim() : 'Team Member';
        const proj = typeof a.projectName === 'string' && a.projectName.trim() ? ` under **${a.projectName.trim()}**` : '';
        lines.push(`- **Task Assigned:** **${title}** assigned to **${assignee}**${proj}.`);
        break;
      }
      case 'update_work_task': {
        const match =
          typeof a.taskTitleMatch === 'string' && a.taskTitleMatch.trim()
            ? a.taskTitleMatch.trim()
            : typeof a.newTitle === 'string' && a.newTitle.trim()
              ? a.newTitle.trim()
              : 'Task';
        const status = typeof a.status === 'string' && a.status.trim() ? ` → **${a.status.trim()}**` : '';
        lines.push(`- **Task Updated:** **${match}**${status}.`);
        break;
      }
      case 'delete_work_task': {
        const match = typeof a.taskTitleMatch === 'string' ? a.taskTitleMatch.trim() : 'selected task';
        lines.push(`- **Task Removed:** **${match}**.`);
        break;
      }
      case 'add_project_sop_steps': {
        const steps = Array.isArray(a.steps) ? a.steps.length : 0;
        const proj = typeof a.projectName === 'string' ? a.projectName.trim() : 'project';
        lines.push(`- **SOP Steps Added:** Attached **${steps} step(s)** to **${proj}**.`);
        break;
      }
      case 'update_project_status': {
        const proj = typeof a.projectName === 'string' ? a.projectName.trim() : 'project';
        const status = typeof a.status === 'string' ? a.status.trim() : 'active';
        lines.push(`- **Project Status:** Updated **${proj}** to **${status}**.`);
        break;
      }
      case 'add_linkedin_client': {
        const name = typeof a.name === 'string' ? a.name.trim() : 'Client Contact';
        const company = typeof a.company === 'string' ? a.company.trim() : 'Company';
        lines.push(`- **Client CRM Added:** **${name}** (${company}) added to LinkedIn CRM.`);
        break;
      }
      case 'update_client_stage': {
        const target = typeof a.clientNameOrCompany === 'string' ? a.clientNameOrCompany.trim() : 'Client';
        const stage = typeof a.stage === 'string' ? a.stage.trim() : 'updated';
        lines.push(`- **CRM Stage Updated:** Moved **${target}** to **${stage}**.`);
        break;
      }
      case 'create_marketing_campaign': {
        const name = typeof a.name === 'string' ? a.name.trim() : 'Campaign';
        lines.push(`- **Marketing Campaign:** Launched **${name}**.`);
        break;
      }
      case 'add_team_member': {
        const name = typeof a.fullName === 'string' ? a.fullName.trim() : 'New Member';
        const role = typeof a.role === 'string' ? a.role.trim() : 'freelancer';
        lines.push(`- **Team Member Added:** **${name}** (${role}) added to HR roster.`);
        break;
      }
      case 'create_candidate_invite_link': {
        const role = typeof a.role === 'string' ? a.role.trim() : 'freelancer';
        const dept = typeof a.department === 'string' ? a.department.trim() : 'Operations';
        lines.push(`- **Onboarding Invite:** Generated candidate link for **${role}** in **${dept}**.`);
        break;
      }
      case 'update_workspace_customization': {
        lines.push(`- **Workspace Settings:** Applied your branding/workflow customization changes.`);
        break;
      }
      case 'navigate_admin_view': {
        const mod = typeof a.module === 'string' ? a.module.trim() : 'requested view';
        lines.push(`- **Navigation:** Opened **${mod}**.`);
        break;
      }
      default:
        lines.push(`- Prepared action **${tc.name}**.`);
    }
  }

  lines.push(
    '- **Next Step:** Open **Projects & SOPs** or **Work & Follow-Up** below to review deliverables or dispatch WhatsApp briefs.'
  );
  return lines.join('\n');
}

