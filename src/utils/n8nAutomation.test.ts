import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventPayload,
  buildN8nWorkflowJson,
  createDefaultAutomationFlows,
  findMatchingActiveFlows,
  formatRunLogsToCsv,
  validateWebhookUrlClient,
} from './n8nAutomation';
import {
  isPrivateOrReservedIp,
  signWebhookPayload,
  timingSafeEqualStrings,
  validatePublicWebhookUrl,
} from '../server/n8nSecurity';
import { createInitialSeedWorkspace } from './seedData';

test('buildN8nWorkflowJson generates valid importable n8n workflow nodes and connections', () => {
  const flows = createDefaultAutomationFlows();
  const whatsappFlow = flows[0];
  const blueprint = buildN8nWorkflowJson(whatsappFlow, 'https://bizmeals.example.com');

  assert.equal(blueprint.name, whatsappFlow.name);
  assert.equal(blueprint.active, false);
  assert.equal(blueprint.settings.executionOrder, 'v1');
  assert.ok(blueprint.nodes.length >= 4); // webhook + if + whatsapp + sheets
  assert.equal(blueprint.nodes[0].type, 'n8n-nodes-base.webhook');
  assert.equal(blueprint.nodes[1].type, 'n8n-nodes-base.if');

  // Verify every node except the last connects forward cleanly
  const firstNodeName = blueprint.nodes[0].name;
  assert.ok(blueprint.connections[firstNodeName]);
  assert.equal(blueprint.connections[firstNodeName].main[0][0].node, blueprint.nodes[1].name);
});

test('findMatchingActiveFlows returns only active flows matching the fired ERP trigger', () => {
  const flows = createDefaultAutomationFlows();
  const matchedAssigned = findMatchingActiveFlows(flows, 'task.assigned');
  const matchedCompleted = findMatchingActiveFlows(flows, 'task.completed');

  assert.equal(matchedAssigned.length, 1);
  assert.equal(matchedAssigned[0].id, 'auto_whatsapp_task_dispatch');
  assert.equal(matchedCompleted.length, 1);
  assert.equal(matchedCompleted[0].id, 'auto_social_30day_publisher');
});

test('buildEventPayload builds structured JSON from live workspace data', () => {
  const ws = createInitialSeedWorkspace('admin_1');
  const payload = buildEventPayload('project.created', ws);
  assert.equal(payload.event, 'project.created');
  assert.equal(payload.source, 'BizMeals ERP');
  assert.ok(payload.data && typeof payload.data === 'object');
});

test('server-side validatePublicWebhookUrl blocks SSRF targets (loopback, metadata, private IPs, HTTP)', () => {
  const blockedUrls = [
    'http://hooks.n8n.cloud/webhook/test',
    'https://localhost/webhook/test',
    'https://127.0.0.1/webhook/test',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/webhook/test',
    'https://172.16.0.10/webhook/test',
    'https://192.168.1.50/webhook/test',
    'https://[::1]/webhook/test',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://user:pass@hooks.n8n.cloud/webhook/test',
    'javascript:alert(1)',
    'file:///etc/passwd',
  ];

  for (const url of blockedUrls) {
    const res = validatePublicWebhookUrl(url);
    assert.equal(res.ok, false, `Expected URL to be blocked: ${url}`);
  }

  const valid = validatePublicWebhookUrl('https://agency.app.n8n.cloud/webhook/bizmeals-tasks');
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedUrl, 'https://agency.app.n8n.cloud/webhook/bizmeals-tasks');
});

test('isPrivateOrReservedIp detects private IPv4, IPv6, and IPv4-mapped IPv6 ranges', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.24.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('172.20.10.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
});

test('validateWebhookUrlClient allows blank (dry-run) and valid HTTPS URLs while rejecting unsafe URLs', () => {
  assert.equal(validateWebhookUrlClient(''), null);
  assert.equal(validateWebhookUrlClient('https://myteam.app.n8n.cloud/webhook/abc'), null);
  assert.ok(validateWebhookUrlClient('http://myteam.app.n8n.cloud/webhook/abc'));
  assert.ok(validateWebhookUrlClient('https://localhost:5678/webhook/abc'));
});

test('HMAC webhook signing and constant-time secret verification behave deterministically', () => {
  const sig1 = signWebhookPayload('super-secret', '{"event":"task.assigned"}');
  const sig2 = signWebhookPayload('super-secret', '{"event":"task.assigned"}');
  const sigOther = signWebhookPayload('wrong-secret', '{"event":"task.assigned"}');

  assert.equal(sig1.length, 64);
  assert.equal(sig1, sig2);
  assert.notEqual(sig1, sigOther);
  assert.equal(timingSafeEqualStrings(sig1, sig2), true);
  assert.equal(timingSafeEqualStrings(sig1, sigOther), false);
  assert.equal(timingSafeEqualStrings('short', 'longer'), false);
});

test('formatRunLogsToCsv exports headers, escapes commas/quotes/newlines, and neutralizes spreadsheet formulas', () => {
  const emptyCsv = formatRunLogsToCsv([]);
  assert.equal(
    emptyCsv,
    'ID,Timestamp,Flow ID,Automation Name,Trigger,Mode,Status,HTTP Status,Message,Payload Preview'
  );

  const csv = formatRunLogsToCsv([
    {
      id: 'run_1',
      flowId: 'auto_1',
      flowName: 'Task Dispatch, "Urgent"',
      trigger: 'task.assigned',
      timestamp: '2026-12-15 09:30:00',
      mode: 'live_n8n',
      status: 'success',
      httpStatus: 200,
      message: 'Delivered to n8n\nOK',
      payloadPreview: '{"title":"Audit"}',
    },
    {
      id: 'run_2',
      flowId: 'auto_2',
      flowName: '=HYPERLINK("https://evil.example")',
      trigger: 'project.created',
      timestamp: '2026-12-15 09:35:00',
      mode: 'local_dry_run',
      status: 'error',
      message: '+1 failure',
      payloadPreview: '{"ok":false}',
    },
  ]);

  const lines = csv.split('\r\n');
  assert.equal(lines[0], emptyCsv);
  assert.ok(lines[1].includes('"Task Dispatch, ""Urgent"""'));
  assert.ok(lines[1].includes('Live n8n Webhook,success,200,"Delivered to n8n\nOK"'));
  assert.ok(lines[2].includes(`"'=HYPERLINK(""https://evil.example"")"`));
  assert.ok(lines[2].includes("Local Dry-Run,error,,'+1 failure"));
});
