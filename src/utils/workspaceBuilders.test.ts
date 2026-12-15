import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarEventPayloadsFromProject,
  buildExecutiveDeckSlides,
  buildMarketingCampaignBriefDocContent,
  buildProjectCharterDocContent,
  buildRfc2822EmailRaw,
  classifyDriveFile,
  computeErpMarketingReadiness,
  extractGoogleDocId,
  validateEmailDraftInput,
} from './workspaceBuilders';
import { createInitialSeedWorkspace } from './seedData';

test('computeErpMarketingReadiness derives real portfolio and marketing economics', () => {
  const ws = createInitialSeedWorkspace('demo_admin');
  const readiness = computeErpMarketingReadiness(ws, '2026-12-15');
  assert.equal(readiness.totalProjects, 3);
  assert.equal(readiness.activeProjects, 2);
  assert.equal(readiness.activeCampaigns, 2);
  assert.equal(readiness.totalCampaignLeads, 76);
  assert.equal(readiness.totalCampaignBudget, 6650);
  assert.equal(readiness.blendedCostPerLead, Math.round(6650 / 76));
  assert.equal(readiness.overdueMilestones, 1);
  assert.equal(readiness.retainerMonthlyValue, 11000);
});

test('buildProjectCharterDocContent includes milestones, SOPs, and linked tasks', () => {
  const ws = createInitialSeedWorkspace('demo_admin');
  const doc = buildProjectCharterDocContent(ws.projects[0], ws.tasks, 'OpsPulse ERP', 'USD');
  assert.match(doc.title, /MetroMart Retail Signage/);
  assert.match(doc.body, /MILESTONE TIMELINE/);
  assert.match(doc.body, /STANDARD OPERATING PROCEDURE/);
  assert.match(doc.body, /Store #4 signage audit/);
});

test('buildMarketingCampaignBriefDocContent computes blended CPL and lists pipeline accounts', () => {
  const ws = createInitialSeedWorkspace('demo_admin');
  const brief = buildMarketingCampaignBriefDocContent(
    ws.campaigns[0],
    ws.clients,
    'OpsPulse ERP',
    'USD'
  );
  assert.match(brief.title, /Q4 B2B Founder LinkedIn Outbound/);
  assert.match(brief.body, /Northstar Logistics/);
  assert.match(brief.body, /Blended CPL/);
});

test('buildExecutiveDeckSlides builds 4 slides for project, marketing, and board archetypes', () => {
  const ws = createInitialSeedWorkspace('demo_admin');
  const projDeck = buildExecutiveDeckSlides('project_review', {
    workspace: ws,
    project: ws.projects[0],
    businessName: 'OpsPulse ERP',
    currencyCode: 'USD',
  });
  assert.equal(projDeck.slides.length, 4);

  const mktDeck = buildExecutiveDeckSlides('marketing_pitch', {
    workspace: ws,
    campaign: ws.campaigns[0],
    businessName: 'OpsPulse ERP',
    currencyCode: 'USD',
  });
  assert.equal(mktDeck.slides.length, 4);

  const boardDeck = buildExecutiveDeckSlides('executive_board', {
    workspace: ws,
    businessName: 'OpsPulse ERP',
    currencyCode: 'USD',
  });
  assert.equal(boardDeck.slides.length, 4);
});

test('buildCalendarEventPayloadsFromProject emits open milestones with exclusive next-day endDate', () => {
  const ws = createInitialSeedWorkspace('demo_admin');
  const events = buildCalendarEventPayloadsFromProject(ws.projects[0], 'OpsPulse ERP');
  // MetroMart has 2 open milestones out of 4
  assert.equal(events.length, 2);
  assert.equal(events[0].startDate, '2026-12-16');
  assert.equal(events[0].endDate, '2026-12-17');
  assert.equal(events[1].startDate, '2026-12-22');
  assert.equal(events[1].endDate, '2026-12-23');
});

test('validateEmailDraftInput and buildRfc2822EmailRaw validate and encode base64url cleanly', () => {
  assert.equal(
    validateEmailDraftInput({ to: 'bad-email', subject: 'Hi', body: 'Hello world' }).ok,
    false
  );
  assert.equal(
    validateEmailDraftInput({ to: 'claire@northstar.com', subject: 'Q4 Update', body: 'Hello team!' })
      .ok,
    true
  );

  const raw = buildRfc2822EmailRaw({
    to: 'claire@northstar.com',
    subject: 'Q4 Delivery Update',
    body: 'Hello Claire,\nAll milestones are on track.',
  });
  assert.equal(/[+/=]/.test(raw), false);
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decoded, /To: claire@northstar\.com/);
  assert.match(decoded, /Subject: Q4 Delivery Update/);
});

test('classifyDriveFile and extractGoogleDocId parse Google Workspace formats accurately', () => {
  assert.equal(classifyDriveFile('application/vnd.google-apps.presentation').label, 'Google Slides');
  assert.equal(classifyDriveFile('application/vnd.google-apps.document').label, 'Google Doc');
  assert.equal(classifyDriveFile('application/vnd.google-apps.folder').category, 'folder');
  assert.equal(
    extractGoogleDocId('https://docs.google.com/document/d/1abcXYZ_99/edit'),
    '1abcXYZ_99'
  );
});
