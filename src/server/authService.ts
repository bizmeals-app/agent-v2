import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0811767138';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32);

interface StoredPasswordRecord {
  username: string;
  salt: string;
  hashHex: string;
  createdAt: string;
}

export interface AuthenticatedPrincipal {
  username: string;
  role: 'admin';
  authType: 'operator' | 'firebase';
  email?: string;
}

export interface AuthStatusPayload {
  mode: 'env' | 'claimed' | 'setup_required';
  setupRequired: boolean;
}

export interface AuthManager {
  getStatus: () => AuthStatusPayload;
  setupFirstAdmin: (
    username: string,
    password: string
  ) => { ok: true; token: string; user: AuthenticatedPrincipal } | { ok: false; status: number; error: string };
  loginWithPassword: (
    username: string,
    password: string,
    clientKey?: string
  ) => { ok: true; token: string; user: AuthenticatedPrincipal } | { ok: false; status: number; error: string };
  revokeToken: (token: string) => void;
  verifyBearerToken: (token: string) => Promise<AuthenticatedPrincipal | null>;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}

function getSigningKey(): string | Buffer {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  return envSecret || EPHEMERAL_SIGNING_KEY;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hashHex: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hashHex: derived.toString('hex') };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signOperatorToken(username: string): string {
  const payload = {
    jti: crypto.randomBytes(12).toString('hex'),
    sub: username,
    role: 'admin' as const,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload, 'utf8')
    .digest('base64url');
  return `ops_${encodedPayload}.${sig}`;
}

function verifyOperatorToken(
  token: string,
  revokedTokens: Set<string>
): AuthenticatedPrincipal | null {
  if (!token.startsWith('ops_') || revokedTokens.has(token)) {
    return null;
  }
  const raw = token.slice(4);
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload, 'utf8')
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub.trim() ||
      parsed.role !== 'admin' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      username: parsed.sub,
      role: 'admin',
      authType: 'operator',
    };
  } catch {
    return null;
  }
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to load Google auth certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 3600_000) : 300_000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

async function verifyFirebaseIdToken(idToken: string): Promise<AuthenticatedPrincipal | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleSecureTokenCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`, 'utf8');
    const validSig = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
    if (!validSig) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      email?: string;
      exp?: number;
      iat?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    return {
      username: payload.email || payload.sub,
      email: payload.email,
      role: 'admin',
      authType: 'firebase',
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string {
  const raw = String(req.get('authorization') || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) return '';
  return raw.slice(7).trim();
}

export function createAuthManager(
  envSource: Record<string, string | undefined> = process.env
): AuthManager {
  let claimedAdmin: StoredPasswordRecord | null = null;
  const revokedTokens = new Set<string>();
  const failedAttempts = new Map<string, { count: number; resetAt: number }>();

  const getEnvCredentials = () => {
    const password = (envSource.ADMIN_PASSWORD || '').trim();
    const username = (envSource.ADMIN_USERNAME || '').trim();
    if (!password) return null;
    return { username, password };
  };

  const getStatus = (): AuthStatusPayload => {
    if (getEnvCredentials()) {
      return { mode: 'env', setupRequired: false };
    }
    if (claimedAdmin) {
      return { mode: 'claimed', setupRequired: false };
    }
    return { mode: 'setup_required', setupRequired: true };
  };

  const recordFailure = (clientKey: string) => {
    const now = Date.now();
    const cur = failedAttempts.get(clientKey);
    if (!cur || now > cur.resetAt) {
      failedAttempts.set(clientKey, { count: 1, resetAt: now + 60_000 });
    } else {
      cur.count += 1;
    }
    if (failedAttempts.size > 200) {
      const oldest = failedAttempts.keys().next().value;
      if (oldest) failedAttempts.delete(oldest);
    }
  };

  const isRateLimited = (clientKey: string): boolean => {
    const cur = failedAttempts.get(clientKey);
    if (!cur) return false;
    if (Date.now() > cur.resetAt) {
      failedAttempts.delete(clientKey);
      return false;
    }
    return cur.count >= 8;
  };

  const setupFirstAdmin = (
    rawUsername: string,
    rawPassword: string
  ):
    | { ok: true; token: string; user: AuthenticatedPrincipal }
    | { ok: false; status: number; error: string } => {
    if (getEnvCredentials() || claimedAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'Operator account is already configured. Please sign in with your credentials.',
      };
    }

    const username = String(rawUsername || '').trim();
    const password = String(rawPassword || '');
    if (!/^[a-zA-Z0-9._@-]{3,64}$/.test(username)) {
      return {
        ok: false,
        status: 400,
        error: 'Operator ID must be 3–64 characters (letters, numbers, ., _, @, -).',
      };
    }
    if (password.length < 8 || password.length > 128) {
      return {
        ok: false,
        status: 400,
        error: 'Password must be between 8 and 128 characters.',
      };
    }

    const { salt, hashHex } = hashPasswordScrypt(password);
    claimedAdmin = {
      username,
      salt,
      hashHex,
      createdAt: new Date().toISOString(),
    };

    return {
      ok: true,
      token: signOperatorToken(username),
      user: { username, role: 'admin', authType: 'operator' },
    };
  };

  const loginWithPassword = (
    rawUsername: string,
    rawPassword: string,
    clientKey = 'global'
  ):
    | { ok: true; token: string; user: AuthenticatedPrincipal }
    | { ok: false; status: number; error: string } => {
    if (isRateLimited(clientKey)) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed sign-in attempts. Please wait 60 seconds and try again.',
      };
    }

    const username = String(rawUsername || '').trim();
    const password = String(rawPassword || '');
    if (!username || !password) {
      return { ok: false, status: 400, error: 'Enter both Operator ID and Password.' };
    }

    const envCreds = getEnvCredentials();
    if (envCreds) {
      const expectedUsername = envCreds.username || 'admin';
      const userMatch = timingSafeCompareStrings(username.toLowerCase(), expectedUsername.toLowerCase());
      const passMatch = timingSafeCompareStrings(password, envCreds.password);
      if (!userMatch || !passMatch) {
        recordFailure(clientKey);
        return { ok: false, status: 401, error: 'Invalid Operator ID or Password.' };
      }
      failedAttempts.delete(clientKey);
      return {
        ok: true,
        token: signOperatorToken(expectedUsername),
        user: { username: expectedUsername, role: 'admin', authType: 'operator' },
      };
    }

    if (!claimedAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'No operator password has been set up yet. Complete first-run setup first.',
      };
    }

    const userMatch = timingSafeCompareStrings(
      username.toLowerCase(),
      claimedAdmin.username.toLowerCase()
    );
    const passMatch = verifyPasswordScrypt(password, claimedAdmin.salt, claimedAdmin.hashHex);
    if (!userMatch || !passMatch) {
      recordFailure(clientKey);
      return { ok: false, status: 401, error: 'Invalid Operator ID or Password.' };
    }

    failedAttempts.delete(clientKey);
    return {
      ok: true,
      token: signOperatorToken(claimedAdmin.username),
      user: { username: claimedAdmin.username, role: 'admin', authType: 'operator' },
    };
  };

  const revokeToken = (token: string) => {
    if (!token) return;
    revokedTokens.add(token);
    if (revokedTokens.size > 500) {
      const oldest = revokedTokens.values().next().value;
      if (oldest) revokedTokens.delete(oldest);
    }
  };

  const verifyBearerToken = async (token: string): Promise<AuthenticatedPrincipal | null> => {
    if (!token) return null;
    if (token.startsWith('ops_')) {
      return verifyOperatorToken(token, revokedTokens);
    }
    return verifyFirebaseIdToken(token);
  };

  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    const principal = await verifyBearerToken(token);
    if (!principal) {
      res.status(401).json({
        error: 'Authentication required. Sign in with your Operator ID or Google account.',
      });
      return;
    }
    (req as Request & { user?: AuthenticatedPrincipal }).user = principal;
    next();
  };

  return {
    getStatus,
    setupFirstAdmin,
    loginWithPassword,
    revokeToken,
    verifyBearerToken,
    requireAuth,
  };
}
