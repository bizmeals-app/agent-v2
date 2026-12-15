import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedWorkspace } from './seedData';
import { buildEmployeeWorkloadSummary } from './erpLogic';
import {
  buildBulkWhatsAppBatch,
  formatBroadcastDigestText,
  renderCustomBroadcastMessage,
  selectAudienceMemberIds,
  validateBroadcastConfig,
} from './whatsappBroadcast';

test('selectAudienceMemberIds filters open work, freelancers, field staff, and active non-admin team', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  const summaries = buildEmployeeWorkloadSummary(ws.teamMembers, ws.tasks);

  const openWorkIds = selectAudienceMemberIds(summaries, 'open_work');
  assert.ok(openWorkIds.length >= 2, 'Expected multiple team members with open work');
  for (const uid of openWorkIds) {
    const match = summaries.find((s) => s.member.userId === uid);
    assert.ok(match && match.activeTasks.length + match.submittedTasks.length > 0);
  }

  const freelancerIds = selectAudienceMemberIds(summaries, 'freelancers');
  assert.ok(freelancerIds.length >= 1, 'Expected freelancers/part-timers preset to match');

  const fieldIds = selectAudienceMemberIds(summaries, 'field_staff');
  assert.ok(fieldIds.length >= 1, 'Expected field staff preset to match');

  const allNonAdminIds = selectAudienceMemberIds(summaries, 'all_active');
  assert.ok(
    allNonAdminIds.every((uid) => {
      const m = ws.teamMembers.find((member) => member.userId === uid);
      return m && m.role !== 'admin';
    }),
    'all_active preset should exclude admin accounts'
  );
});

test('buildBulkWhatsAppBatch generates personalized daily briefs and valid wa.me links', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  const summaries = buildEmployeeWorkloadSummary(ws.teamMembers, ws.tasks);
  const selectedIds = selectAudienceMemberIds(summaries, 'open_work');

  const batch = buildBulkWhatsAppBatch(ws.teamMembers, selectedIds, ws.tasks, {
    mode: 'daily_brief',
    customMessage: '',
    includeTaskList: true,
    dateLabel: '2026-12-15',
    waOptions: {
      businessName: 'OpsPulse Studio',
      greeting: 'Good morning {name}, daily priorities for {date}:',
    },
  });

  assert.equal(batch.length, selectedIds.length);
  for (const item of batch) {
    assert.ok(item.message.includes(item.fullName));
    assert.ok(item.message.includes('2026-12-15'));
    assert.ok(item.whatsappUrl.startsWith('https://wa.me/'));
    assert.equal(item.hasValidPhone, true);
    assert.ok(item.openTaskCount > 0);
  }
});

test('renderCustomBroadcastMessage interpolates variables and optionally appends open task list', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  const member = ws.teamMembers.find((m) => m.role === 'freelancer') || ws.teamMembers[1];
  const memberTasks = ws.tasks.filter((t) => t.assigneeId === member.userId);
  const openCount = memberTasks.filter((t) => t.status !== 'completed').length;

  const withTasks = renderCustomBroadcastMessage(
    'Hi {name}, quick {date} check-in from {business}. You have {open_count} active item(s).',
    member,
    memberTasks,
    '2026-12-15',
    true,
    { businessName: 'OpsPulse Agency' }
  );

  assert.ok(withTasks.includes(member.fullName));
  assert.ok(withTasks.includes('OpsPulse Agency'));
  assert.ok(withTasks.includes(String(openCount)));
  assert.ok(withTasks.includes('Your Active Deliverables:') || withTasks.includes('Active Deliverables:'));

  const withoutTasks = renderCustomBroadcastMessage(
    'Team standup at 5 PM, {name}!',
    member,
    memberTasks,
    '2026-12-15',
    false
  );
  assert.equal(withoutTasks, `Team standup at 5 PM, ${member.fullName}!`);
});

test('validateBroadcastConfig rejects empty recipient list or too-short custom message', () => {
  assert.ok(validateBroadcastConfig([], 'daily_brief', ''));
  assert.equal(validateBroadcastConfig(['u1'], 'daily_brief', ''), null);
  assert.ok(validateBroadcastConfig(['u1'], 'custom_announcement', 'Hi'));
  assert.equal(
    validateBroadcastConfig(['u1', 'u2'], 'custom_announcement', 'Please send your EOD progress!'),
    null
  );
});

test('formatBroadcastDigestText combines personalized recipient messages cleanly', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  const targetIds = ws.teamMembers.slice(1, 3).map((m) => m.userId);
  const batch = buildBulkWhatsAppBatch(ws.teamMembers, targetIds, ws.tasks, {
    mode: 'followup_nudge',
    customMessage: '',
    includeTaskList: false,
    dateLabel: '2026-12-15',
  });

  const digest = formatBroadcastDigestText(batch, '2026-12-15');
  assert.ok(digest.includes('[1/2]'));
  assert.ok(digest.includes('[2/2]'));
  assert.ok(digest.includes(batch[0].fullName));
  assert.ok(digest.includes(batch[1].fullName));
});
