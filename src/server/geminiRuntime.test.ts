import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildModelAttemptPlan,
  extractReadableError,
  resolveGeminiConfig,
} from './geminiRuntime';

test('resolveGeminiConfig detects Vertex AI Express Mode for AQ.* keys and standard mode for AIza* keys', () => {
  assert.equal(resolveGeminiConfig({ GEMINI_API_KEY: '' }), null);
  assert.equal(resolveGeminiConfig({ GEMINI_API_KEY: 'MY_GEMINI_API_KEY' }), null);

  const std = resolveGeminiConfig({ GEMINI_API_KEY: 'AIzaSyFakeStandardTestKey123456' });
  assert.deepEqual(std, {
    apiKey: 'AIzaSyFakeStandardTestKey123456',
    useVertexAi: false,
  });

  const vertex = resolveGeminiConfig({ GEMINI_API_KEY: 'AQ.FakeExpressModeTestKey123456' });
  assert.deepEqual(vertex, {
    apiKey: 'AQ.FakeExpressModeTestKey123456',
    useVertexAi: true,
  });

  const googleFallback = resolveGeminiConfig({
    GOOGLE_API_KEY: 'AQ.FallbackEnvKey123456',
  });
  assert.deepEqual(googleFallback, {
    apiKey: 'AQ.FallbackEnvKey123456',
    useVertexAi: true,
  });
});

test('buildModelAttemptPlan prioritizes gemini-2.5-flash on Vertex Express and gemini-3.5-flash-lite / gemini-4-hydrogen on AI Studio', () => {
  const studioPlan = buildModelAttemptPlan(false);
  assert.equal(studioPlan[0].model, 'gemini-3.5-flash-lite');
  assert.ok(studioPlan.some((a) => a.model === 'gemini-4-hydrogen'));
  assert.ok(studioPlan.some((a) => a.model === 'gemini-2.5-flash'));

  const vertexPlan = buildModelAttemptPlan(true);
  assert.equal(vertexPlan[0].model, 'gemini-2.5-flash');
  assert.ok(vertexPlan.some((a) => a.model === 'gemini-4-hydrogen'));
});

test('extractReadableError flags transient errors and 404 model unavailability cleanly', () => {
  const notFound = extractReadableError(
    new Error(JSON.stringify({ error: { code: 404, message: 'models/foo is not found' } }))
  );
  assert.equal(notFound.status, 404);
  assert.equal(notFound.isModelUnavailable, true);
  assert.equal(notFound.isTransient, false);

  const overloaded = extractReadableError(
    new Error(JSON.stringify({ error: { code: 503, message: 'Model overloaded due to high demand' } }))
  );
  assert.equal(overloaded.status, 503);
  assert.equal(overloaded.isTransient, true);
  assert.equal(overloaded.isModelUnavailable, false);

  const badKey = extractReadableError(
    new Error(JSON.stringify({ error: { code: 400, message: 'API key not valid.' } }))
  );
  assert.equal(badKey.status, 400);
  assert.equal(badKey.isTransient, false);
  assert.equal(badKey.isModelUnavailable, false);
});
