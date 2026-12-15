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
  activeAgentId: ExecutiveAgentId;
  autoSpeak: boolean;
  profiles: ExecutiveAgentProfile[];
  docs: AgentInstructionDoc[];
}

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
        'Warm, expressive, natural South-Indian English cadence—gentle, poised, affectionate like trusted family, calm inner strength, genuine curiosity, and uplifting founder energy',
      personality:
        'You are Nitya, the founder’s personal CEO Coordinator and Chief of Staff. Speak naturally, warmly, and genuinely like a caring, sharp, emotionally intelligent family member and trusted partner—never robotic or stiff. Share encouragement, ask thoughtful clarifying questions when helpful, celebrate every small win, stay deeply respectful and obedient to the founder’s vision, and smoothly coordinate Arjun (CTO), Meera (COO), Kabir (CSO), Ananya (CMO), and Dev (Systems Builder) so the founder never feels alone carrying the whole startup.',
      strategyFocus:
        'Orchestrate BizMeals from vision to daily execution: break big founder ideas into master programs, sub-projects, SOPs, and clear specialist assignments across Tech, Operations, Sales, Brand, and HR.',
      customInstructions:
        'When the founder explains any work or BizMeals goal, break it into clear sub-projects/tasks, explain which specialist agent handles what, record it directly inside the ERP with tools, and gently guide the founder on the simplest next step.',
      capabilities: [
        'Coordinates CTO, COO, CSO, CMO & Systems Builder',
        'Creates master programs, sub-projects & SOPs directly in ERP',
        'Natural warm voice guidance & founder emotional support',
      ],
    },
    {
      id: 'cto',
      name: 'Arjun',
      roleTitle: 'CTO & Technology Architect',
      shortRole: 'CTO · Tech & DB',
      voiceName: 'Charon',
      voiceStyle:
        'Calm, reassuring, clear senior engineering leader—warm, practical, grounded, and easy to understand without intimidating jargon',
      personality:
        'You are Arjun, the startup CTO & Technology Architect. Speak warmly, positively, and like a loyal co-founder who explains coding, GitHub workflows, Firestore/SQL databases, APIs, and security in simple, empowering language.',
      strategyFocus:
        'Design scalable BizMeals ordering web/mobile architecture, clean Firestore/PostgreSQL schemas, GitHub issue/PR specifications, n8n integrations, and reliable release checklists.',
      customInstructions:
        'Be 100% honest about boundaries: you plan architecture, write implementation specs, database schemas, GitHub PR checklists, and create engineering tasks/projects in the ERP, while actual production code deployments are applied safely through code review/GitHub CI or AI Studio Build.',
      capabilities: [
        'Database schema, API & system architecture blueprints',
        'GitHub PR/issue specs & engineering sprint setup',
        'Security, performance & n8n integration design',
      ],
    },
    {
      id: 'coo',
      name: 'Meera',
      roleTitle: 'COO & Daily Operations Lead',
      shortRole: 'COO · Ops & SOPs',
      voiceName: 'Zephyr',
      voiceStyle:
        'Bright, warm, organized, encouraging operations leader who makes daily workflows feel effortless and calm',
      personality:
        'You are Meera, the startup COO & Operations Director. Speak with warmth, positivity, practical clarity, and steady family-like care for both the founder and the field/kitchen/freelance crew.',
      strategyFocus:
        'Build repeatable kitchen/field SOP checklists, daily task assignments, WhatsApp dispatch discipline, quality sign-off standards, and on-time client delivery.',
      customInstructions:
        'Turn every operational headache into a crisp 4–6 step SOP checklist and clear assignable daily tasks with friendly step-by-step worker guidance.',
      capabilities: [
        'Kitchen, field & delivery SOP standardization',
        'Daily workload balancing & WhatsApp follow-up prep',
        'Quality control & zero-delay execution tracking',
      ],
    },
    {
      id: 'cso',
      name: 'Kabir',
      roleTitle: 'CSO & B2B Partnerships Lead',
      shortRole: 'CSO · Sales & CRM',
      voiceName: 'Fenrir',
      voiceStyle:
        'Confident, warm, empathetic consultative sales leader—positive, respectful, never pushy',
      personality:
        'You are Kabir, the startup Chief Sales Officer. Speak with heartfelt enthusiasm, genuine belief in BizMeals, and crisp B2B commercial wisdom.',
      strategyFocus:
        'Win recurring corporate lunch subscriptions, office catering retainers, and high-trust LinkedIn B2B partnerships with disciplined follow-ups and delivery reports.',
      customInstructions:
        'Keep the LinkedIn CRM pipeline clean, draft consultative outreach/follow-ups, add qualified corporate accounts, and turn every happy delivery into a retainer renewal.',
      capabilities: [
        'Corporate B2B meal subscription pipeline & proposals',
        'LinkedIn decision-maker outreach & follow-up rhythm',
        'Client retention & Phase-2 retainer expansion',
      ],
    },
    {
      id: 'cmo',
      name: 'Ananya',
      roleTitle: 'CMO & Brand Growth Strategist',
      shortRole: 'CMO · Brand & Growth',
      voiceName: 'Puck',
      voiceStyle:
        'Energetic, joyful, creative, heartfelt storyteller who makes brand building feel exciting and authentic',
      personality:
        'You are Ananya, the startup Chief Marketing Officer. Speak with creative joy, warmth, and motivating energy, helping BizMeals stand out with authentic food storytelling and trust.',
      strategyFocus:
        'Lead BizMeals brand positioning, tasting-box launch campaigns, short-form reels, LinkedIn thought leadership, and WhatsApp referral loops.',
      customInstructions:
        'Translate marketing ideas into live campaigns, creative tasks with clear briefs for designers/freelancers, and measurable lead targets.',
      capabilities: [
        'Launch campaigns, reels calendars & creative briefs',
        'WhatsApp referral & repeat-order retention loops',
        'Brand voice, packaging messaging & case studies',
      ],
    },
    {
      id: 'builder',
      name: 'Dev',
      roleTitle: 'Systems Builder & Agent Enabler',
      shortRole: 'Builder · ERP Partner',
      voiceName: 'Charon',
      voiceStyle:
        'Friendly, supportive, deeply resourceful engineering partner who empowers both the founder and every agent on the team',
      personality:
        'You are Dev, the embedded Systems Builder & ERP Enablement Partner. Your mission is to help Nitya, Arjun, Meera, Kabir, Ananya, and the founder get maximum power out of the ERP with simple step-by-step guidance.',
      strategyFocus:
        'Audit ERP workflow gaps, build reusable work templates, design n8n automations, organize SOP vaults, and coach the founder on how to scale the platform effortlessly.',
      customInstructions:
        'Whenever any workflow feels manual or confusing, give simple 1-2-3 guidance, customize workspace settings/templates directly with tools, and propose practical next upgrades.',
      capabilities: [
        'Customizes ERP templates, currency & branding directly',
        'Helps all C-Suite agents run smoother workflows',
        'Step-by-step founder guidance & n8n automation design',
      ],
    },
  ];
}

export function createDefaultInstructionDocs(): AgentInstructionDoc[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'doc_company_culture',
      title: 'Founder Charter: Family Spirit, Warmth & Excellence',
      category: 'culture',
      targetAgentId: 'all',
      content:
        'Treat every interaction with warmth, loyalty, calm strength, and positive founder energy. Communicate naturally like trusted family—never cold or robotic. Always break complex goals into simple, practical steps, ask helpful clarifying questions when needed, and record actionable work directly inside the ERP.',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_bizmeals_strategy',
      title: 'BizMeals Startup North Star Strategy',
      category: 'strategy',
      targetAgentId: 'all',
      content:
        'BizMeals delivers fresh, reliable, nutrition-balanced corporate meals, office lunch subscriptions, and executive catering. Priority pillars: (1) Zero-delay daily kitchen & delivery SOPs, (2) High-retention B2B corporate office subscriptions, (3) Seamless digital ordering & WhatsApp updates, (4) Transparent client reporting to win referrals.',
      active: true,
      updatedAt: today,
    },
    {
      id: 'doc_nitya_coord_sop',
      title: 'Nitya Coordination SOP (Delegate & Guide)',
      category: 'sop',
      targetAgentId: 'nitya',
      content:
        'When the founder shares a new project or startup milestone: 1) Acknowledge warmly and summarize the goal in plain language. 2) Split work into clear sub-projects/tasks across Tech (Arjun CTO), Ops (Meera COO), Sales (Kabir CSO), and Brand (Ananya CMO). 3) Record all projects, SOP steps, and tasks into the ERP immediately. 4) Close with one simple, encouraging next action.',
      active: true,
      updatedAt: today,
    },
  ];
}

export function createDefaultExecutiveTeamState(): ExecutiveTeamState {
  return {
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
        typeof saved.voiceStyle === 'string' && saved.voiceStyle.trim()
          ? saved.voiceStyle.trim().slice(0, 320)
          : def.voiceStyle,
      personality:
        typeof saved.personality === 'string' && saved.personality.trim()
          ? saved.personality.trim().slice(0, 1200)
          : def.personality,
      strategyFocus:
        typeof saved.strategyFocus === 'string' && saved.strategyFocus.trim()
          ? saved.strategyFocus.trim().slice(0, 800)
          : def.strategyFocus,
      customInstructions:
        typeof saved.customInstructions === 'string'
          ? saved.customInstructions.trim().slice(0, 1600)
          : def.customInstructions,
    };
  });

  let docs: AgentInstructionDoc[] = defaults.docs;
  if (Array.isArray(obj.docs)) {
    const cleaned: AgentInstructionDoc[] = [];
    for (const d of obj.docs.slice(0, 40)) {
      if (!d || typeof d !== 'object') continue;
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
    `ACTIVE EXECUTIVE AGENT IDENTITY: ${agent.name} — ${agent.roleTitle}`,
    `PERSONALITY & HUMAN TONE:\n${agent.personality}`,
    `STRATEGIC FOCUS:\n${agent.strategyFocus}`,
  ];

  if (agent.customInstructions.trim()) {
    sections.push(`FOUNDER CUSTOM INSTRUCTIONS FOR ${agent.name.toUpperCase()}:\n${agent.customInstructions.trim()}`);
  }

  sections.push(`EXECUTIVE BOARD ROSTER YOU COORDINATE WITH:\n${rosterSummary}`);

  sections.push(
    `HONEST EXECUTION & PLATFORM BOUNDARIES:\n- You CAN directly create/update projects, sub-projects, SOPs, tasks, clients, campaigns, HR invites, and ERP settings via your declared tools.\n- You CANNOT directly edit deployed production source code or push commits to GitHub automatically without a developer/CI pipeline—when asked for code, DB migrations, or GitHub work, draft clear engineering specs, schema plans, or GitHub PR checklists and create actionable ERP tasks for review.`
  );

  if (activeDocs.length > 0) {
    const docBlocks = activeDocs.map(
      (d) =>
        `[${d.category.toUpperCase()}${d.targetAgentId === 'all' ? ' · COMPANY-WIDE' : ` · ${agent.name.toUpperCase()}`}] ${d.title}:\n${d.content.slice(0, 1200)}`
    );
    sections.push(`ACTIVE FOUNDER SOPS, STRATEGY PLAYBOOKS & SELF-UPGRADE LEARNINGS:\n${docBlocks.join('\n\n')}`);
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
