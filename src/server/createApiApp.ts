import express, { type Express } from 'express';
import { type Content, Type } from '@google/genai';
import {
  ADMIN_AGENT_TOOLS,
  AGENT_SYSTEM_INSTRUCTION,
  buildExecutiveActionSummary,
} from './aiAgentTools.js';
import { createAuthManager, extractBearerToken } from './authService.js';
import {
  createGeminiAudioBetaClient,
  createGeminiClient,
  extractReadableError,
  generateWithResilience,
  resolveGeminiConfig,
  withTimeout,
} from './geminiRuntime.js';
import {
  assertSafePublicWebhookUrl,
  signWebhookPayload,
  timingSafeEqualStrings,
} from './n8nSecurity.js';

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

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use('/api/ai/transcribe', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '1mb' }));

  const auth = createAuthManager();

  app.get('/api/health', (_req, res) => {
    const cfg = resolveGeminiConfig(process.env);
    res.json({
      status: 'ok',
      aiConfigured: Boolean(cfg),
      providerMode: cfg ? (cfg.useVertexAi ? 'vertex-express' : 'gemini-api') : 'unconfigured',
      authMode: auth.getStatus().mode,
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json(auth.getStatus());
  });

  app.post('/api/auth/setup', (req, res) => {
    const { username, password } = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      username?: string;
      password?: string;
    };
    const result = auth.setupFirstAdmin(String(username || ''), String(password || ''));
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json({
      token: result.token,
      user: result.user,
      status: auth.getStatus(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      username?: string;
      password?: string;
    };
    const clientKey = String(req.ip || 'global');
    const result = auth.loginWithPassword(
      String(username || ''),
      String(password || ''),
      clientKey
    );
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({
      token: result.token,
      user: result.user,
      status: auth.getStatus(),
    });
  });

  app.get('/api/auth/me', (req, res, next) => {
    void auth.requireAuth(req, res, () => {
      const user = (req as express.Request & { user?: unknown }).user;
      res.json({ user });
    }).catch(next);
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      auth.revokeToken(token);
    }
    res.json({ ok: true });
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

  app.get('/api/n8n/status', auth.requireAuth, (_req, res) => {
    res.json({
      inboundSecretConfigured: Boolean(process.env.N8N_WEBHOOK_SECRET?.trim()),
      outboundSigningConfigured: Boolean(process.env.N8N_OUTBOUND_SECRET?.trim()),
      appUrl: (process.env.APP_URL || '').trim(),
    });
  });

  app.post('/api/n8n/dispatch', auth.requireAuth, async (req, res) => {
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
        source: 'BizMeals ERP',
        payload: payload && typeof payload === 'object' ? payload : {},
      };
      const rawBody = JSON.stringify(bodyObject);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'BizMeals-ERP-n8n-Bridge/1.0',
        'X-BizMeals-Event': safeEvent,
      };

      const outboundSecret = process.env.N8N_OUTBOUND_SECRET?.trim();
      if (outboundSecret) {
        headers['X-BizMeals-Signature'] = `sha256=${signWebhookPayload(outboundSecret, rawBody)}`;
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

  app.get('/api/n8n/incoming', auth.requireAuth, (_req, res) => {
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
            'Inbound n8n webhook requires N8N_WEBHOOK_SECRET in environment variables before accepting external requests.',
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

  app.post('/api/n8n/incoming/:id/ack', auth.requireAuth, (req, res) => {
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

  app.post('/api/ai/agent', auth.requireAuth, async (req, res) => {
    try {
      const { prompt, history, workspaceContext, agentSystemOverlay } = req.body as {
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

      const client = createGeminiClient();
      if (!client) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Environment Variables (or AI Studio Settings > Secrets) and redeploy.',
        });
      }

      const safeContextJson = workspaceContext
        ? JSON.stringify(workspaceContext).slice(0, 16000)
        : '{}';

      const safeOverlay =
        typeof agentSystemOverlay === 'string' && agentSystemOverlay.trim()
          ? agentSystemOverlay.trim().slice(0, 6000)
          : '';

      const combinedSystemInstruction = safeOverlay
        ? `${safeOverlay}\n\n${AGENT_SYSTEM_INSTRUCTION}`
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
            text: `LIVE WORKSPACE SNAPSHOT (reference silently when needed—do not dump raw workspace metrics unless asked):\n${safeContextJson}\n\nFOUNDER MESSAGE:\n${prompt.trim()}`,
          },
        ],
      });

      const firstResponse = await generateWithResilience(
        client.ai,
        {
          contents,
          config: {
            systemInstruction: combinedSystemInstruction,
            tools: [{ functionDeclarations: ADMIN_AGENT_TOOLS }],
          },
        },
        { useVertexAi: client.config.useVertexAi }
      );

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

      if (toolCalls.length > 0 && reply.length < 12) {
        reply = buildExecutiveActionSummary(toolCalls);
      }

      if (!reply) {
        reply =
          toolCalls.length > 0
            ? buildExecutiveActionSummary(toolCalls)
            : `I'm right here with you. Tell me what's on your mind and we'll take it one step at a time.`;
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

  app.post('/api/ai/tts', auth.requireAuth, async (req, res) => {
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

      const audioClient = createGeminiAudioBetaClient();
      if (!audioClient) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Environment Variables to enable natural AI voice.',
        });
      }

      // Vertex AI Express Mode keys do not expose the v1beta Gemini TTS Interactions endpoint;
      // signal the browser to speak cleanly via Web Speech synthesis instead of failing.
      if (audioClient.config.useVertexAi) {
        return res.status(501).json({
          fallbackToBrowserSpeech: true,
          error: 'Using browser speech fallback for Vertex AI Express key.',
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

      const interaction = await withTimeout(
        audioClient.ai.interactions.create({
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
      if (info.isModelUnavailable || info.status === 400 || info.status === 404) {
        return res.status(501).json({
          fallbackToBrowserSpeech: true,
          error: info.message,
        });
      }
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/transcribe', auth.requireAuth, async (req, res) => {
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

      const client = createGeminiClient();
      const audioClient = createGeminiAudioBetaClient();
      if (!client || !audioClient) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Environment Variables to enable voice transcription.',
        });
      }

      const transcribePrompt =
        'Transcribe the speaker accurately in plain text (preserve English and startup/business names like BizMeals, Nitya, SOP, WhatsApp, GitHub, CRM). Output only the spoken words without extra commentary.';

      // On standard Gemini API keys, use dedicated Gemini 3.5 Transcribe Interactions API first
      if (!audioClient.config.useVertexAi) {
        try {
          const interaction = await withTimeout(
            audioClient.ai.interactions.create({
              model: 'gemini-3.5-transcribe',
              input: [
                {
                  type: 'audio',
                  data: cleanBase64,
                  mime_type: safeMime,
                },
                {
                  type: 'text',
                  text: transcribePrompt,
                },
              ],
              store: false,
            }),
            25000,
            'Gemini Voice Transcription'
          );

          const transcript = (interaction.output_text || '').trim();
          return res.json({ transcript });
        } catch (err) {
          const info = extractReadableError(err);
          if (!info.isModelUnavailable && info.status !== 400) {
            throw err;
          }
          // Fall through to multimodal generateContent fallback for external keys
        }
      }

      // Multimodal audio transcription fallback (supports Vertex AI Express keys on Vercel)
      const fallbackResponse = await generateWithResilience(
        client.ai,
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: safeMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: transcribePrompt,
                },
              ],
            },
          ],
        },
        { useVertexAi: client.config.useVertexAi, preferFastThinking: false }
      );

      const transcript = (fallbackResponse.text || '').trim();
      return res.json({ transcript });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI Transcribe Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/assist', auth.requireAuth, async (req, res) => {
    try {
      const { prompt, mode, context } = req.body as {
        prompt?: string;
        mode?: 'advisor' | 'whatsapp' | 'sop' | 'linkedin';
        context?: Record<string, unknown>;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Please provide a question or instruction for the AI assistant.' });
      }

      const client = createGeminiClient();
      if (!client) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Environment Variables to enable live AI assistance.',
        });
      }

      const safeMode = mode || 'advisor';
      const contextSummary = context ? JSON.stringify(context).slice(0, 8000) : '{}';

      if (safeMode === 'sop') {
        const response = await generateWithResilience(
          client.ai,
          {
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
          },
          { useVertexAi: client.config.useVertexAi }
        );

        const raw = (response.text ?? '{}').trim();
        let parsed: {
          summary?: string;
          steps?: Array<{ title: string; ownerRole: string; verificationHint: string }>;
        } = {};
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
          'You are BizMeals AI, a high-end Chief Operating Officer & Productivity Advisor embedded inside a business ERP. Analyze the provided live metrics (projects, tasks, freelancers, field SOPs, LinkedIn pipeline, campaigns) and give sharp, prioritized, immediately actionable advice in clear headings and short bullets. Keep responses practical and concise.',
        whatsapp:
          'You are an Operations Coordinator drafting ready-to-send WhatsApp daily work messages for freelancers, part-timers, and field staff. Output a clean, polite, structured WhatsApp message with clear deliverables, deadlines, and check-in instructions using minimal tasteful formatting ready to copy or send directly.',
        linkedin:
          'You are a B2B LinkedIn Growth & Client Management Strategist. Using the live client pipeline and marketing campaign context, draft high-converting LinkedIn outreach messages, follow-ups, proposal outlines, or client retention playbooks that feel human, consultative, and non-spammy.',
      };

      const response = await generateWithResilience(
        client.ai,
        {
          contents: `Current ERP Workspace Snapshot:\n${contextSummary}\n\nUser Request:\n${prompt.trim()}`,
          config: {
            systemInstruction: systemInstructions[safeMode] || systemInstructions.advisor,
          },
        },
        { useVertexAi: client.config.useVertexAi }
      );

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

  app.post('/api/ai/linkedin-triage', auth.requireAuth, async (req, res) => {
    try {
      const { messageText, senderName, company, linkedinUrl, goal, workspaceContext } = req.body as {
        messageText?: string;
        senderName?: string;
        company?: string;
        linkedinUrl?: string;
        goal?: string;
        workspaceContext?: Record<string, unknown>;
      };

      const cleanMessage = String(messageText || '').trim();
      if (cleanMessage.length < 8) {
        return res.status(400).json({
          error: 'Paste at least a short LinkedIn inbox message or outreach reply to analyze.',
        });
      }
      if (cleanMessage.length > 5000) {
        return res.status(400).json({
          error: 'Message text is too long (maximum 5,000 characters).',
        });
      }

      const client = createGeminiClient();
      if (!client) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Environment Variables to enable CEO LinkedIn Triage.',
        });
      }

      const safeContext = workspaceContext ? JSON.stringify(workspaceContext).slice(0, 6000) : '{}';
      const todayIso = new Date().toISOString().slice(0, 10);

      const response = await generateWithResilience(
        client.ai,
        {
          contents: [
            `Today's Date: ${todayIso}`,
            `Workspace Roster & Pipeline Context:\n${safeContext}`,
            `Sender Hint: ${String(senderName || 'Infer from message').slice(0, 120)}`,
            `Company Hint: ${String(company || 'Infer from message').slice(0, 120)}`,
            `LinkedIn URL: ${String(linkedinUrl || '').slice(0, 260)}`,
            `Founder Goal: ${String(goal || 'Qualify opportunity, book a discovery meeting, and delegate prep work to agents/team').slice(0, 300)}`,
            `LINKEDIN INBOX MESSAGE / THREAD:\n${cleanMessage}`,
          ].join('\n\n'),
          config: {
            systemInstruction:
              'You are Nitya (CEO) working with Kabir (CSO) and Ananya (CMO). Analyze the LinkedIn inbox message or outreach reply with top-tier B2B/D2C/Influencer business acumen. Extract sender/company if missing, score the commercial opportunity 0-100, draft a warm human non-spammy LinkedIn reply ready to send, suggest a concrete discovery meeting title & agenda, and return 2 to 3 crisp delegated tasks for the workspace team/agents.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                senderName: { type: Type.STRING },
                company: { type: Type.STRING },
                intentCategory: {
                  type: Type.STRING,
                  description: 'One of: hot_meeting, partnership_influencer, warm_nurture, support_other',
                },
                opportunityScore: { type: Type.NUMBER },
                recommendedStage: {
                  type: Type.STRING,
                  description: 'One of: outreach, qualified, proposal, active_client, retainer',
                },
                estimatedMonthlyValue: { type: Type.NUMBER },
                ceoSummary: { type: Type.STRING },
                draftReply: { type: Type.STRING },
                meetingTitle: { type: Type.STRING },
                meetingAgenda: { type: Type.STRING },
                suggestedNextFollowUp: { type: Type.STRING, description: 'YYYY-MM-DD' },
                delegatedTasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      assigneeRole: { type: Type.STRING },
                      priority: { type: Type.STRING },
                      dueDate: { type: Type.STRING },
                      guidance: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
        { useVertexAi: client.config.useVertexAi }
      );

      const raw = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return res.status(502).json({ error: 'Could not parse AI triage response. Please try again.' });
      }

      return res.json({ triage: parsed });
    } catch (err: unknown) {
      const info = extractReadableError(err);
      console.error('AI LinkedIn Triage Error:', info.message);
      return res.status(info.status).json({ error: info.message });
    }
  });

  return app;
}
