// In-memory auth session token store (never stored in localStorage or sessionStorage)
let inMemoryOperatorToken: string | null = null;
let firebaseIdTokenProvider: (() => Promise<string | null>) | null = null;

export function setOperatorSessionToken(token: string | null) {
  inMemoryOperatorToken = token && token.trim() ? token.trim() : null;
}

export function getOperatorSessionToken(): string | null {
  return inMemoryOperatorToken;
}

export function registerFirebaseTokenProvider(provider: (() => Promise<string | null>) | null) {
  firebaseIdTokenProvider = provider;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (firebaseIdTokenProvider) {
    try {
      const fbToken = await firebaseIdTokenProvider();
      if (fbToken) return fbToken;
    } catch {
      // fall through to operator token if available
    }
  }
  return inMemoryOperatorToken;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const token = await getActiveBearerToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, {
    ...init,
    headers,
  });
}

export async function parseJsonResponse<T = Record<string, unknown>>(
  res: Response,
  endpointLabel: string
): Promise<T> {
  const rawBody = await res.text();
  try {
    return JSON.parse(rawBody) as T;
  } catch {
    const cleanSnippet = rawBody
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    throw new Error(
      `API endpoint (${endpointLabel}) returned HTTP ${res.status} instead of JSON${
        cleanSnippet ? `: "${cleanSnippet}"` : '.'
      } Push the latest api/index.ts & vercel.json, verify GEMINI_API_KEY in Vercel Environment Variables, and redeploy.`
    );
  }
}
