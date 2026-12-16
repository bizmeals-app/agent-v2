import { GoogleGenAI, ThinkingLevel, type GenerateContentParameters } from '@google/genai';

export interface ResolvedGeminiConfig {
  apiKey: string;
  useVertexAi: boolean;
}

export interface ModelAttempt {
  model: string;
  useThinking: boolean;
  delayMs: number;
  timeoutMs: number;
}

export interface ReadableAiError {
  status: number;
  message: string;
  isTransient: boolean;
  isModelUnavailable: boolean;
}

const PLACEHOLDER_KEYS = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'YOUR_API_KEY',
]);

/**
 * Resolves the server-side Gemini / Vertex AI Express API key from environment
 * variables. Automatically enables Vertex AI Express Mode (`vertexai: true`)
 * when an `AQ.*` Express Mode key or `GOOGLE_GENAI_USE_VERTEXAI=true` is set.
 */
export function resolveGeminiConfig(
  env: Record<string, string | undefined> = process.env
): ResolvedGeminiConfig | null {
  const rawKey = (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '').trim();
  if (!rawKey || PLACEHOLDER_KEYS.has(rawKey)) {
    return null;
  }

  const explicitVertex =
    env.GOOGLE_GENAI_USE_VERTEXAI === 'true' || env.GOOGLE_GENAI_USE_ENTERPRISE === 'true';
  const useVertexAi = explicitVertex || rawKey.startsWith('AQ.');

  return {
    apiKey: rawKey,
    useVertexAi,
  };
}

export function createGeminiClient(
  env: Record<string, string | undefined> = process.env
): { ai: GoogleGenAI; config: ResolvedGeminiConfig } | null {
  const config = resolveGeminiConfig(env);
  if (!config) return null;

  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    ...(config.useVertexAi ? { vertexai: true } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return { ai, config };
}

export function createGeminiAudioBetaClient(
  env: Record<string, string | undefined> = process.env
): { ai: GoogleGenAI; config: ResolvedGeminiConfig } | null {
  const config = resolveGeminiConfig(env);
  if (!config) return null;

  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    ...(config.useVertexAi ? { vertexai: true } : {}),
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return { ai, config };
}

/**
 * Builds an ordered list of valid Gemini model attempts tailored to the active
 * backend (AI Studio / Gemini Developer API vs Vertex AI Express Mode on Vercel).
 */
export function buildModelAttemptPlan(
  useVertexAi: boolean,
  preferFastThinking = true
): ModelAttempt[] {
  if (useVertexAi) {
    return [
      { model: 'gemini-2.5-flash', useThinking: false, delayMs: 0, timeoutMs: 22000 },
      { model: 'gemini-2.5-flash', useThinking: false, delayMs: 550, timeoutMs: 22000 },
      { model: 'gemini-4-hydrogen', useThinking: preferFastThinking, delayMs: 350, timeoutMs: 28000 },
      { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 350, timeoutMs: 20000 },
    ];
  }

  return [
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 0, timeoutMs: 18000 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 550, timeoutMs: 18000 },
    { model: 'gemini-4-hydrogen', useThinking: preferFastThinking, delayMs: 400, timeoutMs: 30000 },
    { model: 'gemini-2.5-flash', useThinking: false, delayMs: 400, timeoutMs: 22000 },
  ];
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function extractReadableError(err: unknown): ReadableAiError {
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI service error.');
  let message = raw;
  let status = 500;
  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      message = parsed.error.message;
    }
    if (typeof parsed?.error?.code === 'number') {
      status = parsed.error.code;
    }
  } catch {
    const codeMatch = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (codeMatch) {
      status = Number(codeMatch[1]);
    }
  }
  const lower = `${raw} ${message}`.toLowerCase();
  const isTransient =
    status === 503 ||
    status === 429 ||
    status === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('timed out');
  const isModelUnavailable =
    status === 404 ||
    lower.includes('not found') ||
    lower.includes('is not supported for generatecontent') ||
    lower.includes('unknown model') ||
    lower.includes('publisher model');

  if (isTransient && status === 500) status = 503;
  return { status, message, isTransient, isModelUnavailable };
}

export async function generateWithResilience(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  options: { useVertexAi?: boolean; preferFastThinking?: boolean } = {}
) {
  const attempts = buildModelAttemptPlan(
    Boolean(options.useVertexAi),
    options.preferFastThinking ?? true
  );

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      const mergedConfig = {
        ...(params.config || {}),
        ...(attempt.useThinking
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      };
      return await withTimeout(
        ai.models.generateContent({
          ...params,
          model: attempt.model,
          config: mergedConfig,
        }),
        attempt.timeoutMs,
        `AI model (${attempt.model})`
      );
    } catch (err) {
      lastErr = err;
      const info = extractReadableError(err);
      if (!info.isTransient && !info.isModelUnavailable) {
        throw err;
      }
    }
  }
  throw lastErr;
}
