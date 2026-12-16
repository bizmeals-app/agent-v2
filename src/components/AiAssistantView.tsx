import React, { useEffect, useState } from 'react';
import { Bot, Check, ClipboardPlus, Copy, Send } from 'lucide-react';
import {
  AdminModule,
  ProjectItem,
  SopStep,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';
import { generateSafeId, summarizeWorkspaceForAi } from '../utils/erpLogic';
import { AgentPlaybooksPanel } from './AgentPlaybooksPanel';
import { AiProjectManagerPanel, SharedAiAgentController } from './AiProjectManagerPanel';

interface AiAssistantViewProps {
  workspace: WorkspaceState;
  settings: WorkspaceSettings;
  agent: SharedAiAgentController;
  onApplySopStepsToProject: (projectId: string, steps: SopStep[]) => Promise<void>;
  onNavigateModule: (module: AdminModule, focusProjectId?: string) => void;
  onQuickWhatsApp: (memberId: string) => void;
  onOpenClientReport: (projectId: string) => void;
  initialTab?: 'agent' | 'playbooks';
  onConsumedInitialTab?: () => void;
}

type AiTabMode = 'agent' | 'playbooks' | 'advisor' | 'whatsapp' | 'sop' | 'linkedin';

interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: Exclude<AiTabMode, 'agent' | 'playbooks'>;
  text: string;
  sopSteps?: Array<{ title: string; ownerRole: string; verificationHint?: string }>;
}

const SPECIALIST_META: Record<
  Exclude<AiTabMode, 'agent' | 'playbooks'>,
  { label: string; placeholder: string; quickPrompts: string[] }
> = {
  advisor: {
    label: 'Daily Advisor',
    placeholder: 'Ask how to prioritize today, unblock freelancers, or improve team output...',
    quickPrompts: [
      'Analyze my current ERP workload and give me a prioritized action plan for today.',
      'How can I structure morning and evening routines for freelancers and field staff to cut delays?',
      'Which LinkedIn clients and projects need my immediate attention this week?',
    ],
  },
  whatsapp: {
    label: 'WhatsApp Drafter',
    placeholder: 'Describe who you are messaging and what deliverables to highlight...',
    quickPrompts: [
      'Draft a crisp morning WhatsApp check-in message for my field staff with SOP reminders.',
      'Write a polite follow-up WhatsApp message for a freelancer whose deliverable is due today.',
    ],
  },
  sop: {
    label: 'SOP Builder',
    placeholder: 'Describe the field service, client onboarding, or delivery workflow to standardize...',
    quickPrompts: [
      'Build a 6-step field inspection and client sign-off SOP for retail signage installations.',
      'Build a standard weekly LinkedIn client reporting and content approval SOP.',
    ],
  },
  linkedin: {
    label: 'LinkedIn Strategist',
    placeholder: 'Ask for LinkedIn outreach messages, proposal follow-ups, or retainer upsells...',
    quickPrompts: [
      'Write a consultative LinkedIn follow-up for Marcus Vance at Apex Solar about our proposal.',
      'Suggest a 3-touch LinkedIn outreach sequence for B2B operations and retail directors.',
    ],
  },
};

export function AiAssistantView({
  workspace,
  settings,
  agent,
  onApplySopStepsToProject,
  onNavigateModule,
  onQuickWhatsApp,
  onOpenClientReport,
  initialTab,
  onConsumedInitialTab,
}: AiAssistantViewProps) {
  const [mode, setMode] = useState<AiTabMode>(initialTab || 'agent');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [targetProjectId, setTargetProjectId] = useState<string>(workspace.projects[0]?.id || '');
  const [appliedMsgId, setAppliedMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setMode(initialTab);
      onConsumedInitialTab?.();
    }
  }, [initialTab, onConsumedInitialTab]);

  const sendSpecialistPrompt = async (textToSend: string) => {
    if (mode === 'agent' || mode === 'playbooks') return;
    const clean = textToSend.trim();
    if (!clean || loading) return;

    setError('');
    const userMsg: AiMessage = {
      id: generateSafeId('u'),
      role: 'user',
      mode,
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setPrompt('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          mode,
          context: summarizeWorkspaceForAi(workspace),
        }),
      });
      const rawBody = await res.text();
      let data: {
        reply?: string;
        sopSteps?: Array<{ title: string; ownerRole: string; verificationHint?: string }>;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawBody) as {
          reply?: string;
          sopSteps?: Array<{ title: string; ownerRole: string; verificationHint?: string }>;
          error?: string;
        };
      } catch {
        throw new Error(
          'AI backend (/api/ai/assist) is not reachable on this host. Ensure Vercel Functions are deployed with GEMINI_API_KEY configured.'
        );
      }
      if (!res.ok) {
        throw new Error(data.error || `AI request failed (${res.status})`);
      }

      const aiMsg: AiMessage = {
        id: generateSafeId('a'),
        role: 'assistant',
        mode,
        text: data.reply || 'Done.',
        sopSteps: data.sopSteps,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendSpecialistPrompt(prompt);
  };

  const handleApplySop = async (msg: AiMessage) => {
    const projId = targetProjectId || workspace.projects[0]?.id;
    if (!projId || !msg.sopSteps || msg.sopSteps.length === 0) return;
    const steps: SopStep[] = msg.sopSteps.map((s) => ({
      id: generateSafeId('sop'),
      title: s.title,
      ownerRole: s.ownerRole || 'Field Staff',
      completed: false,
      verificationNote: s.verificationHint || '',
    }));
    await onApplySopStepsToProject(projId, steps);
    setAppliedMsgId(msg.id);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure in headless environment
    }
  };

  const tabItems: Array<{ id: AiTabMode; label: string }> = [
    { id: 'agent', label: 'Nitya & Executive AI Board' },
    { id: 'playbooks', label: `Executive Playbooks & SOPs (${agent.executiveTeam.docs.length})` },
    { id: 'advisor', label: 'Daily Advisor' },
    { id: 'whatsapp', label: 'WhatsApp Drafter' },
    { id: 'sop', label: 'SOP Builder' },
    { id: 'linkedin', label: 'LinkedIn Strategist' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {settings.businessName} Executive AI Command Center
          </h2>
          <p className="text-xs text-slate-500">
            Talk naturally with Nitya (CEO Coordinator) &amp; your C-Suite AI Board equipped with 1950–2030 full-spectrum marketing mastery, LinkedIn inbox triage, 30-day social media execution, and prompt-to-Make.com/n8n automations.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div key={mode} className="erp-view-enter space-y-5">
        {mode === 'agent' ? (
          <AiProjectManagerPanel
            agent={agent}
            onNavigateModule={onNavigateModule}
            onQuickWhatsApp={onQuickWhatsApp}
            onOpenClientReport={onOpenClientReport}
            onOpenPlaybooks={() => setMode('playbooks')}
          />
        ) : mode === 'playbooks' ? (
          <AgentPlaybooksPanel
            team={agent.executiveTeam}
            bizMealsProjectCount={agent.bizMealsProjectCount}
            launchingBizMeals={agent.launchingBizMeals}
            speakingId={agent.speakingMessageId}
            onSelectAgentForChat={(id) => {
              agent.setActiveAgent(id);
              setMode('agent');
            }}
            onUpdateAgentProfile={agent.updateAgentProfile}
            onAddInstructionDoc={agent.addInstructionDoc}
            onToggleInstructionDoc={agent.toggleInstructionDoc}
            onDeleteInstructionDoc={agent.deleteInstructionDoc}
            onSpeakSample={(id, text, profile) => agent.speakMessage(id, text, profile)}
            onStopSpeaking={agent.stopSpeaking}
            onLaunchBizMealsBlueprint={agent.launchBizMealsBlueprint}
            onOpenProjects={() => onNavigateModule('projects')}
          />
        ) : (
          <>
            {/* Quick Specialist Prompts */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800">{SPECIALIST_META[mode].label} Prompts</p>
              <div className="flex flex-wrap gap-2">
                {SPECIALIST_META[mode].quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => void sendSpecialistPrompt(qp)}
                    disabled={loading}
                    className="text-left px-3 py-1.5 text-xs text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-800 border border-slate-200 rounded-md transition-colors disabled:opacity-50"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>

            {/* Specialist Conversation Feed */}
            <section className="bg-white border border-slate-200 rounded-lg flex flex-col min-h-[420px]">
              <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
                {messages.length === 0 ? (
                  <div className="py-12 text-center max-w-md mx-auto space-y-2">
                    <Bot className="w-8 h-8 text-blue-700 mx-auto" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Ready to assist your daily operations
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Choose a prompt above or switch to AI Project Manager Agent to automatically create projects, assign tasks, add clients, and configure your workspace.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`erp-list-item flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-3xl rounded-lg px-4 py-3 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-50 border border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{msg.text}</div>

                        {msg.sopSteps && msg.sopSteps.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-slate-200 space-y-3">
                            <p className="text-xs font-semibold text-slate-900">
                              Generated SOP Checklist ({msg.sopSteps.length} steps)
                            </p>
                            <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700">
                              {msg.sopSteps.map((s, idx) => (
                                <li key={idx}>
                                  <span className="font-medium text-slate-900">{s.title}</span>{' '}
                                  <span className="text-slate-500">({s.ownerRole})</span>
                                </li>
                              ))}
                            </ol>

                            {workspace.projects.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 pt-2">
                                <label htmlFor={`apply-proj-${msg.id}`} className="sr-only">
                                  Target project
                                </label>
                                <select
                                  id={`apply-proj-${msg.id}`}
                                  value={targetProjectId || workspace.projects[0]?.id}
                                  onChange={(e) => setTargetProjectId(e.target.value)}
                                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                                >
                                  {workspace.projects.map((p: ProjectItem) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void handleApplySop(msg)}
                                  disabled={appliedMsgId === msg.id}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors disabled:opacity-60"
                                >
                                  {appliedMsgId === msg.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      Added to Project SOP
                                    </>
                                  ) : (
                                    <>
                                      <ClipboardPlus className="w-3.5 h-3.5" />
                                      Save Steps to Project
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {msg.role === 'assistant' && (
                          <div className="mt-2 pt-2 border-t border-slate-200/70 flex justify-end">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-700" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {loading && (
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <Bot className="w-4 h-4 text-blue-700" />
                    Analyzing live workspace metrics and drafting response...
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg"
                  >
                    {error}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSubmit}
                className="p-4 border-t border-slate-200 flex items-center gap-2.5"
              >
                <label htmlFor="ai-prompt-input" className="sr-only">
                  Ask AI Assistant
                </label>
                <input
                  id="ai-prompt-input"
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={SPECIALIST_META[mode].placeholder}
                  className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
