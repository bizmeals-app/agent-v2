import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentSystemOverlay,
  createDefaultExecutiveTeamState,
  normalizeExecutiveTeamState,
  parseUploadedInstructionFile,
} from './aiExecutiveTeam';
import { buildBizMealsStartupBlueprint } from './bizmealsBlueprint';
import { createInitialSeedWorkspace } from './seedData';

test('createDefaultExecutiveTeamState includes Nitya CEO coordinator and full C-Suite + Systems Builder', () => {
  const state = createDefaultExecutiveTeamState();
  assert.equal(state.activeAgentId, 'nitya');
  const ids = state.profiles.map((p) => p.id);
  assert.deepEqual(ids, ['nitya', 'cto', 'coo', 'cso', 'cmo', 'builder']);
  assert.ok(state.docs.length >= 3);
});

test('buildAgentSystemOverlay injects active company-wide and agent-specific SOPs while excluding paused or other-agent docs', () => {
  const state = createDefaultExecutiveTeamState();
  state.docs.push(
    {
      id: 'doc_cto_only',
      title: 'CTO GitHub PR Policy',
      category: 'sop',
      targetAgentId: 'cto',
      content: 'Always require schema review before deploying migrations.',
      active: true,
      updatedAt: '2026-12-15',
    },
    {
      id: 'doc_paused',
      title: 'Old Paused Rule',
      category: 'strategy',
      targetAgentId: 'all',
      content: 'This rule is paused and should not be injected.',
      active: false,
      updatedAt: '2026-12-15',
    }
  );

  const nityaOverlay = buildAgentSystemOverlay('nitya', state.profiles, state.docs);
  assert.ok(nityaOverlay.includes('Nitya'));
  assert.ok(nityaOverlay.includes('Master Growth & Marketing Playbook (1950–2030 · All Sectors)'));
  assert.ok(nityaOverlay.includes('Nitya CEO Delegation, LinkedIn & Automation SOP'));
  assert.ok(!nityaOverlay.includes('CTO GitHub PR Policy'));
  assert.ok(!nityaOverlay.includes('Old Paused Rule'));

  const ctoOverlay = buildAgentSystemOverlay('cto', state.profiles, state.docs);
  assert.ok(ctoOverlay.includes('CTO GitHub PR Policy'));
  assert.ok(ctoOverlay.includes('Master Growth & Marketing Playbook (1950–2030 · All Sectors)'));
  assert.ok(!ctoOverlay.includes('Nitya CEO Delegation, LinkedIn & Automation SOP'));
});

test('parseUploadedInstructionFile validates allowed extensions, strips control chars, and formats JSON', () => {
  const badExt = parseUploadedInstructionFile('playbook.exe', 'binary');
  assert.equal(badExt.ok, false);

  const emptyFile = parseUploadedInstructionFile('sop.txt', '   \u0000  ');
  assert.equal(emptyFile.ok, false);

  const md = parseUploadedInstructionFile('bizmeals_kitchen_sop.md', 'Step 1: Check temperature\x07\nStep 2: Seal box');
  assert.equal(md.ok, true);
  assert.equal(md.title, 'bizmeals kitchen sop');
  assert.equal(md.content, 'Step 1: Check temperature\nStep 2: Seal box');

  const json = parseUploadedInstructionFile('strategy.json', '{"goal":"100 daily lunches"}');
  assert.equal(json.ok, true);
  assert.ok(json.content?.includes('"goal": "100 daily lunches"'));
});

test('normalizeExecutiveTeamState recovers safely from malformed stored payloads', () => {
  const normalized = normalizeExecutiveTeamState({
    personaVersion: 3,
    activeAgentId: 'invalid_id',
    autoSpeak: true,
    profiles: [{ id: 'nitya', name: 'Nitya Founder Partner', voiceName: 'InvalidVoice' }],
    docs: [{ title: 'Custom Rule', content: 'Be joyful', targetAgentId: 'nitya', category: 'learning' }],
  });

  assert.equal(normalized.activeAgentId, 'nitya');
  assert.equal(normalized.autoSpeak, true);
  assert.equal(normalized.profiles.length, 6);
  const nitya = normalized.profiles.find((p) => p.id === 'nitya')!;
  assert.equal(nitya.name, 'Nitya Founder Partner');
  assert.equal(nitya.voiceName, 'Kore'); // fallback to valid default
  assert.equal(normalized.docs.length, 1);
});

test('buildBizMealsStartupBlueprint builds Master + 5 Sub-Projects + 10 Tasks and is idempotent on re-run', () => {
  const ws = createInitialSeedWorkspace('admin_1');
  const first = buildBizMealsStartupBlueprint(ws, 'admin_1');

  assert.equal(first.projects.length, 6); // 1 master + 5 sub-projects
  assert.equal(first.tasks.length, 10);
  assert.equal(first.clients.length, 3);
  assert.equal(first.campaigns.length, 2);
  assert.equal(first.skippedExistingCount, 0);

  // Merge into workspace and run again — should skip duplicates cleanly
  const merged = {
    ...ws,
    projects: [...first.projects, ...ws.projects],
    tasks: [...first.tasks, ...ws.tasks],
    clients: [...first.clients, ...ws.clients],
    campaigns: [...first.campaigns, ...ws.campaigns],
  };
  const second = buildBizMealsStartupBlueprint(merged, 'admin_1');
  assert.equal(second.projects.length, 0);
  assert.equal(second.tasks.length, 0);
  assert.equal(second.clients.length, 0);
  assert.equal(second.campaigns.length, 0);
  assert.equal(second.skippedExistingCount, 6);
});
