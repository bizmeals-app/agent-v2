import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpeakingAgentId } from './speakingAgent';

test('returns null when nothing is speaking', () => {
  assert.equal(resolveSpeakingAgentId(null, [], 'nitya'), null);
  assert.equal(resolveSpeakingAgentId(undefined, [], 'nitya'), null);
  assert.equal(resolveSpeakingAgentId('', [], 'nitya'), null);
});

test('resolves agent ID from sample voice preview IDs', () => {
  assert.equal(resolveSpeakingAgentId('sample_nitya', [], 'arjun'), 'nitya');
  assert.equal(resolveSpeakingAgentId('sample_arjun', [], 'nitya'), 'arjun');
  assert.equal(resolveSpeakingAgentId('sample_', [], 'nitya'), null);
});

test('resolves agent ID from matching chat message', () => {
  const msgs = [
    { id: 'msg-1', agentId: 'nitya' },
    { id: 'msg-2', agentId: 'kabir' },
    { id: 'msg-3' },
  ];
  assert.equal(resolveSpeakingAgentId('msg-2', msgs, 'nitya'), 'kabir');
  assert.equal(resolveSpeakingAgentId('msg-3', msgs, 'meera'), 'meera');
});

test('falls back cleanly when speaking message ID is not in current list', () => {
  assert.equal(resolveSpeakingAgentId('msg-other', [], 'nitya'), 'nitya');
  assert.equal(resolveSpeakingAgentId('msg-other', [], null), null);
});
