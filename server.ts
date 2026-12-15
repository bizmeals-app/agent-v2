import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Content, GenerateContentParameters, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ADMIN_AGENT_TOOLS,
  AGENT_SYSTEM_INSTRUCTION,
  buildExecutiveActionSummary,
} from './src/server/aiAgentTools.ts';
import {
  assertSafePublicWebhookUrl,
  signWebhookPayload,
  timingSafeEqualStrings,
} from './src/server/n8nSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated module-scope v1beta client for Gemini 3.8 TTS Interactions API
const audioAi =
  process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const ALLOWED_TRANSCRIBE_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/x-m4a',
  'audio/aac',
]);

function normalizeAudioMime(rawMime: string): string | null {
  const base = String(rawMime || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_TRANSCRIBE_MIMES.has(base)) return null;
  if (base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/mpeg') return 'audio/mp3';
  return base;
}

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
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

function extractReadableError(err: unknown): { status: number; message: string; isTransient: boolean } {
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI service error.');
  let message = raw;
  let status = 500;
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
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
  if (isTransient && status === 500) status = 503;
  return { status, message, isTransient };
}

async function generateWithResilience(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  preferFastThinking = true
) {
  // Fast-first strategy: gemini-3.5-flash-lite typically responds in 1-2s;
  // automatically retries brief 503 spikes and falls back to gemini-4-hydrogen with strict timeout guards.
  const attempts: Array<{ model: string; useThinking: boolean; delayMs: number; timeoutMs: number }> = [
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 0, timeoutMs: 18000 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 550, timeoutMs: 18000 },
    { model: 'gemini-4-hydrogen', useThinking: preferFastThinking, delayMs: 400, timeoutMs: 32000 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 700, timeoutMs: 18000 },
  ];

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
      if (!info.isTransient) {
        throw err;
      }
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use('/api/ai/transcribe', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Bounded in-memory queue for inbound n8n webhook events
  const inboundN8nQueue: Array<{
    id: string;
    receivedAt: string;
    source: string;
    eventType: 'create_task' | 'add_client' | 'create_project';
    title: string;
    clientName?: string;
    assigneeName?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    notes?: string;
    applied?: boolean;
  }> = [];

  app.get('/api/n8n/status', (_req, res) => {
    res.json({
      inboundSecretConfigured: Boolean(process.env.N8N_WEBHOOK_SECRET?.trim()),
      outboundSigningConfigured: Boolean(process.env.N8N_OUTBOUND_SECRET?.trim()),
      appUrl: (process.env.APP_URL || '').trim(),
    });
  });

  app.post('/api/n8n/dispatch', async (req, res) => {
    try {
      const { webhookUrl, event, payload } = req.body as {
        webhookUrl?: string;
        event?: string;
        payload?: Record<string, unknown>;
      };

      const urlCheck = await assertSafePublicWebhookUrl(String(webhookUrl || ''));
      if (!urlCheck.ok || !urlCheck.normalizedUrl) {
        return res.status(400).json({ error: urlCheck.error || 'Invalid webhook URL.' });
      }

      const safeEvent = String(event || 'custom.event').trim().slice(0, 80);
      const bodyObject = {
        event: safeEvent,
        dispatchedAt: new Date().toISOString(),
        source: 'OpsPulse ERP',
        payload: payload && typeof payload === 'object' ? payload : {},
      };
      const rawBody = JSON.stringify(bodyObject);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'OpsPulse-ERP-n8n-Bridge/1.0',
        'X-OpsPulse-Event': safeEvent,
      };

      const outboundSecret = process.env.N8N_OUTBOUND_SECRET?.trim();
      if (outboundSecret) {
        headers['X-OpsPulse-Signature'] = `sha256=${signWebhookPayload(outboundSecret, rawBody)}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(urlCheck.normalizedUrl, {
          method: 'POST',
          headers,
          body: rawBody,
          redirect: 'manual',
          signal: controller.signal,
        });
        const textPreview = (await upstream.text().catch(() => '')).slice(0, 600);
        return res.json({
          ok: upstream.ok,
          status: upstream.status,
          statusText: upstream.statusText || (upstream.ok ? 'OK' : 'Error'),
          responsePreview: textPreview || 'Webhook delivered.',
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return res.status(502).json({
        error: isAbort
          ? 'n8n webhook timed out after 8 seconds. Check that your n8n workflow is active.'
          : 'Could not reach the n8n webhook endpoint. Verify the URL and that your n8n server is online.',
      });
    }
  });

  app.get('/api/n8n/incoming', (_req, res) => {
    res.json({ events: inboundN8nQueue.slice(0, 30) });
  });

  app.post('/api/n8n/incoming', (req, res) => {
    const configuredSecret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
    const headerSecret = String(req.get('x-n8n-secret') || '').trim();
    const authHeader = String(req.get('authorization') || '').trim();
    const bearerSecret = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const suppliedSecret = headerSecret || bearerSecret;

    if (configuredSecret) {
      if (!suppliedSecret || !timingSafeEqualStrings(suppliedSecret, configuredSecret)) {
        return res.status(401).json({
          error: 'Unauthorized webhook request. Provide matching x-n8n-secret header.',
        });
      }
    } else {
      // Without N8N_WEBHOOK_SECRET configured, only allow same-origin preview test requests
      const isPreviewTest = req.get('x-opspulse-preview-test') === '1';
      const origin = String(req.get('origin') || '').trim();
      const host = String(req.get('x-forwarded-host') || req.get('host') || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      let sameOrigin = false;
      if (host) {
        if (!origin) {
          sameOrigin = true;
        } else {
          try {
            const parsedOrigin = new URL(origin);
            const originHost = parsedOrigin.host.toLowerCase();
            sameOrigin =
              originHost === host ||
              parsedOrigin.hostname.toLowerCase() === 'localhost' ||
              parsedOrigin.hostname.toLowerCase() === '127.0.0.1';
          } catch {
            sameOrigin = false;
          }
        }
      }
      if (!isPreviewTest || !sameOrigin) {
        return res.status(403).json({
          error:
            'Inbound n8n webhook requires N8N_WEBHOOK_SECRET in Settings > Secrets before accepting external requests.',
        });
      }
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawType = String(body.eventType || 'create_task').trim();
    const eventType: 'create_task' | 'add_client' | 'create_project' =
      rawType === 'add_client' || rawType === 'create_project' ? rawType : 'create_task';
    const title = String(body.title || body.name || '').trim().slice(0, 160);
    if (title.length < 2) {
      return res.status(400).json({ error: 'Field "title" (at least 2 characters) is required.' });
    }

    const rawPrio = String(body.priority || 'high').trim().toLowerCase();
    const priority = (
      ['low', 'medium', 'high', 'urgent'].includes(rawPrio) ? rawPrio : 'high'
    ) as 'low' | 'medium' | 'high' | 'urgent';

    const item = {
      id: `n8n_in_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      receivedAt: new Date().toISOString(),
      source: String(body.source || 'n8n Workflow').trim().slice(0, 80),
      eventType,
      title,
      clientName: String(body.clientName || body.company || '').trim().slice(0, 120) || undefined,
      assigneeName: String(body.assigneeName || '').trim().slice(0, 80) || undefined,
      priority,
      notes: String(body.notes || '').trim().slice(0, 600) || undefined,
      applied: false,
    };

    inboundN8nQueue.unshift(item);
    if (inboundN8nQueue.length > 30) {
      inboundN8nQueue.length = 30;
    }

    return res.status(201).json({ status: 'queued', event: item });
  });

  app.post('/api/n8n/incoming/:id/ack', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid event ID.' });
    }
    const found = inboundN8nQueue.find((e) => e.id === id);
    if (!found) {
      return res.status(404).json({ error: 'Inbound event not found.' });
    }
    found.applied = true;
    return res.json({ status: 'acknowledged', id });
  });

  app.post('/api/ai/agent', async (req, res) => {
    try {
      const { prompt, history, workspaceContext, agentSystemOverlay, agentName } = req.body as {
        prompt?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        workspaceContext?: Record<string, unknown>;
        agentSystemOverlay?: string;
        agentName?: string;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res
          .status(400)
          .json({ error: 'Please enter a command or project brief for your Executive AI Agent.' });
      }
      if (prompt.trim().length > 4000) {
        return res.status(400).json({ error: 'Prompt is too long (maximum 4,000 characters).' });
      }

      const ai = createAiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to enable your Executive AI Board.',
        });
      }

      const safeContextJson = workspaceContext
        ? JSON.stringify(workspaceContext).slice(0, 16000)
        : '{}';

      const safeOverlay =
        typeof agentSystemOverlay === 'string' && agentSystemOverlay.trim()
          ? agentSystemOverlay.trim().slice(0, 6000)
          : '';
      const safeAgentName =
        typeof agentName === 'string' && agentName.trim()
          ? agentName.trim().slice(0, 60)
          : 'Nitya';

      const combinedSystemInstruction = safeOverlay
        ? `${AGENT_SYSTEM_INSTRUCTION}\n\n${safeOverlay}`
        : AGENT_SYSTEM_INSTRUCTION;

      const contents: Content[] = [];
      if (Array.isArray(history)) {
        for (const turn of history.slice(-8)) {
          if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
          contents.push({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.text.trim().slice(0, 1200) }],
          });
        }
      }

      contents.push({
        role: 'user',
        parts: [
          {
            text: `LIVE WORKSPACE SNAPSHOT (use exact team member names, project names, task IDs, and client records from here):\n${safeContextJson}\n\nFOUNDER / ADMIN MESSAGE:\n${prompt.trim()}`,
          },
        ],
      });

      const firstResponse = await generateWithResilience(ai, {
        contents,
        config: {
          systemInstruction: combinedSystemInstruction,
          tools: [{ functionDeclarations: ADMIN_AGENT_TOOLS }],
        },
      });

      const rawCalls = Array.isArray(firstResponse.functionCalls)
        ? firstResponse.functionCalls
        : [];
      const toolCalls = rawCalls.map((fc, idx) => ({
        id: fc.id || `call_${idx + 1}`,
        name: String(fc.name || ''),
        args:
          fc.args && typeof fc.args === 'object'
            ? (fc.args as Record<string, unknown>)
            : {},
      }));

      let reply = (firstResponse.text ?? '').trim();

      if (toolCalls.length > 0 && reply.length < 20) {
        reply = `${safeAgentName} here — I have set this up cleanly for you right inside the ERP:\n\n${buildExecutiveActionSummary(toolCalls)}`;
      }

      if (!reply) {
        reply =
          toolCalls.length > 0
            ? `${safeAgentName} here — everything is recorded and ready:\n\n${buildExecutiveActionSummary(toolCalls)}`
            : `I reviewed your workspace carefully. Tell me what project, sub-project, task, client, or SOP you want me to handle next.`;
      }

      return res.json({
        reply,
        toolCalls,
      });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI Agent Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text, voice, style } = req.body as {
        text?: string;
        voice?: string;
        style?: string;
      };

      const cleanedSpeech = stripMarkdownForSpeech(String(text || '')).slice(0, 1100);
      if (!cleanedSpeech) {
        return res.status(400).json({ error: 'No readable text provided for voice playback.' });
      }

      if (!audioAi) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to enable natural AI voice.',
        });
      }

      const safeVoice =
        typeof voice === 'string' && ALLOWED_TTS_VOICES.has(voice.trim())
          ? voice.trim()
          : 'Kore';
      const safeStyle =
        typeof style === 'string' && style.trim()
          ? style.trim().slice(0, 260)
          : 'Warm, expressive, friendly, natural conversational tone';

      // Single-speaker natural speech via Gemini 3.8 Flash Lite TTS (fast, returns complete WAV file)
      const interaction = await withTimeout(
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: cleanedSpeech,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: safeStyle,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'en-US',
                voice: safeVoice,
              },
            ],
          } as Record<string, unknown>,
          store: false,
        }),
        25000,
        'Gemini TTS'
      );

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        return res.status(502).json({ error: 'Voice service returned no audio data. Please try again.' });
      }

      return res.json({
        audioBase64: audioData,
        mimeType: 'audio/wav',
      });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI TTS Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      const cleanBase64 = typeof audioBase64 === 'string' ? audioBase64.trim() : '';
      if (!cleanBase64 || cleanBase64.length < 40) {
        return res.status(400).json({ error: 'No audio recording received. Please speak and try again.' });
      }
      if (cleanBase64.length > 6_500_000) {
        return res.status(413).json({ error: 'Voice clip is too long. Please keep recordings under 60 seconds.' });
      }

      const safeMime = normalizeAudioMime(String(mimeType || 'audio/webm'));
      if (!safeMime) {
        return res.status(400).json({ error: 'Unsupported audio recording format.' });
      }

      if (!audioAi) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to enable voice transcription.',
        });
      }

      const interaction = await withTimeout(
        audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: cleanBase64,
              mime_type: safeMime,
            },
            {
              type: 'text',
              text: 'Transcribe the speaker accurately in plain text (preserve English and startup/business names like BizMeals, Nitya, SOP, WhatsApp, GitHub, CRM). Output only the spoken words without extra commentary.',
            },
          ],
          store: false,
        }),
        25000,
        'Gemini Voice Transcription'
      );

      const transcript = (interaction.output_text || '').trim();
      return res.json({ transcript });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI Transcribe Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/assist', async (req, res) => {
    try {
      const { prompt, mode, context } = req.body as {
        prompt?: string;
        mode?: 'advisor' | 'whatsapp' | 'sop' | 'linkedin';
        context?: Record<string, unknown>;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Please provide a question or instruction for the AI assistant.' });
      }

      const ai = createAiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to enable live AI assistance.',
        });
      }

      const safeMode = mode || 'advisor';
      const contextSummary = context ? JSON.stringify(context).slice(0, 8000) : '{}';

      if (safeMode === 'sop') {
        const response = await generateWithResilience(ai, {
          contents: `Business Context:\n${contextSummary}\n\nRequest:\n${prompt.trim()}`,
          config: {
            systemInstruction:
              'You are an executive Operations & SOP Architect for an agency/field-operations business. Return a crisp, practical Standard Operating Procedure with a short executive summary and 5 to 8 concrete, actionable checklist steps tailored to field staff or freelancers.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description: 'A concise 2-sentence overview of the workflow and quality goal.',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      ownerRole: { type: Type.STRING },
                      verificationHint: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        const raw = (response.text ?? '{}').trim();
        let parsed: { summary?: string; steps?: Array<{ title: string; ownerRole: string; verificationHint: string }> } = {};
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = { summary: raw, steps: [] };
        }
        return res.json({
          mode: 'sop',
          reply: parsed.summary || 'SOP generated successfully.',
          sopSteps: Array.isArray(parsed.steps) ? parsed.steps : [],
        });
      }

      const systemInstructions: Record<string, string> = {
        advisor:
          'You are OpsPulse AI, a high-end Chief Operating Officer & Productivity Advisor embedded inside a business ERP. Analyze the provided live metrics (projects, tasks, freelancers, field SOPs, LinkedIn pipeline, campaigns) and give sharp, prioritized, immediately actionable advice in clear headings and short bullets. Keep responses practical and concise.',
        whatsapp:
          'You are an Operations Coordinator drafting ready-to-send WhatsApp daily work messages for freelancers, part-timers, and field staff. Output a clean, polite, structured WhatsApp message with clear deliverables, deadlines, and check-in instructions using minimal tasteful formatting ready to copy or send directly.',
        linkedin:
          'You are a B2B LinkedIn Growth & Client Management Strategist. Using the live client pipeline and marketing campaign context, draft high-converting LinkedIn outreach messages, follow-ups, proposal outlines, or client retention playbooks that feel human, consultative, and non-spammy.',
      };

      const response = await generateWithResilience(ai, {
        contents: `Current ERP Workspace Snapshot:\n${contextSummary}\n\nUser Request:\n${prompt.trim()}`,
        config: {
          systemInstruction: systemInstructions[safeMode] || systemInstructions.advisor,
        },
      });

      return res.json({
        mode: safeMode,
        reply: response.text || 'No response generated.',
      });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI Assistant Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpsPulse ERP server listening on http://localhost:${PORT}`);
  });
}

startServer();
