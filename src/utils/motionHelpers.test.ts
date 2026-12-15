import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFilterTransitionKey, getStaggerClass } from './motionHelpers';

test('getStaggerClass clamps negative, NaN, and large indices safely', () => {
  assert.equal(getStaggerClass(-3), 'erp-stagger-0');
  assert.equal(getStaggerClass(0), 'erp-stagger-0');
  assert.equal(getStaggerClass(Number.NaN), 'erp-stagger-0');
  assert.equal(getStaggerClass(3), 'erp-stagger-3');
  assert.equal(getStaggerClass(25), 'erp-stagger-8');
  assert.equal(getStaggerClass(6, 4), 'erp-stagger-4');
});

test('buildFilterTransitionKey changes when scope or matched IDs change', () => {
  const k1 = buildFilterTransitionKey('all', ['p1', 'p2', 'p3']);
  const k2 = buildFilterTransitionKey('active', ['p1', 'p2']);
  const k3 = buildFilterTransitionKey('active', ['p1', 'p2']);
  const kEmpty = buildFilterTransitionKey('completed', []);

  assert.notEqual(k1, k2);
  assert.equal(k2, k3);
  assert.equal(kEmpty, 'completed::empty');
});

test('buildFilterTransitionKey normalizes scope whitespace and case', () => {
  assert.equal(
    buildFilterTransitionKey('  Active ', ['a1']),
    buildFilterTransitionKey('active', ['a1'])
  );
  assert.equal(buildFilterTransitionKey('   ', []), 'default::empty');
});
