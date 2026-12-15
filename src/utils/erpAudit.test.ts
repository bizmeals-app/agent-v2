import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedWorkspace } from './seedData';
import { computeOperationalAlerts } from './erpAudit';

test('computeOperationalAlerts detects overdue tasks, overdue clients, undispatched work, and missing SOPs', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  ws.projects[0].sopSteps = [];

  const alerts = computeOperationalAlerts(ws, '2026-12-15');
  const ids = alerts.map((a) => a.id);

  assert.ok(ids.includes('overdue_tasks'), 'Should detect overdue tasks due before 2026-12-15');
  assert.ok(ids.includes('overdue_clients'), 'Should detect overdue client follow-ups');
  assert.ok(ids.includes('undispatched_whatsapp'), 'Should detect tasks without WhatsApp dispatch');
  assert.ok(ids.includes('missing_sops'), 'Should detect active project with 0 SOP steps');
});

test('computeOperationalAlerts returns empty list when workspace has no overdue or missing items', () => {
  const ws = createInitialSeedWorkspace('admin_uid');
  ws.tasks = ws.tasks.map((t) => ({
    ...t,
    dueDate: '2027-01-10',
    whatsappSentAt: 'Sent 09:00 AM',
  }));
  ws.clients = ws.clients.map((c) => ({
    ...c,
    nextFollowUp: '2027-01-10',
  }));

  const alerts = computeOperationalAlerts(ws, '2026-12-15');
  assert.equal(alerts.length, 0);
});
