import assert from 'node:assert/strict';
import test from 'node:test';
import { DailyTaskItem, ProjectItem } from '../types';
import {
  appendPortalLinkToClientSummary,
  buildClientPortalSnapshot,
  buildClientPortalUrl,
  computeExpiryIso,
  evaluatePortalAccess,
  generateSecurePortalToken,
  isValidPortalTokenFormat,
  maskAccessToken,
  sanitizeExternalUrl,
} from './clientPortalLogic';

const sampleProject: ProjectItem = {
  id: 'proj_alpha_01',
  name: 'Q3 Retail Flagship Launch',
  clientName: 'Apex Retail Group',
  category: 'client_delivery',
  status: 'active',
  leadName: 'Aarav Sharma',
  budget: 48500,
  deadline: '2026-10-30',
  description: 'Full store rollout and brand signage execution across 6 metro locations.',
  ownerId: 'usr_admin_01',
  assignedUserIds: ['usr_rahul_03', 'usr_priya_04'],
  sopSteps: [
    { id: 's1', title: 'Site survey', ownerRole: 'field_staff', completed: true },
    { id: 's2', title: 'Signage QA', ownerRole: 'ops_manager', completed: false },
  ],
  milestones: [
    {
      id: 'ms_2',
      title: 'Store #4-#6 Installation',
      dueDate: '2026-10-20',
      status: 'in_progress',
      ownerName: 'Rahul Verma',
      notes: 'Electrical conduits verified.',
    },
    {
      id: 'ms_1',
      title: 'Design Freeze & Prototyping',
      dueDate: '2026-10-05',
      status: 'completed',
      ownerName: 'Priya Nair',
      notes: 'Approved by client VP.',
    },
  ],
};

const sampleTasks: DailyTaskItem[] = [
  {
    id: 'task_1',
    title: 'Finalize Store #1 Signage Proof',
    projectId: 'proj_alpha_01',
    projectName: 'Q3 Retail Flagship Launch',
    assigneeId: 'usr_rahul_03',
    assigneeName: 'Rahul Verma',
    assigneePhone: '+15550109999',
    priority: 'high',
    status: 'completed',
    dueDate: '2026-10-06',
    workNotes: 'INTERNAL SECRET: Vendor margin was 38%',
    completionNotes: 'Installed and illuminated on schedule.',
    deliverableUrl: 'https://drive.google.com/file/d/proof-123/view',
    completedBy: 'Rahul Verma',
    completedAt: '2026-10-05',
    ownerId: 'usr_admin_01',
  },
  {
    id: 'task_2',
    title: 'Malicious URL Test Task',
    projectId: 'proj_alpha_01',
    projectName: 'Q3 Retail Flagship Launch',
    assigneeId: 'usr_priya_04',
    assigneeName: 'Priya Nair',
    assigneePhone: '+15550108888',
    priority: 'medium',
    status: 'completed',
    dueDate: '2026-10-08',
    workNotes: 'Internal pricing note',
    deliverableUrl: 'javascript:alert(1)',
    completedBy: 'Priya Nair',
    completedAt: '2026-10-07',
    ownerId: 'usr_admin_01',
  },
  {
    id: 'task_other',
    title: 'Unrelated Project Task',
    projectId: 'proj_other_99',
    projectName: 'Other Project',
    assigneeId: 'usr_rahul_03',
    assigneeName: 'Rahul Verma',
    assigneePhone: '+15550109999',
    priority: 'low',
    status: 'completed',
    dueDate: '2026-10-08',
    workNotes: 'Should not leak',
    ownerId: 'usr_admin_01',
  },
];

test('generateSecurePortalToken produces high-entropy URL-safe cpr_ tokens', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const token = generateSecurePortalToken();
    assert.equal(isValidPortalTokenFormat(token), true);
    assert.equal(token.startsWith('cpr_'), true);
    assert.equal(token.length, 36);
    seen.add(token);
  }
  assert.equal(seen.size, 60);
});

test('maskAccessToken hides middle entropy while keeping prefix and suffix', () => {
  const token = 'cpr_AbCdEfGhIjKlMnOpQrStUvWxYz123456';
  assert.equal(maskAccessToken(token), 'cpr_••••••••••••3456');
});

test('buildClientPortalUrl constructs clean shareable query URL', () => {
  const url = buildClientPortalUrl('cpr_AbCdEfGhIjKlMnOpQrStUvWxYz123456', 'https://app.example.com/', '/workspace');
  assert.equal(url, 'https://app.example.com/workspace?clientPortal=cpr_AbCdEfGhIjKlMnOpQrStUvWxYz123456');
});

test('computeExpiryIso computes exact expiry offsets and supports no-expiry', () => {
  const base = new Date('2026-10-01T12:00:00.000Z');
  assert.equal(computeExpiryIso(7, base), '2026-10-08T12:00:00.000Z');
  assert.equal(computeExpiryIso(30, base), '2026-10-31T12:00:00.000Z');
  assert.equal(computeExpiryIso(null, base), undefined);
});

test('evaluatePortalAccess enforces active, revoked, expired, and invalid states', () => {
  const token = generateSecurePortalToken();
  const baseNow = new Date('2026-10-15T12:00:00.000Z');
  const snapshot = buildClientPortalSnapshot({
    project: sampleProject,
    tasks: sampleTasks,
    businessName: 'OpsPulse ERP',
    token,
    ownerId: 'usr_admin_01',
    showTeamNames: true,
    expiresAtIso: '2026-10-20T12:00:00.000Z',
    nowIso: baseNow.toISOString(),
  });

  assert.deepEqual(evaluatePortalAccess(snapshot, baseNow), {
    allowed: true,
    status: 'active',
  });

  const expiredCheck = evaluatePortalAccess(snapshot, new Date('2026-10-21T00:00:00.000Z'));
  assert.equal(expiredCheck.allowed, false);
  assert.equal(expiredCheck.status, 'expired');

  const revokedCheck = evaluatePortalAccess({ ...snapshot, active: false }, baseNow);
  assert.equal(revokedCheck.allowed, false);
  assert.equal(revokedCheck.status, 'revoked');

  const missingCheck = evaluatePortalAccess(null, baseNow);
  assert.equal(missingCheck.allowed, false);
  assert.equal(missingCheck.status, 'invalid');
});

test('buildClientPortalSnapshot strips internal budgets, phones, workNotes, and unsafe URLs', () => {
  const token = generateSecurePortalToken();
  const snapshot = buildClientPortalSnapshot({
    project: sampleProject,
    tasks: sampleTasks,
    businessName: 'OpsPulse ERP',
    token,
    ownerId: 'usr_admin_01',
    showTeamNames: false,
    nowIso: '2026-10-10T10:00:00.000Z',
  });

  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('48500'), false);
  assert.equal(serialized.includes('15550109999'), false);
  assert.equal(serialized.includes('INTERNAL SECRET'), false);
  assert.equal(serialized.includes('usr_rahul_03'), false);
  assert.equal(serialized.includes('javascript:'), false);
  assert.equal(serialized.includes('Unrelated Project Task'), false);

  // Milestones sorted chronologically and team owner names stripped when showTeamNames is false
  assert.equal(snapshot.milestones[0].id, 'ms_1');
  assert.equal(snapshot.milestones[1].id, 'ms_2');
  assert.equal(snapshot.milestones[0].ownerName, undefined);

  // Completed deliverables exclude other projects and drop unsafe deliverable URLs
  assert.equal(snapshot.completedDeliverables.length, 2);
  assert.equal(
    snapshot.completedDeliverables[0].deliverableUrl,
    'https://drive.google.com/file/d/proof-123/view'
  );
  assert.equal(snapshot.completedDeliverables[0].completedBy, undefined);
  assert.equal(snapshot.completedDeliverables[1].deliverableUrl, undefined);
  assert.equal(snapshot.sopCompleted, 1);
  assert.equal(snapshot.sopTotal, 2);
});

test('sanitizeExternalUrl only permits http and https schemes', () => {
  assert.equal(sanitizeExternalUrl('https://docs.google.com/doc/1'), 'https://docs.google.com/doc/1');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeExternalUrl('data:text/html,<h1>x</h1>'), undefined);
});

test('appendPortalLinkToClientSummary appends link cleanly when provided', () => {
  const base = 'Project update summary.';
  assert.equal(appendPortalLinkToClientSummary(base, null), base);
  assert.match(
    appendPortalLinkToClientSummary(base, 'https://app.example.com/?clientPortal=cpr_test'),
    /Live Real-Time Milestone Portal:\nhttps:\/\/app\.example\.com\/\?clientPortal=cpr_test/
  );
});
