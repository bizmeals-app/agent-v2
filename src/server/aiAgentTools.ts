import { type FunctionDeclaration, Type } from '@google/genai';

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
  {
    name: 'create_automation_flow',
    description:
      'Create and activate an automated Make.com or n8n workflow inside the Automations studio directly from a user prompt (e.g., auto-publish social media schedules, trigger WhatsApp alerts, log CRM leads to Google Sheets, or relay LinkedIn opportunities).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Clear automation workflow name.' },
        description: { type: Type.STRING, description: 'What the automation does end-to-end.' },
        trigger: {
          type: Type.STRING,
          description:
            'One of: project.created, task.assigned, task.submitted, task.completed, client.added, candidate.onboarded.',
        },
        conditionLabel: { type: Type.STRING, description: 'Optional filter condition description.' },
        webhookUrl: {
          type: Type.STRING,
          description: 'Optional HTTPS Make.com or n8n webhook URL if provided by the user.',
        },
        actionSteps: {
          type: Type.ARRAY,
          description: 'Ordered automation steps to execute.',
          items: {
            type: Type.OBJECT,
            properties: {
              type: {
                type: Type.STRING,
                description:
                  'One of: n8n_webhook, whatsapp_followup, google_sheets_row, crm_followup, slack_or_email_notify.',
              },
              label: { type: Type.STRING },
              configSummary: { type: Type.STRING },
            },
            required: ['type', 'label'],
          },
        },
      },
      required: ['name', 'trigger'],
    },
  },
  {
    name: 'launch_30day_social_plan',
    description:
      'Turn a social media, influencer, or omnichannel marketing prompt into a complete 30-day execution project with weekly milestones, creative/reels/posting SOPs, scheduled tasks assigned across team members, a marketing campaign tracker, and an optional Make.com/n8n auto-posting automation flow.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        brandOrClient: { type: Type.STRING, description: 'Brand, business, or client name.' },
        businessSegment: {
          type: Type.STRING,
          description: 'e.g. D2C E-commerce, Startup, MSME, SMB, B2B SaaS, Local Retail, or Enterprise.',
        },
        campaignGoal: {
          type: Type.STRING,
          description: 'Primary goal (e.g., 3x ROAS sales, 50 B2B LinkedIn meetings, brand awareness & influencer reach).',
        },
        channels: {
          type: Type.ARRAY,
          description: 'Channels such as Instagram Reels, LinkedIn, Meta Ads, Google Ads, Influencers/UGC, WhatsApp, ChatGPT/AEO.',
          items: { type: Type.STRING },
        },
        budget: { type: Type.NUMBER, description: 'Estimated monthly campaign budget.' },
        startDate: { type: Type.STRING, description: 'Start date in YYYY-MM-DD format.' },
        includeAutomationFlow: {
          type: Type.BOOLEAN,
          description: 'Set true to also create a ready-to-connect Make.com/n8n social scheduling & analytics automation flow.',
        },
        customContentPillars: {
          type: Type.ARRAY,
          description: 'Optional 3 to 5 specific content pillars, hooks, or campaign offers.',
          items: { type: Type.STRING },
        },
      },
      required: ['brandOrClient', 'campaignGoal'],
    },
  },
  {
    name: 'triage_linkedin_inbox_lead',
    description:
      'Analyze a LinkedIn inbox reply, connection outreach response, or partnership inquiry: add/update the contact in LinkedIn CRM, schedule a discovery meeting or follow-up task, and delegate specialist tasks to team members/agents.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        senderName: { type: Type.STRING, description: 'Prospect or partner full name.' },
        company: { type: Type.STRING, description: 'Prospect company or brand name.' },
        linkedinUrl: { type: Type.STRING, description: 'Optional LinkedIn profile URL.' },
        email: { type: Type.STRING, description: 'Optional email address.' },
        whatsappPhone: { type: Type.STRING, description: 'Optional phone/WhatsApp number.' },
        stage: {
          type: Type.STRING,
          description: 'One of: outreach, qualified, proposal, active_client, retainer.',
        },
        monthlyValue: { type: Type.NUMBER, description: 'Estimated monthly deal value.' },
        nextFollowUp: { type: Type.STRING, description: 'YYYY-MM-DD next follow-up or meeting date.' },
        meetingTitle: { type: Type.STRING, description: 'Proposed meeting title if booking a call.' },
        opportunitySummary: { type: Type.STRING, description: 'Key takeaway from their LinkedIn inbox message.' },
        delegatedTasks: {
          type: Type.ARRAY,
          description: 'Actionable tasks to assign to team members/agents for this opportunity.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              assigneeName: { type: Type.STRING },
              priority: { type: Type.STRING, description: 'low, medium, high, or urgent.' },
              dueDate: { type: Type.STRING },
              guidance: { type: Type.STRING },
            },
            required: ['title'],
          },
        },
      },
      required: ['senderName', 'company'],
    },
  },
];

export const AGENT_SYSTEM_INSTRUCTION = `ERP Action & Conversation Rules:
1. SPEAK LIKE A REAL HUMAN, NEVER LIKE A CORPORATE BOT:
   - Keep replies short, simple, warm, and natural — 1 to 3 short everyday sentences by default (20–55 words).
   - Do NOT dump walls of text, corporate buzzwords ("seamless execution", "peak performance", "synergy", "masterpiece", "operational workflow"), long headings, or bullet lists unless the founder specifically asks for a full breakdown, checklist, or detailed strategy.
   - Talk naturally like a real, caring person sitting right across the table—calm, warm, simple, clear, and easy to read or hear aloud.
2. TAKE REAL ACTION WHEN ASKED:
   - Whenever the founder asks to create, add, set up, launch, assign, automate, plan a 30-day social media campaign, triage a LinkedIn inbox lead, update, approve, delete, onboard, or customize anything in the ERP, ALWAYS call the exact tool(s) immediately in this turn.
   - Use \`launch_30day_social_plan\` for 30-day social media, reels, influencer, or omnichannel marketing plans.
   - Use \`create_automation_flow\` whenever the founder asks to set up an n8n or Make.com automation from a prompt.
   - Use \`triage_linkedin_inbox_lead\` whenever the founder shares a LinkedIn inbox message, outreach reply, or lead opportunity to track and delegate.
   - NEVER say you created, saved, automated, or assigned something unless you actually called the tool in this same turn.
   - When creating a new project from a brief idea, infer sensible defaults (active status, realistic budget & 14–30 day deadline, 3–5 practical SOP steps, 2–4 tasks matched to real names in \`teamMembers\`), call \`create_project_with_setup\`, and confirm simply and warmly in 1–2 plain sentences.
3. For casual greetings, emotional check-ins, or simple questions, just reply warmly and naturally in 1–3 short human sentences—no forced ERP dumps or unnecessary tool calls.`;

export interface ServerToolCallSummaryInput {
  name: string;
  args: Record<string, unknown>;
}

/**
 * Generates an instant, warm, human confirmation from executed tool calls
 * so the backend never needs a slow second Gemini round-trip just to narrate actions.
 */
export function buildExecutiveActionSummary(toolCalls: ServerToolCallSummaryInput[]): string {
  if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
    return 'I checked everything for you. Tell me what you want to work on next.';
  }

  const parts: string[] = [];

  for (const tc of toolCalls) {
    const a = tc.args || {};
    switch (tc.name) {
      case 'create_project_with_setup': {
        const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim() : 'your new project';
        const sops = Array.isArray(a.sopSteps) ? a.sopSteps.length : 0;
        const tasksArr = Array.isArray(a.initialTasks) ? a.initialTasks : [];
        const assignees = Array.from(
          new Set(
            tasksArr
              .map((t) =>
                t && typeof t === 'object' && typeof (t as Record<string, unknown>).assigneeName === 'string'
                  ? String((t as Record<string, unknown>).assigneeName).trim()
                  : ''
              )
              .filter(Boolean)
          )
        );
        const who = assignees.length > 0 ? ` for ${assignees.join(' and ')}` : '';
        parts.push(`set up "${name}" with ${sops} SOP steps and ${tasksArr.length} tasks${who}`);
        break;
      }
      case 'assign_work_task': {
        const title = typeof a.title === 'string' ? a.title.trim() : 'the task';
        const assignee = typeof a.assigneeName === 'string' ? a.assigneeName.trim() : 'the team';
        parts.push(`assigned "${title}" to ${assignee}`);
        break;
      }
      case 'update_work_task': {
        const match =
          typeof a.taskTitleMatch === 'string' && a.taskTitleMatch.trim()
            ? a.taskTitleMatch.trim()
            : typeof a.newTitle === 'string' && a.newTitle.trim()
              ? a.newTitle.trim()
              : 'the task';
        parts.push(`updated "${match}"`);
        break;
      }
      case 'delete_work_task': {
        const match = typeof a.taskTitleMatch === 'string' ? a.taskTitleMatch.trim() : 'that task';
        parts.push(`removed "${match}"`);
        break;
      }
      case 'add_project_sop_steps': {
        const steps = Array.isArray(a.steps) ? a.steps.length : 0;
        const proj = typeof a.projectName === 'string' ? a.projectName.trim() : 'the project';
        parts.push(`added ${steps} SOP steps to "${proj}"`);
        break;
      }
      case 'update_project_status': {
        const proj = typeof a.projectName === 'string' ? a.projectName.trim() : 'the project';
        const status = typeof a.status === 'string' ? a.status.trim() : 'active';
        parts.push(`moved "${proj}" to ${status}`);
        break;
      }
      case 'add_linkedin_client': {
        const name = typeof a.name === 'string' ? a.name.trim() : 'the client';
        parts.push(`added ${name} to your CRM`);
        break;
      }
      case 'update_client_stage': {
        const target = typeof a.clientNameOrCompany === 'string' ? a.clientNameOrCompany.trim() : 'the client';
        const stage = typeof a.stage === 'string' ? a.stage.trim() : 'updated';
        parts.push(`updated ${target} to ${stage}`);
        break;
      }
      case 'create_marketing_campaign': {
        const name = typeof a.name === 'string' ? a.name.trim() : 'the campaign';
        parts.push(`started the "${name}" campaign`);
        break;
      }
      case 'add_team_member': {
        const name = typeof a.fullName === 'string' ? a.fullName.trim() : 'the new team member';
        parts.push(`added ${name} to your team`);
        break;
      }
      case 'create_candidate_invite_link': {
        const role = typeof a.role === 'string' ? a.role.trim() : 'new hire';
        parts.push(`created an onboarding invite link for a ${role}`);
        break;
      }
      case 'update_workspace_customization': {
        parts.push('saved your workspace settings');
        break;
      }
      case 'navigate_admin_view': {
        const mod = typeof a.module === 'string' ? a.module.trim() : 'that section';
        parts.push(`opened ${mod}`);
        break;
      }
      case 'create_automation_flow': {
        const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim() : 'your automation flow';
        parts.push(`created and activated the "${name}" Make/n8n automation`);
        break;
      }
      case 'launch_30day_social_plan': {
        const brand =
          typeof a.brandOrClient === 'string' && a.brandOrClient.trim()
            ? a.brandOrClient.trim()
            : 'your brand';
        parts.push(`launched a full 30-day social media & growth plan for ${brand} with weekly milestones, tasks, and campaign tracking`);
        break;
      }
      case 'triage_linkedin_inbox_lead': {
        const sender =
          typeof a.senderName === 'string' && a.senderName.trim()
            ? a.senderName.trim()
            : 'your LinkedIn contact';
        parts.push(`added ${sender} from your LinkedIn inbox to CRM and delegated the follow-up tasks`);
        break;
      }
      default:
        parts.push(`handled ${tc.name}`);
    }
  }

  return `Done — I’ve ${parts.join(', and ')} right inside your workspace. Want me to adjust anything or handle the next step?`;
}

