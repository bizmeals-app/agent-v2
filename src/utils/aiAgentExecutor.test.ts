import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFullWorkspaceContextForAgent,
  detectUnrecordedActionIntent,
  normalizeAndPlanAgentActions,
} from './aiAgentExecutor';
import { buildExecutiveActionSummary } from '../server/aiAgentTools';
import { createDefaultWorkspaceSettings } from './erpLogic';
import { createInitialSeedWorkspace } from './seedData';

test('buildFullWorkspaceContextForAgent exposes team, projects, tasks, and clients for Gemini tool grounding', () => {
  const ws = createInitialSeedWorkspace('admin_1');
  const settings = createDefaultWorkspaceSettings();
  const ctx = buildFullWorkspaceContextForAgent(ws, settings);

  assert.equal(ctx.businessName, 'OpsPulse ERP');
  assert.ok(ctx.teamMembers.length >= 4);
  assert.ok(ctx.projects.length >= 3);
  assert.ok(ctx.tasks.length >= 4);
  assert.ok(ctx.clients.length >= 3);
});

test('create_project_with_setup links initial tasks to newly created project and resolves real assignees', () => {
  const ws = createInitialSeedWorkspace('admin_1');
  const planned = normalizeAndPlanAgentActions(
    [
      {
        name: 'create_project_with_setup',
        args: {
          name: 'Solaris EV Launch',
          clientName: 'Solaris Mobility',
          category: 'new_launch',
          budget: 22000,
          deadline: '2027-02-15',
          leadName: 'Elena',
          sopSteps: [
            { title: 'Brand & positioning audit', ownerRole: 'Marketing' },
            { title: 'Showroom signage verification', ownerRole: 'Field Staff' },
          ],
          initialTasks: [
            {
              title: 'Produce 3 EV launch teaser reels',
              assigneeName: 'Priya',
              priority: 'high',
              guidance: 'Use vertical 9:16 format with crisp motion captions.',
              guidanceUrl: 'javascript:alert(1)',
            },
            {
              title: 'Inspect flagship showroom display walls',
              assigneeName: 'Rahul',
              priority: 'urgent',
              guidance: 'Upload daylight photos before 5 PM.',
              guidanceUrl: 'https://drive.google.com/example',
            },
          ],
        },
      },
    ],
    ws,
    'admin_1'
  );

  assert.equal(planned.actions.length, 1);
  const act = planned.actions[0];
  assert.equal(act.payload.kind, 'create_project_with_setup');
  assert.ok(act.focusProjectId);
  if (act.payload.kind === 'create_project_with_setup') {
    assert.equal(act.payload.project.name, 'Solaris EV Launch');
    assert.equal(act.payload.project.category, 'marketing_launch');
    assert.equal(act.payload.project.leadName, 'Elena Rostova');
    assert.ok(act.payload.project.assignedUserIds.includes('usr_priya_02'));
    assert.equal(act.payload.project.sopSteps.length, 2);
    assert.equal(act.payload.tasks.length, 2);
    assert.equal(act.payload.tasks[0].projectId, act.payload.project.id);
    assert.equal(act.payload.tasks[0].assigneeName, 'Priya Nair');
    assert.equal(act.payload.tasks[0].guidanceUrl, undefined); // unsafe javascript: URL blocked
    assert.equal(act.payload.tasks[1].assigneeName, 'Rahul Verma');
    assert.equal(act.payload.tasks[1].guidanceUrl, 'https://drive.google.com/example');
  }
});

test('multi-tool chain supports referencing a newly created project and updating existing tasks/clients/settings', () => {
  const ws = createInitialSeedWorkspace('admin_1');
  const planned = normalizeAndPlanAgentActions(
    [
      {
        name: 'create_project_with_setup',
        args: { name: 'BluePeak Growth Sprint', clientName: 'BluePeak Health', budget: 14000 },
      },
      {
        name: 'assign_work_task',
        args: {
          title: 'Build LinkedIn outreach list for hospital CFOs',
          projectName: 'BluePeak Growth Sprint',
          assigneeName: 'David',
          priority: 'high',
        },
      },
      {
        name: 'update_work_task',
        args: {
          taskTitleMatch: 'Reconcile freelancer payout',
          status: 'completed',
          completionNotes: 'Verified and approved by Admin AI PM.',
        },
      },
      {
        name: 'add_linkedin_client',
        args: {
          name: 'Dr. Neha Kapoor',
          company: 'BluePeak Health',
          stage: 'proposal',
          monthlyValue: 4500,
        },
      },
      {
        name: 'create_candidate_invite_link',
        args: { role: 'freelancer', department: 'Creative', engagementType: 'freelancer' },
      },
      {
        name: 'update_workspace_customization',
        args: {
          currencyCode: 'INR',
          newTemplateName: 'Weekly Client KPI Deck',
          newTemplatePrefix: 'Compile weekly KPI deck for',
          newTemplateGuidance: 'Summarize completed tasks, SOP %, and top wins.',
        },
      },
    ],
    ws,
    'admin_1'
  );

  assert.equal(planned.actions.length, 6);
  const projectAct = planned.actions[0];
  const taskAct = planned.actions[1];
  assert.equal(projectAct.payload.kind, 'create_project_with_setup');
  assert.equal(taskAct.payload.kind, 'assign_work_task');
  if (
    projectAct.payload.kind === 'create_project_with_setup' &&
    taskAct.payload.kind === 'assign_work_task'
  ) {
    assert.equal(taskAct.payload.task.projectId, projectAct.payload.project.id);
    assert.equal(taskAct.payload.task.assigneeName, 'David Okafor');
  }
  assert.equal(planned.actions[2].payload.kind, 'update_work_task');
  assert.equal(planned.actions[3].payload.kind, 'add_linkedin_client');
  assert.equal(planned.actions[4].payload.kind, 'create_candidate_invite_link');
  assert.equal(planned.actions[5].payload.kind, 'update_workspace_customization');
});

test('assign_work_task in an empty cloud workspace auto-creates a valid Firestore project container first', () => {
  const emptyWs = {
    projects: [],
    tasks: [],
    teamMembers: [],
    clients: [],
    campaigns: [],
    invites: [],
  };
  const planned = normalizeAndPlanAgentActions(
    [
      {
        name: 'assign_work_task',
        args: {
          title: 'Design Royal Kitchen menu banner',
          projectName: 'Royal Kitchen Launch',
          assigneeName: 'Priya',
        },
      },
    ],
    emptyWs,
    'admin_cloud_1'
  );

  assert.equal(planned.actions.length, 2);
  assert.equal(planned.actions[0].payload.kind, 'create_project_with_setup');
  assert.equal(planned.actions[1].payload.kind, 'assign_work_task');
  if (
    planned.actions[0].payload.kind === 'create_project_with_setup' &&
    planned.actions[1].payload.kind === 'assign_work_task'
  ) {
    assert.equal(planned.actions[0].payload.project.name, 'Royal Kitchen Launch');
    assert.equal(planned.actions[1].payload.task.projectId, planned.actions[0].payload.project.id);
    assert.notEqual(planned.actions[1].payload.task.projectId, 'general');
  }
});

test('detectUnrecordedActionIntent flags unrecorded create/assign requests and ignores read-only audits', () => {
  assert.equal(
    detectUnrecordedActionIntent('Create a new project for Royal Kitchen and assign tasks', 0),
    true
  );
  assert.equal(
    detectUnrecordedActionIntent('Create a new project for Royal Kitchen and assign tasks', 1),
    false
  );
  assert.equal(
    detectUnrecordedActionIntent(
      'Review all open projects and give me a priority plan without changing any records.',
      0
    ),
    false
  );
});

test('buildExecutiveActionSummary produces immediate executive summary from tool calls', () => {
  const text = buildExecutiveActionSummary([
    {
      name: 'create_project_with_setup',
      args: {
        name: 'Royal Kitchen Marketing',
        clientName: 'Royal Kitchen',
        deadline: '2027-01-30',
        sopSteps: [{ title: 'Step 1' }, { title: 'Step 2' }],
        initialTasks: [
          { title: 'Shoot reels', assigneeName: 'Priya Nair' },
          { title: 'Audit menus', assigneeName: 'Rahul Verma' },
        ],
      },
    },
  ]);

  assert.ok(text.includes('Royal Kitchen Marketing'));
  assert.ok(text.includes('2 SOP step(s)'));
  assert.ok(text.includes('2 assigned task(s)'));
  assert.ok(text.includes('Priya Nair'));
});

