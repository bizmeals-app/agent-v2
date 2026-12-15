import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmployeeWorkloadSummary,
  buildFollowUpNudgeMessage,
  buildProjectClientReport,
  buildWhatsAppDailyBrief,
  buildWhatsAppUrl,
  canAccessModule,
  completedTasksToMatrix,
  computeDashboardMetrics,
  createDefaultWorkspaceSettings,
  formatCurrency,
  isModuleVisibleInNav,
  matrixToCsv,
  normalizeWorkspaceSettings,
  parseClientsFromMatrix,
  sanitizePhoneForWhatsApp,
  searchWorkspaceItems,
  serializeDatasetToMatrix,
  validateCandidateOnboarding,
  validateFinishSubmission,
} from './erpLogic';
import { createInitialSeedWorkspace } from './seedData';

test('computeDashboardMetrics calculates accurate ERP KPIs', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const metrics = computeDashboardMetrics(seed);

  assert.equal(metrics.totalProjects, 3);
  assert.equal(metrics.activeProjects, 3);
  assert.equal(metrics.completedTasks, 2);
  assert.equal(metrics.pendingTasks, 3);
  assert.equal(metrics.taskCompletionRate, 40);
  assert.equal(metrics.sopTotalSteps, 9);
  assert.equal(metrics.sopCompletedSteps, 4);
  assert.equal(metrics.sopComplianceRate, 44);
  assert.equal(metrics.retainerMonthlyRevenue, 11000);
  assert.equal(metrics.activePipelineValue, 22500);
  assert.equal(metrics.freelancerCount, 2);
  assert.equal(metrics.totalMarketingLeads, 76);
});

test('WhatsApp daily brief includes guidance/links and generates clean wa.me URL', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const priyaTasks = seed.tasks.filter((t) => t.assigneeId === 'usr_priya_02');
  const message = buildWhatsAppDailyBrief('Priya Nair', priyaTasks, '2026-12-08');

  assert.match(message, /Priya Nair/);
  assert.match(message, /\[HIGH\] Deliver 4 LinkedIn carousel variations/);
  assert.match(message, /Guidance:/);
  assert.match(message, /https:\/\/figma\.com\/file\/northstar-brand-kit/);
  assert.doesNotMatch(message, /Draft onboarding welcome pack/);

  const phone = sanitizePhoneForWhatsApp('+91 98765-43210');
  assert.equal(phone, '919876543210');

  const url = buildWhatsAppUrl('+91 98765-43210', message);
  assert.ok(url.startsWith('https://wa.me/919876543210?text='));
});

test('Employee workload grouping and follow-up nudge messages work accurately', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const summaries = buildEmployeeWorkloadSummary(seed.teamMembers, seed.tasks);
  const rahul = summaries.find((s) => s.member.userId === 'usr_rahul_03');
  const priya = summaries.find((s) => s.member.userId === 'usr_priya_02');

  assert.ok(rahul);
  assert.equal(rahul.activeTasks.length, 1);
  assert.equal(rahul.completedTasks.length, 1);
  assert.equal(rahul.availability, 'active');

  assert.ok(priya);
  assert.equal(priya.needsFollowUp, true);

  const nudge = buildFollowUpNudgeMessage('Priya Nair', priya.activeTasks);
  assert.match(nudge, /Deliver 4 LinkedIn carousel variations/);
});

test('validateFinishSubmission enforces completion notes and valid proof URL', () => {
  const bad = validateFinishSubmission('ok', 'ftp://invalid-url');
  assert.ok(bad.completionNotes);
  assert.ok(bad.deliverableUrl);

  const good = validateFinishSubmission(
    'Uploaded final 4 carousel slides and client approved.',
    'https://drive.google.com/file/d/final'
  );
  assert.equal(Object.keys(good).length, 0);
});

test('buildProjectClientReport computes completion %, attribution, and client summary', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const metroMart = seed.projects[0];
  const reportClientFacing = buildProjectClientReport(metroMart, seed.tasks, false);
  const reportInternal = buildProjectClientReport(metroMart, seed.tasks, true);

  assert.equal(reportClientFacing.totalTasks, 3);
  assert.equal(reportClientFacing.completedTasks.length, 1);
  assert.equal(reportClientFacing.completionPercent, 33);
  assert.doesNotMatch(reportClientFacing.clientSummaryText, /Handled by: Rahul Verma/);
  assert.match(reportInternal.clientSummaryText, /Handled by: Rahul Verma/);
});

test('Role-based module permissions isolate Admin, Managers, and Employees', () => {
  assert.equal(canAccessModule('admin', 'hr'), true);
  assert.equal(canAccessModule('admin', 'clients'), true);
  assert.equal(canAccessModule('hr_manager', 'hr'), true);
  assert.equal(canAccessModule('hr_manager', 'clients'), false);
  assert.equal(canAccessModule('marketing_manager', 'clients'), true);
  assert.equal(canAccessModule('marketing_manager', 'hr'), false);
  assert.equal(canAccessModule('freelancer', 'overview'), false);
  assert.equal(canAccessModule('field_staff', 'projects'), false);
});

test('validateCandidateOnboarding rejects empty/invalid payloads and accepts valid ones', () => {
  const invalidErrors = validateCandidateOnboarding({
    fullName: 'A',
    email: 'not-an-email',
    whatsappPhone: '123',
    skills: '',
    rateLabel: '',
    linkedinOrPortfolio: '',
  });
  assert.ok(invalidErrors.fullName);
  assert.ok(invalidErrors.email);
  assert.ok(invalidErrors.whatsappPhone);

  const validErrors = validateCandidateOnboarding({
    fullName: 'Kiran Patel',
    email: 'kiran@freelance.dev',
    whatsappPhone: '+91 99887 76655',
    skills: 'Field Installation, Safety QA',
    rateLabel: '$120 / day',
    linkedinOrPortfolio: 'https://linkedin.com/in/kiran-patel',
  });
  assert.equal(Object.keys(validErrors).length, 0);
});

test('Google Sheets 2D matrix serialization and LinkedIn client import round-trip cleanly', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const matrix = serializeDatasetToMatrix('clients', seed);
  assert.equal(matrix.length, 5);
  assert.equal(matrix[0][1], 'Contact Name');

  const imported = parseClientsFromMatrix(matrix, 'admin_1');
  assert.equal(imported.length, 4);
  assert.equal(imported[0].name, 'Claire Henderson');
  assert.equal(imported[0].stage, 'retainer');
  assert.equal(imported[0].monthlyValue, 4800);

  const csv = matrixToCsv([
    ['Name', 'Notes'],
    ['Claire', 'Hello, "world"'],
  ]);
  assert.equal(csv, 'Name,Notes\nClaire,"Hello, ""world"""');
});

test('Workspace settings normalize safely and control Focused vs Full navigation mode', () => {
  const settings = normalizeWorkspaceSettings({
    businessName: 'Apex Creative Studio',
    currencyCode: 'INR',
    workspaceMode: 'focused',
    visibleModules: [],
  });
  assert.equal(settings.businessName, 'Apex Creative Studio');
  assert.equal(settings.currencyCode, 'INR');
  // Core modules stay protected from accidental lockout
  assert.equal(isModuleVisibleInNav('admin', 'overview', settings), true);
  assert.equal(isModuleVisibleInNav('admin', 'daily_work', settings), true);
  assert.equal(isModuleVisibleInNav('admin', 'settings', settings), true);
  assert.equal(isModuleVisibleInNav('admin', 'clients', settings), true);
  // Focused mode hides extra modules cleanly
  assert.equal(isModuleVisibleInNav('admin', 'sheets', settings), false);
  assert.equal(isModuleVisibleInNav('admin', 'ai', settings), false);
});

test('formatCurrency supports multi-currency formatting and custom WhatsApp template injection', () => {
  assert.match(formatCurrency(18500, 'USD'), /\$18,500/);
  assert.match(formatCurrency(18500, 'INR'), /₹18,500/);
  assert.match(formatCurrency(18500, 'GBP'), /£18,500/);

  const seed = createInitialSeedWorkspace('admin_1');
  const priyaTasks = seed.tasks.filter((t) => t.assigneeId === 'usr_priya_02');
  const msg = buildWhatsAppDailyBrief('Priya Nair', priyaTasks, '2026-12-11', {
    businessName: 'Apex Studio',
    greeting: 'Good morning {name} — {business} brief ({date}):',
    footer: 'Reply DONE once uploaded!',
  });
  assert.match(msg, /Good morning Priya Nair — Apex Studio brief \(2026-12-11\):/);
  assert.match(msg, /Reply DONE once uploaded!/);
});

test('Global workspace search and completed work CSV export return accurate records', () => {
  const seed = createInitialSeedWorkspace('admin_1');
  const hits = searchWorkspaceItems(seed, 'MetroMart');
  assert.ok(hits.some((h) => h.type === 'project'));
  assert.ok(hits.some((h) => h.type === 'task'));
  assert.ok(hits.some((h) => h.type === 'client'));

  const completedMatrix = completedTasksToMatrix(seed.tasks);
  assert.equal(completedMatrix[0][0], 'Task ID');
  assert.equal(completedMatrix.length, 3); // header + 2 completed seed tasks
  assert.ok(createDefaultWorkspaceSettings().workTemplates.length >= 3);
});
