import {
  AutomationActionType,
  AutomationFlow,
  AutomationRunLog,
  AutomationTriggerType,
  WorkspaceState,
} from '../types';
import { generateSafeId } from './erpLogic';

export const N8N_GITHUB_URL = 'https://github.com/n8n-io/n8n';
export const N8N_DOCS_URL = 'https://docs.n8n.io/workflows/export-import/';
export const MAKE_DOCS_URL = 'https://www.make.com/en/help/scenarios/blueprints';

export const TRIGGER_META: Record<
  AutomationTriggerType,
  { label: string; description: string; webhookPath: string }
> = {
  'project.created': {
    label: 'Project Created',
    description: 'Fires whenever a new client project & SOP is introduced (manually or by AI PM).',
    webhookPath: 'opspulse-project-created',
  },
  'task.assigned': {
    label: 'Work Task Assigned',
    description: 'Fires when work is assigned to an employee, freelancer, or field staff member.',
    webhookPath: 'opspulse-task-assigned',
  },
  'task.submitted': {
    label: 'Work Submitted for Review',
    description: 'Fires when a team member submits finished work & proof link from the Employee Portal.',
    webhookPath: 'opspulse-task-submitted',
  },
  'task.completed': {
    label: 'Work Completed & Approved',
    description: 'Fires when a deliverable is finalized and ready to log for client reporting.',
    webhookPath: 'opspulse-task-completed',
  },
  'client.added': {
    label: 'LinkedIn Client Added',
    description: 'Fires when a new lead or active client enters your LinkedIn CRM pipeline.',
    webhookPath: 'opspulse-client-added',
  },
  'candidate.onboarded': {
    label: 'Candidate Account Created',
    description: 'Fires when a freelancer or part-timer completes a self-onboarding invite link.',
    webhookPath: 'opspulse-candidate-onboarded',
  },
};

export const ACTION_META: Record<
  AutomationActionType,
  { label: string; n8nNodeType: string; defaultSummary: string }
> = {
  n8n_webhook: {
    label: 'Send Event to n8n Webhook',
    n8nNodeType: 'n8n-nodes-base.webhook',
    defaultSummary: 'Dispatch structured JSON payload to your n8n workflow endpoint',
  },
  whatsapp_followup: {
    label: 'WhatsApp Team / Client Alert',
    n8nNodeType: 'n8n-nodes-base.httpRequest',
    defaultSummary: 'Trigger WhatsApp Business Cloud API message via n8n node',
  },
  google_sheets_row: {
    label: 'Append Row to Google Sheets',
    n8nNodeType: 'n8n-nodes-base.googleSheets',
    defaultSummary: 'Log project, task, or client milestone into your master operations sheet',
  },
  crm_followup: {
    label: 'Schedule CRM / LinkedIn Follow-Up',
    n8nNodeType: 'n8n-nodes-base.set',
    defaultSummary: 'Queue 48-hour client follow-up & update pipeline stage',
  },
  slack_or_email_notify: {
    label: 'Send Client / Ops Email Digest',
    n8nNodeType: 'n8n-nodes-base.emailSend',
    defaultSummary: 'Notify project lead or client with formatted status summary',
  },
};

export function createDefaultAutomationFlows(): AutomationFlow[] {
  const created = '2026-12-01';
  return [
    {
      id: 'auto_whatsapp_task_dispatch',
      name: 'Auto-Dispatch Daily Work to WhatsApp via n8n',
      description:
        'When a new task is assigned to a freelancer or field staff member, send the brief + guidance URL to n8n to trigger WhatsApp Cloud API and log the assignment in Google Sheets.',
      trigger: 'task.assigned',
      conditionLabel: 'Priority is High or Urgent',
      n8nWebhookUrl: '',
      active: true,
      steps: [
        {
          id: 'stp_1',
          type: 'n8n_webhook',
          label: 'Trigger n8n Webhook',
          configSummary: 'POST task title, assignee WhatsApp phone, due date & guidance',
        },
        {
          id: 'stp_2',
          type: 'whatsapp_followup',
          label: 'Send WhatsApp Cloud Message',
          configSummary: 'Deliver formatted task instructions & reference link to worker',
        },
        {
          id: 'stp_3',
          type: 'google_sheets_row',
          label: 'Append to Daily Work Sheet',
          configSummary: 'Record assignment timestamp and owner in Master Ops Sheet',
        },
      ],
      runCount: 14,
      lastRunAt: 'Today, 09:15 AM',
      createdAt: created,
    },
    {
      id: 'auto_project_kickoff_sync',
      name: 'New Project Kickoff → Sheets + Team Alert',
      description:
        'Whenever a new project is created manually or by the AI Project Manager, sync the project row and SOP checklist to Google Sheets and notify the assigned project lead.',
      trigger: 'project.created',
      conditionLabel: 'All new active projects',
      n8nWebhookUrl: '',
      active: true,
      steps: [
        {
          id: 'stp_p1',
          type: 'n8n_webhook',
          label: 'Receive Project Payload in n8n',
          configSummary: 'Receive project name, client, budget, deadline & SOP count',
        },
        {
          id: 'stp_p2',
          type: 'google_sheets_row',
          label: 'Add Project Row to Tracker',
          configSummary: 'Append client project to Projects Master spreadsheet',
        },
        {
          id: 'stp_p3',
          type: 'slack_or_email_notify',
          label: 'Email Kickoff Brief to Lead',
          configSummary: 'Send SOP checklist link and deadline overview to lead owner',
        },
      ],
      runCount: 6,
      lastRunAt: 'Yesterday, 04:40 PM',
      createdAt: created,
    },
    {
      id: 'auto_completed_client_proof',
      name: 'Completed Task → Client Delivery Update',
      description:
        'Automatically push finalized task proof links and completion notes to n8n so your client receives a professional delivery update and your billing sheet stays current.',
      trigger: 'task.completed',
      conditionLabel: 'Deliverable approved by Admin',
      n8nWebhookUrl: '',
      active: false,
      steps: [
        {
          id: 'stp_c1',
          type: 'n8n_webhook',
          label: 'Send Completion Proof to n8n',
          configSummary: 'POST completion notes, finished-by attribution & deliverable URL',
        },
        {
          id: 'stp_c2',
          type: 'slack_or_email_notify',
          label: 'Draft Client Delivery Email',
          configSummary: 'Prepare formatted deliverable handover summary for client review',
        },
        {
          id: 'stp_c3',
          type: 'google_sheets_row',
          label: 'Log to Completed Work Register',
          configSummary: 'Archive verified completion for invoicing & client reporting',
        },
      ],
      runCount: 9,
      lastRunAt: '2 days ago',
      createdAt: created,
    },
    {
      id: 'auto_linkedin_crm_nurture',
      name: 'New LinkedIn Client → 48h Follow-Up Sequence',
      description:
        'Sync newly added LinkedIn CRM prospects into n8n to enrich company details, log in Sheets, and schedule an automated 48-hour follow-up reminder.',
      trigger: 'client.added',
      conditionLabel: 'Stage is Outreach, Qualified, or Proposal',
      n8nWebhookUrl: '',
      active: false,
      steps: [
        {
          id: 'stp_l1',
          type: 'n8n_webhook',
          label: 'Push New Prospect to n8n',
          configSummary: 'Send contact name, company, LinkedIn URL & monthly value',
        },
        {
          id: 'stp_l2',
          type: 'crm_followup',
          label: 'Schedule 48h Follow-Up',
          configSummary: 'Prepare consultative follow-up task and reminder window',
        },
        {
          id: 'stp_l3',
          type: 'google_sheets_row',
          label: 'Sync CRM Pipeline Sheet',
          configSummary: 'Keep external sales tracker aligned with OpsPulse CRM',
        },
      ],
      runCount: 4,
      lastRunAt: '3 days ago',
      createdAt: created,
    },
    {
      id: 'auto_social_30day_publisher',
      name: '30-Day Social Media Auto-Scheduler → Make.com / n8n',
      description:
        'When a Reel, carousel, or ad creative task is approved and completed, dispatch the caption, media URL, and schedule slot to Make.com or n8n to publish to Instagram, LinkedIn, or Buffer and log growth metrics in Google Sheets.',
      trigger: 'task.completed',
      conditionLabel: 'Social Media / Reels / Creative deliverable approved',
      n8nWebhookUrl: '',
      active: true,
      steps: [
        {
          id: 'stp_sm1',
          type: 'n8n_webhook',
          label: 'Send Approved Post to Make.com / n8n',
          configSummary: 'POST caption, creative proof link, brand & publish date to webhook',
        },
        {
          id: 'stp_sm2',
          type: 'google_sheets_row',
          label: 'Log to 30-Day Content & Growth Tracker',
          configSummary: 'Record post URL, campaign channel & weekly ROAS metrics',
        },
        {
          id: 'stp_sm3',
          type: 'whatsapp_followup',
          label: 'Send Founder Go-Live Confirmation',
          configSummary: 'Confirm published social post & engagement tracking link via WhatsApp',
        },
      ],
      runCount: 11,
      lastRunAt: 'Today, 11:05 AM',
      createdAt: created,
    },
  ];
}

export function validateWebhookUrlClient(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null; // empty means local dry-run / blueprint mode
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return 'Use an HTTPS n8n webhook URL (e.g. https://your-instance.app.n8n.cloud/webhook/...).';
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return 'Local or private network URLs cannot be reached from the cloud server.';
    }
    if (!host.includes('.')) {
      return 'Enter a valid public domain name for your n8n instance.';
    }
    return null;
  } catch {
    return 'Enter a valid HTTPS webhook URL.';
  }
}

export interface N8nWorkflowBlueprint {
  name: string;
  nodes: Array<{
    id: string;
    name: string;
    type: string;
    typeVersion: number;
    position: [number, number];
    parameters: Record<string, unknown>;
  }>;
  connections: Record<
    string,
    { main: Array<Array<{ node: string; type: 'main'; index: number }>> }
  >;
  active: boolean;
  settings: { executionOrder: 'v1' };
  meta: { generatedBy: string; sourceEvent: AutomationTriggerType };
}

/**
 * Generates an authentic, directly importable n8n workflow JSON document
 * compatible with n8n (https://github.com/n8n-io/n8n) "Import from File / Paste JSON".
 */
export function buildN8nWorkflowJson(
  flow: AutomationFlow,
  appBaseUrl = 'https://your-opspulse-app.run.app'
): N8nWorkflowBlueprint {
  const triggerMeta = TRIGGER_META[flow.trigger];
  const nodes: N8nWorkflowBlueprint['nodes'] = [];
  const connections: N8nWorkflowBlueprint['connections'] = {};

  const webhookNodeName = `OpsPulse Trigger (${triggerMeta.label})`;
  nodes.push({
    id: generateSafeId('n8n_trig'),
    name: webhookNodeName,
    type: 'n8n-nodes-base.webhook',
    typeVersion: 2,
    position: [240, 300],
    parameters: {
      httpMethod: 'POST',
      path: triggerMeta.webhookPath,
      responseMode: 'onReceived',
      options: {},
    },
  });

  let previousNodeName = webhookNodeName;
  let xPos = 500;

  if (flow.conditionLabel && flow.conditionLabel.trim()) {
    const filterNodeName = 'Check ERP Event';
    nodes.push({
      id: generateSafeId('n8n_if'),
      name: filterNodeName,
      type: 'n8n-nodes-base.if',
      typeVersion: 2,
      position: [xPos, 300],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
          conditions: [
            {
              leftValue: '={{ $json.body.event }}',
              rightValue: flow.trigger,
              operator: { type: 'string', operation: 'equals' },
            },
          ],
          combinator: 'and',
        },
      },
    });
    connections[previousNodeName] = {
      main: [[{ node: filterNodeName, type: 'main', index: 0 }]],
    };
    previousNodeName = filterNodeName;
    xPos += 260;
  }

  const actionableSteps = flow.steps.filter((s) => s.type !== 'n8n_webhook');
  const stepsToRender =
    actionableSteps.length > 0
      ? actionableSteps
      : [
          {
            id: 'default_set',
            type: 'crm_followup' as AutomationActionType,
            label: 'Normalize OpsPulse Payload',
            configSummary: 'Format fields for downstream tools',
          },
        ];

  for (const [idx, step] of stepsToRender.entries()) {
    const nodeName = `${idx + 1}. ${step.label}`;
    let type = 'n8n-nodes-base.set';
    let typeVersion = 3.4;
    let parameters: Record<string, unknown> = {};

    if (step.type === 'whatsapp_followup') {
      type = 'n8n-nodes-base.httpRequest';
      typeVersion = 4.2;
      parameters = {
        method: 'POST',
        url: 'https://graph.facebook.com/v20.0/YOUR_PHONE_NUMBER_ID/messages',
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: 'Authorization', value: 'Bearer {{$env.WHATSAPP_CLOUD_TOKEN}}' },
            { name: 'Content-Type', value: 'application/json' },
          ],
        },
        sendBody: true,
        specifyBody: 'json',
        jsonBody:
          '={{ JSON.stringify({ messaging_product: "whatsapp", to: $json.body.data.assigneePhone || "", type: "text", text: { body: "OpsPulse Update: " + ($json.body.data.title || $json.body.data.name || "New activity") } }) }}',
      };
    } else if (step.type === 'google_sheets_row') {
      type = 'n8n-nodes-base.googleSheets';
      typeVersion = 4.5;
      parameters = {
        operation: 'append',
        documentId: { __rl: true, value: 'YOUR_SPREADSHEET_ID', mode: 'id' },
        sheetName: { __rl: true, value: 'Operations_Log', mode: 'name' },
        columns: {
          mappingMode: 'autoMapInputData',
        },
      };
    } else if (step.type === 'slack_or_email_notify') {
      type = 'n8n-nodes-base.emailSend';
      typeVersion = 2.1;
      parameters = {
        fromEmail: 'ops@yourcompany.com',
        toEmail: '={{ $json.body.data.clientEmail || "admin@yourcompany.com" }}',
        subject: `={{ "[OpsPulse] " + ($json.body.event || "${flow.trigger}") }}`,
        text: `={{ "Automated update from OpsPulse ERP:\\n\\n" + JSON.stringify($json.body.data, null, 2) }}`,
      };
    } else {
      type = 'n8n-nodes-base.httpRequest';
      typeVersion = 4.2;
      parameters = {
        method: 'POST',
        url: `${appBaseUrl.replace(/\/$/, '')}/api/n8n/incoming`,
        sendHeaders: true,
        headerParameters: {
          parameters: [{ name: 'x-n8n-secret', value: '={{$env.OPSPULSE_WEBHOOK_SECRET}}' }],
        },
        sendBody: true,
        specifyBody: 'json',
        jsonBody:
          '={{ JSON.stringify({ eventType: "create_task", title: "Follow up: " + ($json.body.data.name || $json.body.data.title || "Item"), clientName: $json.body.data.company || $json.body.data.clientName || "", priority: "high", notes: "Queued automatically by n8n workflow" }) }}',
      };
    }

    nodes.push({
      id: generateSafeId('n8n_node'),
      name: nodeName,
      type,
      typeVersion,
      position: [xPos, 300],
      parameters,
    });
    connections[previousNodeName] = {
      main: [[{ node: nodeName, type: 'main', index: 0 }]],
    };
    previousNodeName = nodeName;
    xPos += 260;
  }

  return {
    name: flow.name,
    nodes,
    connections,
    active: false,
    settings: { executionOrder: 'v1' },
    meta: {
      generatedBy: 'OpsPulse ERP n8n Studio',
      sourceEvent: flow.trigger,
    },
  };
}

export interface MakeScenarioBlueprint {
  name: string;
  flow: Array<{
    id: number;
    module: string;
    version: number;
    parameters: Record<string, unknown>;
    mapper: Record<string, unknown>;
    metadata: {
      designer: { x: number; y: number };
      expect?: Array<{ name: string; type: string; label: string }>;
    };
  }>;
  metadata: {
    instant: boolean;
    version: number;
    scenario: {
      roundtrips: number;
      maxErrors: number;
      autoCommit: boolean;
      sequential: boolean;
    };
    designer: { orphans: unknown[] };
    generatedBy: string;
    sourceEvent: AutomationTriggerType;
  };
}

/**
 * Generates a Make.com (formerly Integromat) importable Scenario Blueprint JSON
 * compatible with Make.com free tier ("More > Import Blueprint").
 */
export function buildMakeBlueprintJson(
  flow: AutomationFlow,
  appBaseUrl = 'https://your-opspulse-app.vercel.app'
): MakeScenarioBlueprint {
  const triggerMeta = TRIGGER_META[flow.trigger];
  const modules: MakeScenarioBlueprint['flow'] = [
    {
      id: 1,
      module: 'gateway:CustomWebHook',
      version: 1,
      parameters: {
        hook: triggerMeta.webhookPath,
        maxResults: 1,
      },
      mapper: {},
      metadata: {
        designer: { x: 0, y: 0 },
      },
    },
  ];

  const actionableSteps = flow.steps.filter((s) => s.type !== 'n8n_webhook');
  const stepsToBuild =
    actionableSteps.length > 0
      ? actionableSteps
      : [
          {
            id: 'mk_default',
            type: 'google_sheets_row' as AutomationActionType,
            label: 'Log OpsPulse Event',
            configSummary: 'Store event data in Make.com',
          },
        ];

  let moduleId = 2;
  let xPos = 300;
  for (const step of stepsToBuild) {
    if (step.type === 'google_sheets_row') {
      modules.push({
        id: moduleId,
        module: 'google-sheets:addRow',
        version: 2,
        parameters: {
          mode: 'select',
          includesHeaders: true,
        },
        mapper: {
          values: {
            '0': '{{1.event}}',
            '1': '{{1.dispatchedAt}}',
            '2': '{{1.payload.data.title}}{{1.payload.data.name}}',
            '3': '{{1.payload.data.clientName}}{{1.payload.data.company}}',
            '4': '{{1.payload.data.deliverableUrl}}',
          },
        },
        metadata: { designer: { x: xPos, y: 0 } },
      });
    } else if (step.type === 'whatsapp_followup') {
      modules.push({
        id: moduleId,
        module: 'http:ActionSendData',
        version: 3,
        parameters: { handleErrors: true },
        mapper: {
          url: 'https://graph.facebook.com/v20.0/YOUR_PHONE_NUMBER_ID/messages',
          method: 'post',
          headers: [
            { name: 'Authorization', value: 'Bearer YOUR_WHATSAPP_CLOUD_TOKEN' },
            { name: 'Content-Type', value: 'application/json' },
          ],
          bodyType: 'raw',
          contentType: 'application/json',
          data: '{"messaging_product":"whatsapp","to":"{{1.payload.data.assigneePhone}}","type":"text","text":{"body":"OpsPulse Update: {{1.payload.data.title}}"}}',
        },
        metadata: { designer: { x: xPos, y: 0 } },
      });
    } else if (step.type === 'slack_or_email_notify') {
      modules.push({
        id: moduleId,
        module: 'google-email:ActionSendEmail',
        version: 2,
        parameters: {},
        mapper: {
          to: '{{1.payload.data.clientEmail}}',
          subject: `[OpsPulse] ${step.label} — {{1.event}}`,
          content: 'Automated update from OpsPulse ERP: {{1.payload.data.title}} {{1.payload.data.completionNotes}}',
        },
        metadata: { designer: { x: xPos, y: 0 } },
      });
    } else {
      modules.push({
        id: moduleId,
        module: 'http:ActionSendData',
        version: 3,
        parameters: { handleErrors: true },
        mapper: {
          url: `${appBaseUrl.replace(/\/$/, '')}/api/n8n/incoming`,
          method: 'post',
          headers: [
            { name: 'x-n8n-secret', value: 'YOUR_N8N_WEBHOOK_SECRET' },
            { name: 'Content-Type', value: 'application/json' },
          ],
          bodyType: 'raw',
          contentType: 'application/json',
          data: '{"eventType":"create_task","title":"Follow up: {{1.payload.data.name}}","clientName":"{{1.payload.data.company}}","priority":"high","notes":"Triggered by Make.com scenario"}',
        },
        metadata: { designer: { x: xPos, y: 0 } },
      });
    }
    moduleId += 1;
    xPos += 300;
  }

  return {
    name: `${flow.name} (Make.com Blueprint)`,
    flow: modules,
    metadata: {
      instant: true,
      version: 1,
      scenario: {
        roundtrips: 1,
        maxErrors: 3,
        autoCommit: true,
        sequential: false,
      },
      designer: { orphans: [] },
      generatedBy: 'OpsPulse ERP Make.com & n8n Studio',
      sourceEvent: flow.trigger,
    },
  };
}

export function buildEventPayload(
  event: AutomationTriggerType,
  workspace: WorkspaceState,
  customData?: Record<string, unknown>
): Record<string, unknown> {
  if (customData) {
    return {
      event,
      timestamp: new Date().toISOString(),
      source: 'OpsPulse ERP',
      data: customData,
    };
  }

  const firstProject = workspace.projects[0];
  const firstTask = workspace.tasks[0];
  const firstClient = workspace.clients[0];
  const firstMember = workspace.teamMembers[0];

  const sampleByEvent: Record<AutomationTriggerType, Record<string, unknown>> = {
    'project.created': firstProject
      ? {
          id: firstProject.id,
          name: firstProject.name,
          clientName: firstProject.clientName,
          budget: firstProject.budget,
          deadline: firstProject.deadline,
          leadName: firstProject.leadName,
          sopCount: firstProject.sopSteps.length,
        }
      : { name: 'Sample Client Project', clientName: 'Acme Corp', budget: 12000 },
    'task.assigned': firstTask
      ? {
          id: firstTask.id,
          title: firstTask.title,
          projectName: firstTask.projectName,
          assigneeName: firstTask.assigneeName,
          assigneePhone: firstTask.assigneePhone,
          priority: firstTask.priority,
          dueDate: firstTask.dueDate,
          guidance: firstTask.guidance || '',
        }
      : { title: 'Sample Deliverable', assigneeName: 'Priya Nair', priority: 'high' },
    'task.submitted': firstTask
      ? {
          id: firstTask.id,
          title: firstTask.title,
          assigneeName: firstTask.assigneeName,
          completionNotes: firstTask.completionNotes || 'Deliverable submitted for admin review.',
          deliverableUrl: firstTask.deliverableUrl || '',
        }
      : { title: 'Submitted Deliverable', status: 'submitted' },
    'task.completed': firstTask
      ? {
          id: firstTask.id,
          title: firstTask.title,
          projectName: firstTask.projectName,
          completedBy: firstTask.completedBy || firstTask.assigneeName,
          completionNotes: firstTask.completionNotes || 'Approved and finalized.',
        }
      : { title: 'Completed Deliverable', status: 'completed' },
    'client.added': firstClient
      ? {
          id: firstClient.id,
          name: firstClient.name,
          company: firstClient.company,
          stage: firstClient.stage,
          monthlyValue: firstClient.monthlyValue,
          linkedinUrl: firstClient.linkedinUrl,
          nextFollowUp: firstClient.nextFollowUp,
        }
      : { name: 'Elena Vance', company: 'Vance Logistics', stage: 'proposal', monthlyValue: 4500 },
    'candidate.onboarded': firstMember
      ? {
          fullName: firstMember.fullName,
          email: firstMember.email,
          role: firstMember.role,
          department: firstMember.department,
          whatsappPhone: firstMember.whatsappPhone,
        }
      : { fullName: 'New Freelancer', role: 'freelancer', department: 'Creative' },
  };

  return {
    event,
    timestamp: new Date().toISOString(),
    source: 'OpsPulse ERP',
    data: sampleByEvent[event],
  };
}

export function findMatchingActiveFlows(
  flows: AutomationFlow[],
  trigger: AutomationTriggerType
): AutomationFlow[] {
  return flows.filter((flow) => flow.active && flow.trigger === trigger);
}

function escapeCsvCell(value: unknown): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatRunLogsToCsv(runLogs: AutomationRunLog[]): string {
  const headers = [
    'ID',
    'Timestamp',
    'Flow ID',
    'Automation Name',
    'Trigger',
    'Mode',
    'Status',
    'HTTP Status',
    'Message',
    'Payload Preview',
  ];

  const rows = runLogs.map((log) =>
    [
      log.id,
      log.timestamp,
      log.flowId,
      log.flowName,
      log.trigger,
      log.mode === 'live_n8n' ? 'Live n8n Webhook' : 'Local Dry-Run',
      log.status,
      log.httpStatus ?? '',
      log.message,
      log.payloadPreview,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\r\n');
}
