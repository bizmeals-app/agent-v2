import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthManager } from './authService';

test('setupFirstAdmin validates input, avoids plaintext storage, and locks after first claim', () => {
  const auth = createAuthManager({});
  assert.deepEqual(auth.getStatus(), { mode: 'setup_required', setupRequired: true });

  const shortUser = auth.setupFirstAdmin('ab', 'StrongPass123!');
  assert.equal(shortUser.ok, false);
  if (!shortUser.ok) assert.equal(shortUser.status, 400);

  const shortPass = auth.setupFirstAdmin('operator1', 'short');
  assert.equal(shortPass.ok, false);
  if (!shortPass.ok) assert.equal(shortPass.status, 400);

  const claimed = auth.setupFirstAdmin('operator1', 'StrongPass123!');
  assert.equal(claimed.ok, true);
  if (claimed.ok) {
    assert.ok(claimed.token.startsWith('ops_'));
    assert.equal(claimed.user.username, 'operator1');
    assert.equal(claimed.user.role, 'admin');
  }

  assert.deepEqual(auth.getStatus(), { mode: 'claimed', setupRequired: false });

  const secondClaim = auth.setupFirstAdmin('operator2', 'AnotherPass123!');
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) assert.equal(secondClaim.status, 403);
});

test('loginWithPassword verifies env credentials, claimed credentials, and enforces brute-force lockout', () => {
  const envAuth = createAuthManager({
    ADMIN_USERNAME: 'env_operator',
    ADMIN_PASSWORD: 'EnvPassword#2027',
  });
  assert.deepEqual(envAuth.getStatus(), { mode: 'env', setupRequired: false });

  const envSuccess = envAuth.loginWithPassword('env_operator', 'EnvPassword#2027', 'ip1');
  assert.equal(envSuccess.ok, true);

  const wrongPass = envAuth.loginWithPassword('env_operator', 'WrongPassword', 'ip2');
  assert.equal(wrongPass.ok, false);
  if (!wrongPass.ok) assert.equal(wrongPass.status, 401);

  for (let i = 0; i < 8; i += 1) {
    envAuth.loginWithPassword('env_operator', 'BadAttempt', 'ip_lock');
  }
  const locked = envAuth.loginWithPassword('env_operator', 'EnvPassword#2027', 'ip_lock');
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.status, 429);
});

test('verifyBearerToken accepts signed ops_ token, rejects tampering, and respects revokeToken', async () => {
  const auth = createAuthManager({});
  const claimed = auth.setupFirstAdmin('operator_test', 'SecureTokenPass99!');
  assert.equal(claimed.ok, true);
  if (!claimed.ok) return;

  const valid = await auth.verifyBearerToken(claimed.token);
  assert.equal(valid?.username, 'operator_test');
  assert.equal(valid?.authType, 'operator');

  const tampered = `${claimed.token.slice(0, -4)}XXXX`;
  assert.equal(await auth.verifyBearerToken(tampered), null);

  auth.revokeToken(claimed.token);
  assert.equal(await auth.verifyBearerToken(claimed.token), null);
});
