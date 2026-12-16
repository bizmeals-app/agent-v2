import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  FileUp,
  MessageSquare,
  Mic,
  Play,
  Rocket,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdminModule } from '../types';
import {
  AgentActionExecutionResult,
  PlannedAgentBundle,
} from '../utils/aiAgentExecutor';
import {
  AgentInstructionDoc,
  ExecutiveAgentId,
  ExecutiveAgentProfile,
  ExecutiveTeamState,
  getActiveDocsForAgent,
  getAgentById,
  parseUploadedInstructionFile,
} from '../utils/aiExecutiveTeam';
import { generateSafeId } from '../utils/erpLogic';
import { resolveSpeakingAgentId } from '../utils/speakingAgent';
import { AudioWaveIndicator } from './AudioWaveIndicator';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  agentId?: ExecutiveAgentId;
  agentName?: string;
  agentRole?: string;
  text: string;
  sourcePrompt?: string;
  plannedBundle?: PlannedAgentBundle;
  executionResults?: AgentActionExecutionResult[];
  applied?: boolean;
  warnings?: string[];
  unrecordedActionNotice?: boolean;
}

export interface SharedAiAgentController {
  messages: AgentChatMessage[];
  autoExecute: boolean;
  loading: boolean;
  applyingId: string | null;
  error: string;
  lastFailedPrompt: string;
  isLiveCloud: boolean;
  executiveTeam: ExecutiveTeamState;
  speakingMessageId: string | null;
  voiceError: string;
  bizMealsProjectCount: number;
  launchingBizMeals: boolean;
  setAutoExecute: (value: boolean) => void;
  setActiveAgent: (agentId: ExecutiveAgentId) => void;
  setAutoSpeak: (enabled: boolean) => void;
  updateAgentProfile: (
    agentId: ExecutiveAgentId,
    updates: Partial<ExecutiveAgentProfile>
  ) => void;
  addInstructionDoc: (doc: AgentInstructionDoc) => void;
  toggleInstructionDoc: (docId: string) => void;
  deleteInstructionDoc: (docId: string) => void;
  speakMessage: (
    id: string,
    text: string,
    profileOverride?: ExecutiveAgentProfile
  ) => Promise<void>;
  stopSpeaking: () => void;
  saveLearningFromReply: (msg: AgentChatMessage) => void;
  launchBizMealsBlueprint: () => Promise<void>;
  runCommand: (rawText: string, options?: { speakReply?: boolean }) => Promise<void>;
  applyPlannedMessage: (msgId: string, bundle: PlannedAgentBundle) => Promise<void>;
  clearMessages: () => void;
}

interface AiProjectManagerPanelProps {
  agent: SharedAiAgentController;
  compact?: boolean;
  activeModule?: AdminModule;
  onNavigateModule: (module: AdminModule, focusProjectId?: string) => void;
  onQuickWhatsApp: (memberId: string) => void;
  onOpenClientReport: (projectId: string) => void;
  onOpenPlaybooks?: () => void;
}

const MODULE_CONTEXT_PROMPTS: Partial<Record<AdminModule, Array<{ label: string; prompt: string }>>> = {
  overview: [
    {
      label: 'Nitya: Daily Board Huddle',
      prompt:
        'Hi Nitya, review all open projects, overdue tasks, SOP gaps, and LinkedIn client follow-ups right now. Coordinate Arjun (CTO), Meera (COO), Kabir (CSO), and Ananya (CMO) to give me a warm, encouraging 5-point executive plan for today without changing any records.',
    },
    {
      label: 'Create BizMeals Sub-Project',
      prompt:
        'Create a new active sub-project called "[BizMeals · Pilot] TechPark 60-Meal Corporate Launch" for TechPark Solutions with budget 9500 due in 21 days. Add 4 kitchen & delivery SOP steps and assign 2 starter tasks with friendly step-by-step guidance.',
    },
  ],
  projects: [
    {
      label: 'Add SOP Steps to Project',
      prompt:
        'Review my active projects and add 3 practical quality-assurance SOP steps to the active project that needs SOP coverage most.',
    },
    {
      label: 'New Sub-Project + Tasks',
      prompt:
        'Create a new active BizMeals sub-project with 4 clear SOP steps and assign 2 starter tasks with friendly guidance to available team members.',
    },
  ],
  daily_work: [
    {
      label: 'Assign Follow-Up Task',
      prompt:
        'Assign Priya a high-priority task to prepare our BizMeals corporate lunch tasting deck & menu visual due in 3 days with clear step-by-step guidance.',
    },
    {
      label: 'Workload Balance Audit',
      prompt:
        'Analyze who is overloaded vs available across all active tasks right now and recommend how to rebalance work today without changing records.',
    },
  ],
  clients: [
    {
      label: 'Add Corporate Account',
      prompt:
        'Add a new qualified LinkedIn corporate meal lead named Maya Lin from Vertex Tech Park with monthly value 4200 and follow-up due in 3 days.',
    },
    {
      label: 'Sales Follow-Up Plan',
      prompt:
        'Review all LinkedIn clients and marketing campaigns and give me today’s top 3 high-trust follow-up messages without changing records.',
    },
  ],
  hr: [
    {
      label: 'Create Crew Invite',
      prompt:
        'Generate a self-onboarding invite link for Field Staff in the Kitchen & Delivery Operations department.',
    },
    {
      label: 'Team Capacity Review',
      prompt:
        'Review our current team roster, roles, and open tasks to identify hiring or freelancer gaps without changing records.',
    },
  ],
  automations: [
    {
      label: 'Build Make/n8n Social Auto-Publisher',
      prompt:
        'Create an active Make.com and n8n automation flow called "30-Day Reels & Social Auto-Publisher" triggered when a task is completed to push approved creatives to Instagram, LinkedIn, Google Sheets, and WhatsApp.',
    },
    {
      label: 'LinkedIn Inbox Relay Flow',
      prompt:
        'Create an active automation flow called "LinkedIn Inbox Lead Instant Follow-Up" triggered when a client is added to dispatch WhatsApp alerts, log CRM rows in Google Sheets, and notify Kabir & Nitya.',
    },
  ],
};

const BLUEPRINT_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Launch 30-Day Social + Reels + Influencer Plan',
    prompt:
      'Launch a complete 30-day social media & marketing execution plan for our D2C growth brand across Instagram Reels, LinkedIn, Meta Ads, micro-influencers, and WhatsApp with budget 6000. Create the project with 4 weekly milestones, 6 SOPs, scheduled team tasks, campaign tracker, and a Make.com / n8n auto-publisher automation.',
  },
  {
    label: 'Build Make.com / n8n Automation Flow',
    prompt:
      'Create a new Make.com & n8n automation flow triggered on task.completed that automatically publishes approved Reels & social posts, logs analytics in Google Sheets, and sends a WhatsApp summary to the founder.',
  },
  {
    label: 'CEO: Triage LinkedIn Lead & Delegate Tasks',
    prompt:
      'Hi Nitya! Triage a warm LinkedIn inbox inquiry from Rohan Kapoor at VedaGlow D2C ($5,500/mo retainer interest in 30-day Reels + Meta Ads + influencers). Add him to LinkedIn CRM as qualified, propose a discovery meeting, and delegate follow-up tasks to our team.',
  },
  {
    label: 'CMO: 1950–2030 Full-Spectrum Growth Audit',
    prompt:
      'As Ananya (CMO · 1950–2030 Mastery), give me a crisp omnichannel growth blueprint combining timeless positioning, Meta & Google Ads ROAS structure, influencer UGC seeding, WhatsApp commerce, and 2027–2030 ChatGPT/Gemini AEO visibility without changing records.',
  },
];

const MODULE_LABELS: Record<AdminModule, string> = {
  overview: 'Overview',
  projects: 'Projects & SOPs',
  daily_work: 'Work Hub',
  clients: 'Clients CRM',
  hr: 'HR & Roster',
  sheets: 'Google Sheets',
  automations: 'Automations (n8n)',
  ai: 'AI Command',
  settings: 'Settings',
};

function renderInlineFormatting(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 text-[11px] font-mono bg-slate-200/70 text-slate-800 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAgentText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const cleanLine = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="text-blue-700 font-bold leading-5 shrink-0">·</span>
              <span className="flex-1">{renderInlineFormatting(cleanLine)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(cleanLine)}</p>;
      })}
    </div>
  );
}

export function AiProjectManagerPanel({
  agent,
  compact = false,
  activeModule,
  onNavigateModule,
  onQuickWhatsApp,
  onOpenClientReport,
  onOpenPlaybooks,
}: AiProjectManagerPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [savedLearningId, setSavedLearningId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState('');
  const inlineFileRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelledRecordRef = useRef<boolean>(false);
  const recordTimerRef = useRef<number | null>(null);

  const {
    messages,
    autoExecute,
    loading,
    applyingId,
    error,
    lastFailedPrompt,
    isLiveCloud,
    executiveTeam,
    speakingMessageId,
    voiceError,
    bizMealsProjectCount,
    launchingBizMeals,
    setAutoExecute,
    setActiveAgent,
    setAutoSpeak,
    addInstructionDoc,
    speakMessage,
    stopSpeaking,
    saveLearningFromReply,
    launchBizMealsBlueprint,
    runCommand,
    applyPlannedMessage,
    clearMessages,
  } = agent;

  const activeAgent = getAgentById(executiveTeam.profiles, executiveTeam.activeAgentId);
  const activeDocsCount = getActiveDocsForAgent(executiveTeam.docs, activeAgent.id).length;
  const speakingAgentId = resolveSpeakingAgentId(speakingMessageId, messages, activeAgent.id);

  const quickPrompts =
    compact && activeModule && MODULE_CONTEXT_PROMPTS[activeModule]
      ? MODULE_CONTEXT_PROMPTS[activeModule]!
      : compact
        ? BLUEPRINT_PROMPTS.slice(0, 2)
        : BLUEPRINT_PROMPTS;

  const cleanupMicResources = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cancelledRecordRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore teardown errors
        }
      }
      cleanupMicResources();
    };
  }, []);

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Could not read recorded audio.'));
      reader.readAsDataURL(blob);
    });

  const handleStartMic = async () => {
    if (recording || transcribing || loading) return;
    setMicError('');
    stopSpeaking();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError('Microphone recording is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        preferredMimes.find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)) ||
        '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      cancelledRecordRef.current = false;
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRecordRef.current;
        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const chunks = audioChunksRef.current.slice();
        audioChunksRef.current = [];
        cleanupMicResources();
        setRecording(false);
        setRecordSeconds(0);

        if (wasCancelled || chunks.length === 0) return;

        const audioBlob = new Blob(chunks, { type: mimeType });
        if (audioBlob.size < 400) {
          setMicError('Recording was too short. Hold and speak clearly for at least 1 second.');
          return;
        }

        void (async () => {
          setTranscribing(true);
          try {
            const audioBase64 = await blobToBase64(audioBlob);
            const res = await fetch('/api/ai/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType }),
            });
            const rawBody = await res.text();
            let data: { transcript?: string; error?: string } = {};
            try {
              data = JSON.parse(rawBody) as { transcript?: string; error?: string };
            } catch {
              throw new Error(
                'Voice transcription backend (/api/ai/transcribe) is not reachable on this host. Ensure the Node server is running with GEMINI_API_KEY.'
              );
            }
            if (!res.ok) {
              throw new Error(data.error || `Voice transcription failed (${res.status})`);
            }
            const spokenText = (data.transcript || '').trim();
            if (!spokenText) {
              setMicError('Could not hear clear speech. Please speak closer to your mic and try again.');
              return;
            }
            setPrompt('');
            await runCommand(spokenText, { speakReply: true });
          } catch (err) {
            setMicError(
              err instanceof Error ? err.message : 'Unable to transcribe voice recording.'
            );
          } finally {
            setTranscribing(false);
          }
        })();
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 54) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
            return 55;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupMicResources();
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was blocked. Allow microphone access in your browser bar and tap Mic again.'
          : 'Could not access your microphone. Check that a mic is connected and permitted.';
      setMicError(msg);
    }
  };

  const handleStopAndSendMic = () => {
    cancelledRecordRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelMic = () => {
    cancelledRecordRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupMicResources();
      setRecording(false);
      setRecordSeconds(0);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean || loading || transcribing) return;
    setPrompt('');
    void runCommand(clean);
  };

  const handleInlineSopUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice('');
    try {
      const rawText = await file.text();
      const parsed = parseUploadedInstructionFile(file.name, rawText);
      if (!parsed.ok || !parsed.content) {
        setUploadNotice(parsed.error || 'Could not read SOP file.');
        return;
      }
      addInstructionDoc({
        id: generateSafeId('doc'),
        title: parsed.title || file.name,
        category: 'sop',
        targetAgentId: activeAgent.id,
        content: parsed.content,
        sourceFileName: file.name,
        active: true,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
      setUploadNotice(`Uploaded "${parsed.title}" directly to ${activeAgent.name}'s active SOPs.`);
      setTimeout(() => setUploadNotice(''), 4000);
    } catch {
      setUploadNotice('Could not read uploaded file.');
    } finally {
      if (inlineFileRef.current) inlineFileRef.current.value = '';
    }
  };

  return (
    <div className={`flex flex-col ${compact ? 'h-full' : 'space-y-5'}`}>
      {/* Executive Agent Switcher + Mode Controls */}
      <div
        className={`${
          compact
            ? 'px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0'
            : 'bg-white border border-slate-200 rounded-lg p-5 space-y-4'
        }`}
      >
        {/* 1-Click C-Suite Agent Selector */}
        <div
          role="tablist"
          aria-label="Select active Executive AI Agent"
          className="flex flex-wrap items-center gap-1.5"
        >
          {executiveTeam.profiles.map((p) => {
            const isSelected = p.id === activeAgent.id;
            const isSpeakingTab = speakingAgentId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveAgent(p.id)}
                className={`inline-flex items-center gap-1.5 ${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'} font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>
                  {p.name}{' '}
                  <span className={isSelected ? 'text-blue-100' : 'text-slate-400'}>
                    · {p.shortRole.split('·')[0].trim()}
                  </span>
                </span>
                {isSpeakingTab && (
                  <AudioWaveIndicator
                    size="sm"
                    tone={isSelected ? 'white' : 'blue'}
                    label={`${p.name} is speaking`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-slate-900`}>
                {activeAgent.name} — {activeAgent.roleTitle}
              </h3>
              {speakingAgentId === activeAgent.id && (
                <AudioWaveIndicator
                  size="sm"
                  label={`${activeAgent.name} is speaking`}
                />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Grounded in <span className="font-mono font-medium text-slate-700">{activeDocsCount}</span> active SOP/strategy doc(s) · Voice: <span className="font-mono text-slate-700">{activeAgent.voiceName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoSpeak(!executiveTeam.autoSpeak)}
              aria-pressed={executiveTeam.autoSpeak}
              title="Automatically read AI replies aloud in natural Gemini voice"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                executiveTeam.autoSpeak
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {executiveTeam.autoSpeak ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              {executiveTeam.autoSpeak ? 'Voice: On' : 'Auto-Voice'}
            </button>

            {onOpenPlaybooks && (
              <button
                type="button"
                onClick={onOpenPlaybooks}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-blue-700" />
                SOPs &amp; Board
              </button>
            )}

            <div
              role="group"
              aria-label="AI action execution mode"
              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
            >
              <button
                type="button"
                onClick={() => setAutoExecute(true)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  autoExecute ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Auto-Execute
              </button>
              <button
                type="button"
                onClick={() => setAutoExecute(false)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  !autoExecute ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Review
              </button>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearMessages}
                aria-label="Clear agent conversation"
                className="p-1.5 text-slate-400 hover:text-slate-700 border border-slate-200 rounded-md bg-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Quick Blueprint Prompts + 1-Click BizMeals Launch */}
        <div className="flex flex-wrap gap-1.5">
          {bizMealsProjectCount < 6 && (
            <button
              type="button"
              disabled={launchingBizMeals}
              onClick={() => void launchBizMealsBlueprint()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors disabled:opacity-50"
            >
              <Rocket className="w-3 h-3 shrink-0" />
              <span>
                {launchingBizMeals ? 'Launching BizMeals...' : 'Launch BizMeals Master + 5 Sub-Projects'}
              </span>
            </button>
          )}
          {quickPrompts.map((bp) => (
            <button
              key={bp.label}
              type="button"
              disabled={loading}
              onClick={() => void runCommand(bp.prompt)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-blue-50 hover:text-blue-800 border border-slate-200 rounded-md transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3 text-blue-700 shrink-0" />
              <span>{bp.label}</span>
            </button>
          ))}
        </div>

        {uploadNotice && (
          <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-md">
            {uploadNotice}
          </div>
        )}
      </div>

      {/* Live Conversation & Action Ledger */}
      <section
        className={`${
          compact
            ? 'flex-1 flex flex-col min-h-0 bg-white'
            : 'bg-white border border-slate-200 rounded-lg flex flex-col min-h-[460px]'
        }`}
      >
        <div
          className={`flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto ${
            compact ? 'min-h-0' : 'max-h-[560px]'
          }`}
        >
          {messages.length === 0 ? (
            <div className="py-8 text-center max-w-lg mx-auto space-y-3">
              <Bot className="w-8 h-8 text-blue-700 mx-auto" />
              <h4 className="text-sm font-semibold text-slate-900">
                Talk naturally with {activeAgent.name} ({activeAgent.roleTitle})
              </h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ask for a 30-day social media &amp; influencer plan, paste a LinkedIn inbox inquiry for CEO triage &amp; meeting delegation, build a Make.com/n8n automation from a prompt, or request 1950–2030 growth strategy across Startup, MSME, SMB, D2C, and Enterprise channels.
              </p>
              <div className="pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Nitya · CEO &amp; LinkedIn
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Ananya · CMO 1950–2030
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Kabir · Sales &amp; Outreach
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Meera · 30-Day PM &amp; SOPs
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Dev · Make.com &amp; n8n
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-md">
                  Arjun · CTO &amp; MarTech
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const executedCount =
                msg.executionResults?.filter((r) => r.status === 'executed').length || 0;
              const failedCount =
                msg.executionResults?.filter((r) => r.status === 'failed').length || 0;
              const isSpeakingThis = speakingMessageId === msg.id;
              const msgProfile = msg.agentId
                ? getAgentById(executiveTeam.profiles, msg.agentId)
                : activeAgent;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-3xl w-full sm:w-auto rounded-lg px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="mb-1.5 pb-1.5 border-b border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-blue-800 truncate">
                            {msg.agentName || activeAgent.name}{' '}
                            <span className="font-normal text-slate-500">
                              · {msg.agentRole || activeAgent.roleTitle}
                            </span>
                          </span>
                          {isSpeakingThis && (
                            <AudioWaveIndicator
                              size="sm"
                              showLabel={!compact}
                              label={`${msg.agentName || activeAgent.name} is speaking`}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isSpeakingThis) {
                                stopSpeaking();
                              } else {
                                void speakMessage(msg.id, msg.text, msgProfile);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded transition-colors ${
                              isSpeakingThis
                                ? 'text-blue-800 bg-blue-50 border-blue-200 hover:bg-blue-100'
                                : 'text-slate-600 hover:text-blue-800 bg-white border-slate-200'
                            }`}
                          >
                            {isSpeakingThis ? (
                              <>
                                <VolumeX className="w-3 h-3 text-blue-700" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3 text-blue-700" />
                                Listen
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              saveLearningFromReply(msg);
                              setSavedLearningId(msg.id);
                              setTimeout(
                                () => setSavedLearningId((prev) => (prev === msg.id ? null : prev)),
                                2000
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-emerald-800 bg-white border border-slate-200 rounded transition-colors"
                          >
                            {savedLearningId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                Saved
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3 h-3" />
                                Upgrade Memory
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {msg.role === 'assistant' ? (
                      <FormattedAgentText text={msg.text} />
                    ) : (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    )}

                    {/* Guardrail Notice when user asked to create/assign but no tool ran */}
                    {msg.role === 'assistant' && msg.unrecordedActionNotice && (
                      <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <span>
                            No project or task was recorded in this reply. Click Retry to record it directly into the ERP.
                          </span>
                        </div>
                        {msg.sourcePrompt && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void runCommand(
                                `Execute immediately using tools and save to the workspace: ${msg.sourcePrompt}`
                              )
                            }
                            className="px-2.5 py-1 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded transition-colors shrink-0 self-start sm:self-auto"
                          >
                            Retry &amp; Record
                          </button>
                        )}
                      </div>
                    )}

                    {/* Executed / Planned Actions Ledger */}
                    {msg.executionResults && msg.executionResults.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {msg.applied
                              ? `Executed Workspace Actions (${executedCount}/${msg.executionResults.length} recorded)`
                              : `Planned Actions Ready to Apply (${msg.executionResults.length})`}
                          </p>
                          {!msg.applied && msg.plannedBundle && (
                            <button
                              type="button"
                              disabled={applyingId === msg.id}
                              onClick={() =>
                                void applyPlannedMessage(msg.id, msg.plannedBundle!)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors disabled:opacity-50"
                            >
                              <Play className="w-3 h-3" />
                              {applyingId === msg.id ? 'Applying...' : 'Apply Plan Now'}
                            </button>
                          )}
                        </div>

                        <ul className="space-y-2">
                          {msg.executionResults.map((act) => (
                            <li
                              key={act.actionId}
                              className="bg-white border border-slate-200 rounded-md p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                            >
                              <div className="min-w-0 flex items-start gap-2">
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                                    act.status === 'executed'
                                      ? 'text-emerald-700'
                                      : act.status === 'failed'
                                        ? 'text-red-700'
                                        : 'text-amber-600'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900">
                                    {act.summary}
                                  </p>
                                  <p
                                    className={`text-[11px] mt-0.5 ${
                                      act.status === 'failed' ? 'text-red-700' : 'text-slate-500'
                                    }`}
                                  >
                                    {act.details}
                                  </p>
                                </div>
                              </div>

                              {act.status === 'executed' && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {act.whatsappMemberId && (
                                    <button
                                      type="button"
                                      onClick={() => onQuickWhatsApp(act.whatsappMemberId!)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded transition-colors whitespace-nowrap"
                                    >
                                      <MessageSquare className="w-3 h-3" />
                                      WhatsApp Brief
                                    </button>
                                  )}
                                  {act.reportProjectId && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenClientReport(act.reportProjectId!)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                                    >
                                      Client Report
                                    </button>
                                  )}
                                  {act.targetModule && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateModule(act.targetModule!, act.focusProjectId)
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                                    >
                                      {MODULE_LABELS[act.targetModule]}
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.warnings && msg.warnings.length > 0 && (
                      <div className="mt-2 text-[11px] text-amber-800">
                        {msg.warnings.join(' ')}
                      </div>
                    )}

                    {msg.applied && executedCount > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] font-medium">
                        <span className="inline-flex items-center gap-1.5 text-emerald-800">
                          <Check className="w-3.5 h-3.5" />
                          {isLiveCloud
                            ? 'Recorded in Cloud Firestore Database'
                            : 'Recorded & saved locally in this browser (Sign in with Google to sync across devices)'}
                        </span>
                        {failedCount > 0 && (
                          <span className="text-red-700">{failedCount} item(s) failed</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {transcribing && (
            <div className="text-xs text-blue-800 flex items-center gap-2 py-1">
              <Mic className="w-4 h-4 text-blue-700 animate-pulse" />
              Listening complete — transcribing your voice for {activeAgent.name}...
            </div>
          )}

          {loading && (
            <div className="text-xs text-slate-600 flex items-center gap-2 py-1">
              <Bot className="w-4 h-4 text-blue-700" />
              {activeAgent.name} is coordinating your board and preparing the workspace setup...
            </div>
          )}

          {micError && (
            <div
              role="alert"
              className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg flex items-center justify-between gap-2"
            >
              <span>{micError}</span>
              <button
                type="button"
                onClick={() => setMicError('')}
                aria-label="Dismiss microphone notice"
                className="text-amber-700 hover:text-amber-900 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {voiceError && (
            <div
              role="alert"
              className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg"
            >
              Voice playback: {voiceError}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3"
            >
              <span>{error}</span>
              {lastFailedPrompt && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runCommand(lastFailedPrompt)}
                  className="px-2.5 py-1 text-xs font-semibold text-red-800 bg-white border border-red-300 hover:bg-red-100 rounded transition-colors shrink-0"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Command Input Bar + Voice Mic + Quick Inline SOP File Upload */}
        <form
          onSubmit={handleSubmit}
          className="p-3.5 sm:p-4 border-t border-slate-200 flex items-center gap-2 bg-white shrink-0"
        >
          <input
            ref={inlineFileRef}
            type="file"
            accept=".txt,.md,.csv,.json"
            onChange={(e) => void handleInlineSopUpload(e)}
            className="sr-only"
            id={compact ? 'drawer-inline-sop-upload' : 'main-inline-sop-upload'}
          />
          {recording ? (
            <div className="flex-1 flex items-center justify-between gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
                <span className="text-xs font-semibold text-red-800 truncate">
                  Listening to you for {activeAgent.name} · 0:{String(recordSeconds).padStart(2, '0')}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCancelMic}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStopAndSendMic}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop &amp; Send
                </button>
              </div>
            </div>
          ) : (
            <>
              <label
                htmlFor={compact ? 'drawer-inline-sop-upload' : 'main-inline-sop-upload'}
                title={`Upload a .txt, .md, .csv, or .json SOP directly to ${activeAgent.name}`}
                aria-label={`Upload SOP file for ${activeAgent.name}`}
                className="p-2.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 border border-slate-300 rounded-lg cursor-pointer transition-colors shrink-0"
              >
                <FileUp className="w-4 h-4" />
              </label>
              <button
                type="button"
                disabled={loading || transcribing}
                onClick={() => void handleStartMic()}
                title={`Speak naturally to ${activeAgent.name} using your microphone`}
                aria-label={`Start voice input for ${activeAgent.name}`}
                className="p-2.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-300 rounded-lg transition-colors shrink-0 disabled:opacity-40"
              >
                <Mic className="w-4 h-4" />
              </button>
              <label htmlFor={compact ? 'drawer-ai-prompt' : 'agent-prompt-input'} className="sr-only">
                Message {activeAgent.name}
              </label>
              <input
                id={compact ? 'drawer-ai-prompt' : 'agent-prompt-input'}
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={transcribing}
                placeholder={`Talk or type to ${activeAgent.name} (${activeAgent.shortRole})...`}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || transcribing || !prompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
