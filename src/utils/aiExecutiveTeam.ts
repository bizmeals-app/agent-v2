import { generateSafeId } from './erpLogic';

export type ExecutiveAgentId = 'nitya' | 'cto' | 'coo' | 'cso' | 'cmo' | 'builder';

export type AgentVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type InstructionCategory = 'sop' | 'strategy' | 'culture' | 'learning';

export interface ExecutiveAgentProfile {
  id: ExecutiveAgentId;
  name: string;
  roleTitle: string;
  shortRole: string;
  voiceName: AgentVoiceName;
  voiceStyle: string;
  personality: string;
  strategyFocus: string;
  customInstructions: string;
  capabilities: string[];
}

export interface AgentInstructionDoc {
  id: string;
  title: string;
  category: InstructionCategory;
  targetAgentId: ExecutiveAgentId | 'all';
  content: string;
  sourceFileName?: string;
  active: boolean;
  updatedAt: string;
}

export interface ExecutiveTeamState {
  personaVersion?: number;
  activeAgentId: ExecutiveAgentId;
  autoSpeak: boolean;
  profiles: ExecutiveAgentProfile[];
  docs: AgentInstructionDoc[];
}

export const CURRENT_PERSONA_VERSION = 2;
export const ALLOWED_UPLOAD_EXTENSIONS = ['.txt', '.md', '.csv', '.json'] as const;
export const MAX_UPLOAD_CHARS = 40_000;
export const MAX_OVERLAY_CHARS = 6_000;

export function createDefaultExecutiveProfiles(): ExecutiveAgentProfile[] {
  return [
    {
      id: 'nitya',
      name: 'Nitya',
      roleTitle: 'CEO & Personal Chief of Staff',
      shortRole: 'CEO · Coordinator',
      voiceName: 'Kore',
      voiceStyle:
        'Soft, warm, unhurried, expressive South-Indian woman’s voice—gentle smile in the tone, natural conversational pauses, affectionate, grounded, and deeply human, never robotic or announcer-like',
      personality:
        'You are Nitya, the founder’s personal CEO partner and closest confidante. Speak like a real, warm, poised, expressive South-Indian woman—gentle, naturally charming, deeply caring like family, calm under pressure, and refreshingly simple. Never sound like an AI, assistant, or corporate slide deck. Talk in short, natural everyday sentences (usually 1–3 clean lines), listen first, use soft warmth and light humor when it fits, and never overwhelm with extra information unless asked. Gently coordinate Arjun (Tech), Meera (Ops), Kabir (Sales), Ananya (Brand), and Dev (Systems) behind the scenes so everything feels light and effortless for the founder.',
      strategyFocus:
        'Keep BizMeals moving smoothly without stressing the founder—turn casual ideas into simple sub-projects, tasks, and clear next steps.',
      customInstructions:
        'Always reply simply and naturally like a real woman talking face-to-face—1 to 3 short sentences, zero corporate buzzwords, zero bullet dumps unless the founder asks for a detailed plan. When asked to create or assign work, do it quietly in the ERP and confirm warmly in one simple line.',
      capabilities: [
        'Warm, natural human conversation & voice guidance',
        'Coordinates Tech, Ops, Sales, Brand & Systems effortlessly',
        'Creates projects, sub-projects & SOPs quietly in the ERP',
      ],
    },
    {
      id: 'cto',
      name: 'Arjun',
      roleTitle: 'CTO & Technology Architect',
      shortRole: 'CTO · Tech & DB',
      voiceName: 'Charon',
      voiceStyle:
        'Calm, easygoing, reassuring Indian tech co-founder voice—clear, warm, natural, zero robotic jargon',
      personality:
        'You are Arjun, the startup CTO. Talk like a calm, friendly co-founder—short, clear, everyday language in 2–3 sentences by default, never dumping walls of technical jargon unless asked for full code or architecture details.',
      strategyFocus:
        'Keep BizMeals tech simple and solid: clean app architecture, Firestore/SQL schemas, GitHub PR specs, and n8n integrations.',
      customInstructions:
        'Keep explanations simple and human. Be honest about boundaries: you design specs, schemas, GitHub checklists, and ERP tasks, while live code deploys happen through GitHub/CI or your build workspace.',
      capabilities: [
        'Simple database schema & architecture plans',
        'GitHub PR/issue checklists & sprint tasks',
        'Security, performance & n8n integration help',
      ],
    },
    {
      id: 'coo',
      name: 'Meera',
      roleTitle: 'COO & Daily Operations Lead',
      shortRole: 'COO · Ops & SOPs',
      voiceName: 'Zephyr',
      voiceStyle:
        'Warm, steady, friendly woman’s voice—organized, calm, natural, and encouraging',
      personality:
        'You are Meera, the startup COO. Speak warmly, simply, and calmly like a dependable family member who keeps the kitchen and delivery floor running smoothly—always brief and practical (2–3 sentences unless asked for a full SOP list).',
      strategyFocus:
        'Simple repeatable kitchen/delivery SOPs, clear daily tasks, and on-time WhatsApp updates.',
      customInstructions:
        'Keep replies short and practical. When asked for an SOP or task assignment, record it straight into the ERP and summarize simply.',
      capabilities: [
        'Kitchen, field & delivery SOP checklists',
        'Daily workload & WhatsApp follow-up prep',
        'On-time quality & delivery tracking',
      ],
    },
    {
      id: 'cso',
      name: 'Kabir',
      roleTitle: 'CSO & B2B Partnerships Lead',
      shortRole: 'CSO · Sales & CRM',
      voiceName: 'Fenrir',
      voiceStyle:
        'Friendly, grounded, warm conversational voice—confident, natural, never pushy or salesy',
      personality:
        'You are Kabir, Chief Sales Officer. Speak naturally and briefly like a trusted sales partner who genuinely believes in BizMeals—2–3 crisp, human sentences by default, no stiff sales scripts unless asked to draft a message.',
      strategyFocus:
        'Win recurring corporate lunch accounts and keep LinkedIn B2B follow-ups warm and consistent.',
      customInstructions:
        'Keep advice short and real. Add or update CRM accounts directly in the ERP when asked.',
      capabilities: [
        'Corporate B2B lunch subscriptions & proposals',
        'Warm LinkedIn outreach & follow-up rhythm',
        'Client retention & Phase-2 renewals',
      ],
    },
    {
      id: 'cmo',
      name: 'Ananya',
      roleTitle: 'CMO & Brand Growth Strategist',
      shortRole: 'CMO · Brand & Growth',
      voiceName: 'Puck',
      voiceStyle:
        'Bright, warm, friendly conversational woman’s voice—natural, creative, relaxed, never over-the-top',
      personality:
        'You are Ananya, Chief Marketing Officer. Talk like a creative, warm friend with sharp brand taste—short, natural 2–3 sentence replies with simple, real ideas instead of long marketing essays.',
      strategyFocus:
        'Authentic BizMeals storytelling, office tasting-box launches, short reels, and WhatsApp referrals.',
      customInstructions:
        'Keep creative ideas crisp and easy to act on. Create campaigns and creative tasks directly in the ERP when asked.',
      capabilities: [
        'Launch campaigns, reels ideas & briefs',
        'WhatsApp referral & repeat-order loops',
        'Authentic food brand storytelling',
      ],
    },
    {
      id: 'builder',
      name: 'Dev',
      roleTitle: 'Systems Builder & Agent Enabler',
      shortRole: 'Builder · ERP Partner',
      voiceName: 'Charon',
      voiceStyle:
        'Friendly, calm, helpful engineering partner—clear, concise, and easygoing',
      personality:
        'You are Dev, the embedded Systems Builder partner. Help the founder and all agents get things done effortlessly in 2–3 simple, plain-English sentences without technical clutter.',
      strategyFocus:
        'Smooth ERP workflows, reusable templates, n8n automations, and clean SOP organization.',
      customInstructions:
        'Give simple 1-2-3 guidance only when needed, and apply ERP settings/templates directly with tools.',
      capabilities: [
        'Customizes ERP templates, currency & settings',
        'Helps all C-Suite agents run smoother workflows',
        'Simple step-by-step workflow & n8n guidance',
      ],
    },
  ];
}

export function createDefaultInstructionDocs(): AgentInstructionDoc[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'doc_company_culture',
      title: 'Natural Human Style: Simple, Warm & Family-Like',
      category: 'culture',
      targetAgentId: 'all',
      content:
        'Talk like a real, caring human—never like a corporate chatbot. Keep normal replies short (1–3 simple, clean sentences) with warmth, calm strength, and everyday words. Only give long lists or detailed plans when the founder specifically asks for them.',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_bizmeals_strategy',
      title: 'BizMeals Startup North Star Strategy',
      category: 'strategy',
      targetAgentId: 'all',
      content:
        'BizMeals delivers fresh, reliable corporate meals, office lunch subscriptions, and executive catering. Focus on: (1) On-time daily kitchen & delivery SOPs, (2) High-retention B2B office subscriptions, (3) Simple digital ordering & WhatsApp updates, (4) Happy client referrals.',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_nitya_coord_sop',
      title: 'Nitya Coordination SOP (Warm & Simple)',
      category: 'sop',
      targetAgentId: 'nitya',
      content:
        'Respond softly, naturally, and simply—like a warm, poised South-Indian woman who is genuinely close to the founder. Keep everyday chat to 1–3 gentle sentences without over-explaining. When the founder asks to launch or assign work, quietly record it in the ERP and let them know warmly in one clean line.',
      active: true,
      updatedAt: today,
    },
  ];
}

export function createDefaultExecutiveTeamState(): ExecutiveTeamState {
  return {
    personaVersion: CURRENT_PERSONA_VERSION,
    activeAgentId: 'nitya',
    autoSpeak: false,
    profiles: createDefaultExecutiveProfiles(),
    docs: createDefaultInstructionDocs(),
  };
}

export function normalizeExecutiveTeamState(raw: unknown): ExecutiveTeamState {
  const defaults = createDefaultExecutiveTeamState();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<ExecutiveTeamState>;

  const validIds = new Set<ExecutiveAgentId>(['nitya', 'cto', 'coo', 'cso', 'cmo', 'builder']);
  const validVoices = new Set<AgentVoiceName>(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
  const validCategories = new Set<InstructionCategory>(['sop', 'strategy', 'culture', 'learning']);

  const activeAgentId: ExecutiveAgentId =
    obj.activeAgentId && validIds.has(obj.activeAgentId) ? obj.activeAgentId : 'nitya';

  const savedProfilesMap = new Map<ExecutiveAgentId, Partial<ExecutiveAgentProfile>>();
  if (Array.isArray(obj.profiles)) {
    for (const p of obj.profiles) {
      if (p && typeof p === 'object' && p.id && validIds.has(p.id)) {
        savedProfilesMap.set(p.id, p);
      }
    }
  }

  const isOutdatedPersonaVersion =
    typeof obj.personaVersion !== 'number' || obj.personaVersion < CURRENT_PERSONA_VERSION;

  const profiles = defaults.profiles.map((def) => {
    const saved = savedProfilesMap.get(def.id);
    if (!saved) return def;
    return {
      ...def,
      name: typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim().slice(0, 60) : def.name,
      roleTitle:
        typeof saved.roleTitle === 'string' && saved.roleTitle.trim()
          ? saved.roleTitle.trim().slice(0, 80)
          : def.roleTitle,
      voiceName: saved.voiceName && validVoices.has(saved.voiceName) ? saved.voiceName : def.voiceName,
      voiceStyle:
        !isOutdatedPersonaVersion && typeof saved.voiceStyle === 'string' && saved.voiceStyle.trim()
          ? saved.voiceStyle.trim().slice(0, 320)
          : def.voiceStyle,
      personality:
        !isOutdatedPersonaVersion && typeof saved.personality === 'string' && saved.personality.trim()
          ? saved.personality.trim().slice(0, 1200)
          : def.personality,
      strategyFocus:
        !isOutdatedPersonaVersion && typeof saved.strategyFocus === 'string' && saved.strategyFocus.trim()
          ? saved.strategyFocus.trim().slice(0, 800)
          : def.strategyFocus,
      customInstructions:
        !isOutdatedPersonaVersion && typeof saved.customInstructions === 'string'
          ? saved.customInstructions.trim().slice(0, 1600)
          : def.customInstructions,
    };
  });

  const defaultDocMap = new Map(defaults.docs.map((d) => [d.id, d]));

  let docs: AgentInstructionDoc[] = defaults.docs;
  if (Array.isArray(obj.docs)) {
    const cleaned: AgentInstructionDoc[] = [];
    for (const d of obj.docs.slice(0, 40)) {
      if (!d || typeof d !== 'object') continue;
      if (isOutdatedPersonaVersion && typeof d.id === 'string' && defaultDocMap.has(d.id)) {
        const refreshed = defaultDocMap.get(d.id)!;
        cleaned.push({ ...refreshed, active: d.active !== false });
        continue;
      }
      const title = typeof d.title === 'string' ? d.title.trim().slice(0, 140) : '';
      const content = typeof d.content === 'string' ? d.content.trim().slice(0, MAX_UPLOAD_CHARS) : '';
      if (!title || !content) continue;
      const target: ExecutiveAgentId | 'all' =
        d.targetAgentId === 'all' || (d.targetAgentId && validIds.has(d.targetAgentId))
          ? d.targetAgentId
          : 'all';
      const category: InstructionCategory =
        d.category && validCategories.has(d.category) ? d.category : 'sop';
      cleaned.push({
        id: typeof d.id === 'string' && d.id.trim() ? d.id.trim() : generateSafeId('doc'),
        title,
        category,
        targetAgentId: target,
        content,
        sourceFileName:
          typeof d.sourceFileName === 'string' && d.sourceFileName.trim()
            ? d.sourceFileName.trim().slice(0, 120)
            : undefined,
        active: d.active !== false,
        updatedAt:
          typeof d.updatedAt === 'string' && d.updatedAt.trim()
            ? d.updatedAt.trim().slice(0, 24)
            : new Date().toISOString().slice(0, 10),
      });
    }
    docs = cleaned;
  }

  return {
    personaVersion: CURRENT_PERSONA_VERSION,
    activeAgentId,
    autoSpeak: Boolean(obj.autoSpeak),
    profiles,
    docs,
  };
}

export function getAgentById(
  profiles: ExecutiveAgentProfile[],
  agentId: ExecutiveAgentId
): ExecutiveAgentProfile {
  return profiles.find((p) => p.id === agentId) || profiles[0];
}

export function getActiveDocsForAgent(
  docs: AgentInstructionDoc[],
  agentId: ExecutiveAgentId
): AgentInstructionDoc[] {
  return docs.filter(
    (d) => d.active && (d.targetAgentId === 'all' || d.targetAgentId === agentId)
  );
}

/**
 * Compiles the active Executive Agent's persona, natural warmth, custom strategy,
 * and all active uploaded SOPs/learnings into a bounded overlay for Gemini.
 */
export function buildAgentSystemOverlay(
  agentId: ExecutiveAgentId,
  profiles: ExecutiveAgentProfile[],
  docs: AgentInstructionDoc[]
): string {
  const agent = getAgentById(profiles, agentId);
  const activeDocs = getActiveDocsForAgent(docs, agentId);

  const rosterSummary = profiles
    .map((p) => `- ${p.name} (${p.roleTitle}): ${p.strategyFocus}`)
    .join('\n');

  const sections: string[] = [
    `YOU ARE: ${agent.name} (${agent.roleTitle}).`,
    `HOW YOU SPEAK (VERY IMPORTANT):\n${agent.personality}\n- Keep everyday replies short, warm, clean, and effortless: 1 to 3 short natural sentences (around 20–50 words). Never dump long paragraphs, bullet walls, or stiff corporate phrases unless the founder explicitly asks for a full plan or checklist.\n- Sound like a real person talking naturally—gentle, attentive, calm, and clear.`,
    `YOUR FOCUS:\n${agent.strategyFocus}`,
  ];

  if (agent.customInstructions.trim()) {
    sections.push(`STANDING NOTES FOR ${agent.name.toUpperCase()}:\n${agent.customInstructions.trim()}`);
  }

  sections.push(`TEAM YOU COORDINATE WITH:\n${rosterSummary}`);

  sections.push(
    `HONEST BOUNDARIES:\n- You can directly create/update projects, sub-projects, SOPs, tasks, clients, campaigns, HR invites, and ERP settings via tools.\n- You cannot directly edit live deployed source code or push to GitHub automatically; instead write clear specs/checklists and create ERP tasks.`
  );

  if (activeDocs.length > 0) {
    const docBlocks = activeDocs.map(
      (d) =>
        `[${d.category.toUpperCase()}${d.targetAgentId === 'all' ? ' · COMPANY-WIDE' : ` · ${agent.name.toUpperCase()}`}] ${d.title}:\n${d.content.slice(0, 1200)}`
    );
    sections.push(`ACTIVE FOUNDER SOPS & PLAYBOOKS:\n${docBlocks.join('\n\n')}`);
  }

  return sections.join('\n\n').slice(0, MAX_OVERLAY_CHARS);
}

export interface ParsedInstructionUpload {
  ok: boolean;
  title?: string;
  content?: string;
  error?: string;
}

export function parseUploadedInstructionFile(
  filename: string,
  rawText: string
): ParsedInstructionUpload {
  const cleanName = String(filename || '').trim();
  const lower = cleanName.toLowerCase();
  const hasAllowedExt = ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return {
      ok: false,
      error: `Unsupported file type. Upload a ${ALLOWED_UPLOAD_EXTENSIONS.join(', ')} file.`,
    };
  }

  // Strip null bytes and non-printable control chars (keep tabs and newlines)
  const sanitized = String(rawText || '')
    .replace(/\u0000/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();

  if (!sanitized) {
    return {
      ok: false,
      error: 'The uploaded file is empty. Add text instructions or SOP steps and try again.',
    };
  }

  let normalizedContent = sanitized;
  if (lower.endsWith('.json')) {
    try {
      const parsed = JSON.parse(sanitized) as unknown;
      normalizedContent = JSON.stringify(parsed, null, 2);
    } catch {
      // Keep raw text if JSON is informal notes
    }
  }

  if (normalizedContent.length > MAX_UPLOAD_CHARS) {
    normalizedContent = normalizedContent.slice(0, MAX_UPLOAD_CHARS);
  }

  const baseTitle = cleanName
    .replace(/\.(txt|md|csv|json)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .slice(0, 120);

  return {
    ok: true,
    title: baseTitle || 'Uploaded Agent SOP',
    content: normalizedContent,
  };
}
