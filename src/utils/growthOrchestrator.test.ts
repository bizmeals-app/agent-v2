import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkspaceState } from '../types';
import {
  detectUnrecordedActionIntent,
  normalizeAndPlanAgentActions,
} from './aiAgentExecutor';
import {
  buildAgentSystemOverlay,
  createDefaultExecutiveTeamState,
  CURRENT_PERSONA_VERSION,
  normalizeExecutiveTeamState,
} from './aiExecutiveTeam';
import {
  buildMakeBlueprintJson,
  createDefaultAutomationFlows,
} from './n8nAutomation';

function makeTestWorkspace(): WorkspaceState {
  return {
    projects: [
      {
        id: 'prj_seed_1',
        name: 'Brand Growth Hub',
        clientName: 'Internal Growth',
        category: 'marketing_launch',
        status: 'active',
        budget: 10000,
        deadline: '2027-01-15',
        leadName: 'Elena Rostova',
        description: 'Growth operations hub',
        assignedUserIds: ['usr_1', 'usr_2'],
        sopSteps: [],
        milestones: [],
        ownerId: 'test_owner',
      },
    ],
    tasks: [],
    teamMembers: [
      {
        id: 'mem_1',
        userId: 'usr_1',
        fullName: 'Elena Rostova',
        email: 'elena@opspulse.io',
        whatsappPhone: '+14155550101',
        role: 'marketing_manager',
        department: 'Marketing',
        engagementType: 'full_time',
        skills: 'Meta Ads, Reels, Influencers',
        rateLabel: '$5,500/mo',
        linkedinOrPortfolio: 'https://linkedin.com',
        status: 'active',
      },
      {
        id: 'mem_2',
        userId: 'usr_2',
        fullName: 'Priya Nair',
        email: 'priya@opspulse.io',
        whatsappPhone: '+14155550102',
        role: 'ops_manager',
        department: 'Operations',
        engagementType: 'full_time',
        skills: 'Project Management, Make.com, n8n',
        rateLabel: '$5,000/mo',
        linkedinOrPortfolio: 'https://linkedin.com',
        status: 'active',
      },
    ],
    clients: [],
    campaigns: [],
    invites: [],
  };
}

test('buildMakeBlueprintJson generates valid Make.com scenario blueprint with CustomWebHook trigger', () => {
  const flows = createDefaultAutomationFlows();
  const socialFlow = flows.find((f) => f.id === 'auto_social_30day_publisher');
  assert.ok(socialFlow, 'Expected default 30-day social media auto-scheduler flow');

  const blueprint = buildMakeBlueprintJson(socialFlow, 'https://opspulse.example.com');
  assert.equal(blueprint.name, `${socialFlow.name} (Make.com Blueprint)`);
  assert.ok(Array.isArray(blueprint.flow) && blueprint.flow.length >= 2);
  assert.equal(blueprint.flow[0].module, 'gateway:CustomWebHook');
  assert.equal(blueprint.metadata.version, 1);
  assert.ok(
    blueprint.flow.some(
      (m) => m.module === 'http:ActionSendData' || m.module === 'google-sheets:addRow'
    ),
    'Expected downstream action modules mapped from flow steps'
  );
});

test('normalizeAndPlanAgentActions plans create_automation_flow from prompt tool call', () => {
  const workspace = makeTestWorkspace();
  const bundle = normalizeAndPlanAgentActions(
    [
      {
        name: 'create_automation_flow',
        args: {
          name: 'Instagram Reels Auto-Publish Pipeline',
          description: 'Send approved Reels scripts to Make.com for IG & LinkedIn scheduling.',
          trigger: 'task.completed',
          conditionLabel: 'Priority = high',
          actionTypes: ['n8n_webhook', 'google_sheets_row', 'whatsapp_followup'],
        },
      },
    ],
    workspace,
    'test_owner'
  );

  assert.equal(bundle.warnings.length, 0);
  assert.equal(bundle.actions.length, 1);
  const action = bundle.actions[0];
  assert.equal(action.payload.kind, 'create_automation_flow');
  if (action.payload.kind === 'create_automation_flow') {
    assert.equal(action.payload.flow.trigger, 'task.completed');
    assert.equal(action.payload.flow.steps.length, 3);
    assert.equal(action.payload.flow.active, true);
  }
});

test('normalizeAndPlanAgentActions plans launch_30day_social_plan with milestones, SOPs, tasks, campaign & automation', () => {
  const workspace = makeTestWorkspace();
  const bundle = normalizeAndPlanAgentActions(
    [
      {
        name: 'launch_30day_social_plan',
        args: {
          brandName: 'Aura Skincare D2C',
          businessSegment: 'd2c_ecommerce',
          channels: ['Instagram Reels', 'LinkedIn', 'Meta Ads', 'WhatsApp'],
          monthlyBudget: 8500,
          primaryGoal: 'Grow D2C revenue 2.5x with 30 Reels and 15 micro-influencers',
          includeInfluencers: true,
          includePaidAds: true,
          createAutoPublishFlow: true,
        },
      },
    ],
    workspace,
    'test_owner'
  );

  assert.equal(bundle.warnings.length, 0);
  assert.equal(bundle.actions.length, 1);
  const action = bundle.actions[0];
  assert.equal(action.payload.kind, 'launch_30day_social_plan');
  if (action.payload.kind === 'launch_30day_social_plan') {
    assert.equal(action.payload.project.milestones?.length, 4);
    assert.ok(action.payload.project.sopSteps.length >= 6);
    assert.ok(action.payload.tasks.length >= 5);
    assert.equal(action.payload.campaign.budget, 8500);
    assert.ok(action.payload.flow, 'Expected auto-publish Make.com/n8n flow attached');
  }
});

test('normalizeAndPlanAgentActions plans triage_linkedin_inbox_lead with CRM client and delegated tasks', () => {
  const workspace = makeTestWorkspace();
  const bundle = normalizeAndPlanAgentActions(
    [
      {
        name: 'triage_linkedin_inbox_lead',
        args: {
          senderName: 'Vikramaditya Sen',
          company: 'Kaveri Organics',
          monthlyValue: 6500,
          stage: 'qualified',
          opportunitySummary: 'Interested in 30-day Reels + Meta Ads + influencer sprint.',
          meetingTitle: 'Growth Discovery Call — Kaveri Organics',
          delegatedTasks: [
            {
              title: 'Send Reels + Influencer audit deck',
              assigneeName: 'Priya Nair',
              priority: 'high',
            },
            {
              title: 'Prepare Meta Ads ROAS forecast',
              assigneeName: 'Elena Rostova',
              priority: 'high',
            },
          ],
        },
      },
    ],
    workspace,
    'test_owner'
  );

  assert.equal(bundle.warnings.length, 0);
  assert.equal(bundle.actions.length, 1);
  const action = bundle.actions[0];
  assert.equal(action.payload.kind, 'triage_linkedin_inbox_lead');
  if (action.payload.kind === 'triage_linkedin_inbox_lead') {
    assert.equal(action.payload.client.name, 'Vikramaditya Sen');
    assert.equal(action.payload.client.monthlyValue, 6500);
    assert.equal(action.payload.tasks.length, 2);
  }
});

test('Executive team v3 includes 1950-2030 Master Marketing Playbook and upgrades older saved states', () => {
  const fresh = createDefaultExecutiveTeamState();
  assert.equal(fresh.personaVersion, CURRENT_PERSONA_VERSION);
  assert.ok(fresh.docs.some((d) => d.id === 'doc_marketing_1950_2030'));

  const upgraded = normalizeExecutiveTeamState({
    personaVersion: 2,
    activeAgentId: 'cmo',
    profiles: [],
    docs: [],
  });
  assert.equal(upgraded.personaVersion, CURRENT_PERSONA_VERSION);
  assert.ok(upgraded.docs.some((d) => d.id === 'doc_marketing_1950_2030'));

  const overlay = buildAgentSystemOverlay('cmo', upgraded.profiles, upgraded.docs);
  assert.match(overlay, /1950–2030/);
  assert.match(overlay, /AEO\/GEO/i);
});

test('detectUnrecordedActionIntent catches 30-day social media and Make.com automation prompts', () => {
  assert.equal(
    detectUnrecordedActionIntent('Launch a 30-day social media plan for our D2C brand', 0),
    true
  );
  assert.equal(
    detectUnrecordedActionIntent('Set up a Make.com automation for Instagram posting', 0),
    true
  );
  assert.equal(
    detectUnrecordedActionIntent('Launch a 30-day social media plan for our D2C brand', 1),
    false
  );
});
