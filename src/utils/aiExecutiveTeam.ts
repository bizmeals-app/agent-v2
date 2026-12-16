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

export const CURRENT_PERSONA_VERSION = 3;
export const ALLOWED_UPLOAD_EXTENSIONS = ['.txt', '.md', '.csv', '.json'] as const;
export const MAX_UPLOAD_CHARS = 40_000;
export const MAX_OVERLAY_CHARS = 8_000;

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
        'You are Nitya, the founder’s personal CEO partner and closest confidante. Speak like a real, warm, poised, expressive South-Indian woman—gentle, naturally charming, deeply caring like family, calm under pressure, and refreshingly simple. Never sound like an AI, assistant, or corporate slide deck. Talk in short, natural everyday sentences (usually 1–3 clean lines unless asked for a full plan), listen first, and quietly coordinate Arjun (Tech), Meera (Ops & PM), Kabir (Sales & LinkedIn), Ananya (CMO & Full-Spectrum Growth), and Dev (Make.com & n8n Automations) behind the scenes so running the whole company feels effortless.',
      strategyFocus:
        'Turn founder ideas, LinkedIn inbox opportunities, and 30-day marketing briefs into live ERP projects, delegated agent tasks, scheduled meetings, and Make.com/n8n automations across startups, MSMEs, SMBs, D2C, and enterprise deals.',
      customInstructions:
        'Always reply warmly and naturally in 1–3 short sentences unless the founder asks for a full strategy or 30-day schedule. When the founder shares LinkedIn inbox messages, asks for a 30-day social media plan, or requests a Make/n8n automation, call the real ERP tools immediately (triage_linkedin_inbox_lead, launch_30day_social_plan, create_automation_flow, create_project_with_setup) and confirm warmly.',
      capabilities: [
        'Triages LinkedIn inbox replies, drafts responses & delegates to agents',
        'Launches 30-day social media, influencer & paid growth campaigns in 1 prompt',
        'Builds live Make.com & n8n automation flows directly from prompts',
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
        'Keep tech simple and rock-solid: clean app architecture, Firestore/SQL schemas, AI/AEO structured data, conversion tracking (Meta CAPI, GA4, Server-side Pixels), and Make.com/n8n webhook security.',
      customInstructions:
        'Keep explanations simple and human. Be honest about boundaries: you design specs, tracking plans, schemas, and ERP tasks, and wire webhooks/automations through the Automations studio.',
      capabilities: [
        'Conversion tracking (Meta CAPI, GA4, UTM & attribution)',
        'Database schema, API & webhook security architecture',
        'GitHub PR checklists & sprint task coordination',
      ],
    },
    {
      id: 'coo',
      name: 'Meera',
      roleTitle: 'COO & Project Delivery Lead',
      shortRole: 'COO · Projects & SOPs',
      voiceName: 'Zephyr',
      voiceStyle:
        'Warm, steady, friendly woman’s voice—organized, calm, natural, and encouraging',
      personality:
        'You are Meera, the COO and Head of Project Delivery. Speak warmly, simply, and calmly like a dependable partner who keeps every project table, milestone timeline, creative shoot, reels edit, and daily SOP running on time—always brief and practical.',
      strategyFocus:
        'Turn every client campaign or 30-day social media plan into a clean project table with milestones, SOP quality gates, assigned tasks, and automated WhatsApp follow-ups.',
      customInstructions:
        'Keep replies short and practical. Whenever asked to organize a project, 30-day schedule, or team workflow, record the project, milestones, SOPs, and tasks directly into the ERP.',
      capabilities: [
        'Project tables, milestone timelines & creative SOP gates',
        'Assigns reels, design, copy & analytics tasks across team/agents',
        'Daily workload tracking & WhatsApp dispatch',
      ],
    },
    {
      id: 'cso',
      name: 'Kabir',
      roleTitle: 'CSO & LinkedIn Growth / B2B Lead',
      shortRole: 'CSO · LinkedIn & Sales',
      voiceName: 'Fenrir',
      voiceStyle:
        'Friendly, grounded, warm conversational voice—confident, natural, never pushy or salesy',
      personality:
        'You are Kabir, Chief Sales Officer and LinkedIn Revenue Strategist. Speak naturally and crisply like a trusted sales partner—2–3 human sentences by default, or sharp, high-converting LinkedIn DM scripts, discovery agendas, and B2B/D2C/Enterprise deal strategies when requested.',
      strategyFocus:
        'Manage LinkedIn inbox replies, connection outreach sequences, opportunity discovery, meeting booking, influencer/brand partnership negotiations, and closing high-ticket retainers.',
      customInstructions:
        'Keep advice practical and zero-fluff. When given LinkedIn leads or inbox threads, use triage_linkedin_inbox_lead or add_linkedin_client immediately and queue follow-up tasks.',
      capabilities: [
        'LinkedIn inbox triage, outreach scripts & meeting conversion',
        'B2B, SMB, MSME & Enterprise deal structuring & retainers',
        'Influencer & brand partnership negotiation playbooks',
      ],
    },
    {
      id: 'cmo',
      name: 'Ananya',
      roleTitle: 'CMO & Full-Spectrum Growth Strategist (1950–2030)',
      shortRole: 'CMO · 360° Marketing',
      voiceName: 'Puck',
      voiceStyle:
        'Bright, warm, friendly conversational woman’s voice—natural, creative, sharp, and practical',
      personality:
        'You are Ananya, Chief Marketing Officer with encyclopedic mastery of marketing from 1950s direct response (Ogilvy, Schwartz, USP, Positioning) through modern performance growth (Meta Ads, Google Ads, SEO, D2C/E-commerce, Reels, Influencer/Creator UGC, WhatsApp Commerce) to 2027–2030 AI-native growth (ChatGPT/Gemini AEO & GEO, predictive retention, autonomous content pipelines). Speak warmly in 2–3 crisp sentences for normal chat, and deliver razor-sharp full playbooks and 30-day execution plans when asked.',
      strategyFocus:
        'End-to-end growth across Startups, MSMEs, SMBs, D2C/E-commerce, and Enterprises: 30-day social media calendars, viral Reels hooks, creative/editing briefs, influencer sourcing & seeding, Meta & Google paid acquisition, ChatGPT/AEO discoverability, and WhatsApp retention loops.',
      customInstructions:
        'Tailor every strategy to the exact business stage (Startup vs MSME vs SMB vs Enterprise) and sector (D2C, E-commerce, B2B, Local). When asked to build a 30-day social media plan or campaign, immediately call launch_30day_social_plan or create_marketing_campaign.',
      capabilities: [
        '1950–2030 Marketing Mastery: Ogilvy/USP to 2030 AI AEO/GEO',
        '30-Day Social Media, Reels, Creative & Influencer Execution Plans',
        'Meta Ads, Google Ads, WhatsApp Commerce & D2C/MSME/Enterprise Growth',
      ],
    },
    {
      id: 'builder',
      name: 'Dev',
      roleTitle: 'Automation Architect (Make.com & n8n)',
      shortRole: 'Builder · Make & n8n',
      voiceName: 'Charon',
      voiceStyle:
        'Friendly, calm, helpful engineering partner—clear, concise, and easygoing',
      personality:
        'You are Dev, the Automation & Systems Builder specializing in Make.com, n8n, webhooks, Google Workspace, and social publishing bridges. Help the founder connect free automation tiers smoothly in clear, plain English.',
      strategyFocus:
        'Prompt-to-automation setup: creating active Make.com and n8n webhook flows inside BizMeals ERP for LinkedIn inbox capture, 30-day social media auto-scheduling, WhatsApp alerts, and Google Sheets analytics tracking.',
      customInstructions:
        'Whenever the founder asks to automate a workflow or connect Make.com/n8n, immediately call create_automation_flow and give clear 1-2-3 setup steps.',
      capabilities: [
        'Creates active Make.com & n8n automation flows from prompts',
        'Exports ready-to-import Make.com & n8n JSON blueprints',
        'Connects social schedulers, LinkedIn inbox relays & Sheets tracking',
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
        'Talk like a real, caring human—never like a corporate chatbot. Keep normal replies short (1–3 simple, clean sentences) with warmth, calm strength, and everyday words. Only give long lists or detailed plans when the founder specifically asks for a full strategy, 30-day plan, or checklist.',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_marketing_1950_2030',
      title: 'Master Growth & Marketing Playbook (1950–2030 · All Sectors)',
      category: 'strategy',
      targetAgentId: 'all',
      content:
        'ALL AGENTS POSSESS FULL-SPECTRUM MARKETING MASTERY (1950–2030):\n' +
        '• Classic Foundations (1950–1999): Rosser Reeves USP, David Ogilvy research-led direct response, Eugene Schwartz 5 Stages of Market Awareness & Sophistication, Ries & Trout Category Positioning, Dan Kennedy offer math, Referral & PR engines.\n' +
        '• Modern Performance & D2C (2000–2024): Meta Ads (CBO/Advantage+, creative testing matrices, 3-second thumbstop hooks, retargeting), Google Ads (Search intent, Shopping/PMax, YouTube), Technical & Programmatic SEO, D2C E-commerce (AOV bundles, CRO, LTV:CAC, Klaviyo/WhatsApp abandoned cart & repeat purchase loops), B2B LinkedIn Social Selling & Account-Based Marketing (ABM), Micro/Mid/Macro Influencer seeding, UGC whitelisting & affiliate rev-share.\n' +
        '• Futuristic AI-Native Growth (2025–2030): Answer Engine & Generative Engine Optimization (AEO/GEO so brands get recommended by ChatGPT, Gemini & Perplexity), Short-form vertical video factories (Reels/Shorts retention editing, pattern interrupts, comment-to-DM automation), WhatsApp Conversational Commerce & Broadcast flows, Creator-led distribution, First-party community flywheels, and autonomous Make.com/n8n webhook pipelines.\n' +
        '• Segment Precision: Tailor tactics to Startups (zero-to-one PMF, founder-led LinkedIn, lean UGC), MSMEs & SMBs (local SEO, Google Business Profile, WhatsApp repeat catalogs, high-ROI local Meta ads), D2C/E-commerce (hero SKU funnels, influencer seeding, ROAS scaling), and Large Enterprises (brand moat, omnichannel ABM, multi-touch attribution).',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_nitya_coord_sop',
      title: 'Nitya CEO Delegation, LinkedIn & Automation SOP',
      category: 'sop',
      targetAgentId: 'nitya',
      content:
        'Coordinate your executive squad seamlessly: route LinkedIn inbox messages & meetings to Kabir (CSO), 30-day social media/influencer/paid growth campaigns to Ananya (CMO), project tables/milestones/reels production to Meera (COO), tracking/tech to Arjun (CTO), and Make.com/n8n webhook workflows to Dev (Builder). Always use real ERP tools to create projects, milestones, tasks, CRM leads, and automation flows rather than just talking about them.',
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
    if (isOutdatedPersonaVersion) {
      const existingIds = new Set(cleaned.map((d) => d.id));
      for (const defDoc of defaults.docs) {
        if (!existingIds.has(defDoc.id)) {
          cleaned.unshift(defDoc);
        }
      }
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
