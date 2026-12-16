import React, { useState } from 'react';
import {
  Bot,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { DailyTaskItem, LinkedInClientItem, ProjectItem, TeamMemberItem } from '../types';
import { apiFetch, parseJsonResponse } from '../utils/apiClient';
import { formatCurrency, generateSafeId } from '../utils/erpLogic';
import { WorkspaceLaunchTarget } from './GoogleWorkspaceSuiteView';

export interface LinkedInTriageResult {
  senderName: string;
  company: string;
  intentCategory: 'hot_meeting' | 'partnership_influencer' | 'warm_nurture' | 'support_other';
  opportunityScore: number;
  recommendedStage: LinkedInClientItem['stage'];
  estimatedMonthlyValue: number;
  ceoSummary: string;
  draftReply: string;
  meetingTitle: string;
  meetingAgenda: string;
  suggestedNextFollowUp: string;
  delegatedTasks: Array<{
    title: string;
    assigneeRole: string;
    priority: DailyTaskItem['priority'];
    dueDate: string;
    guidance: string;
  }>;
}

interface LinkedInInboxCopilotProps {
  ownerId: string;
  currencyCode?: 'USD' | 'INR' | 'EUR' | 'GBP' | 'AED';
  projects: ProjectItem[];
  teamMembers: TeamMemberItem[];
  clients: LinkedInClientItem[];
  onCreateClient: (client: LinkedInClientItem) => Promise<void>;
  onCreateTask?: (task: DailyTaskItem) => Promise<void>;
  onOpenGoogleWorkspace?: (target: WorkspaceLaunchTarget) => void;
}

const SAMPLE_INBOX_MESSAGES = [
  {
    label: 'D2C Founder Seeking 30-Day Growth',
    senderName: 'Rohan Kapoor',
    company: 'VedaGlow D2C Skincare',
    linkedinUrl: 'https://www.linkedin.com/in/rohankapoor-vedaglow',
    messageText:
      'Hey! Saw your case study on scaling D2C brands with Reels, micro-influencers, and Meta Ads. We are doing $35k/mo right now and want a full 30-day social media + paid ads + WhatsApp retention team starting next week. Are you free Thursday at 3 PM to discuss scope and pricing?',
  },
  {
    label: 'B2B Outreach Warm Reply',
    senderName: 'Meenakshi Iyer',
    company: 'CloudScale Logistics',
    linkedinUrl: 'https://www.linkedin.com/in/meenakshi-iyer-cloudscale',
    messageText:
      'Thanks for connecting! Your note about LinkedIn ABM and ChatGPT/AEO search visibility caught my eye. We are launching our Q1 enterprise fleet product across India and UAE and need a marketing + automation partner. Can you send a quick overview and book a 20-min call with our VP?',
  },
];

const INTENT_LABELS: Record<LinkedInTriageResult['intentCategory'], string> = {
  hot_meeting: 'Hot Meeting Opportunity',
  partnership_influencer: 'Partnership / Influencer',
  warm_nurture: 'Warm Pipeline Nurture',
  support_other: 'General Inquiry',
};

export function LinkedInInboxCopilot({
  ownerId,
  currencyCode = 'USD',
  projects,
  teamMembers,
  clients,
  onCreateClient,
  onCreateTask,
  onOpenGoogleWorkspace,
}: LinkedInInboxCopilotProps) {
  const [senderName, setSenderName] = useState('');
  const [company, setCompany] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [messageText, setMessageText] = useState('');
  const [founderGoal, setFounderGoal] = useState(
    'Qualify the deal, draft a warm human LinkedIn reply, propose a discovery meeting, and delegate prep tasks to agents/team.'
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LinkedInTriageResult | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [copiedReply, setCopiedReply] = useState(false);
  const [appliedToErp, setAppliedToErp] = useState(false);
  const [applying, setApplying] = useState(false);

  const loadSample = (sample: (typeof SAMPLE_INBOX_MESSAGES)[number]) => {
    setSenderName(sample.senderName);
    setCompany(sample.company);
    setLinkedinUrl(sample.linkedinUrl);
    setMessageText(sample.messageText);
    setError('');
    setResult(null);
    setAppliedToErp(false);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (messageText.trim().length < 8) {
      setError('Paste a LinkedIn inbox message or connection reply first.');
      return;
    }

    setAnalyzing(true);
    setAppliedToErp(false);
    try {
      const resp = await apiFetch('/api/ai/linkedin-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: messageText.trim(),
          senderName: senderName.trim(),
          company: company.trim(),
          linkedinUrl: linkedinUrl.trim(),
          goal: founderGoal.trim(),
          workspaceContext: {
            teamMembers: teamMembers.map((m) => ({
              fullName: m.fullName,
              role: m.role,
              department: m.department,
            })),
            existingClientsCount: clients.length,
            activeProjects: projects.slice(0, 6).map((p) => p.name),
          },
        }),
      });
      const data = await parseJsonResponse<{ triage?: Partial<LinkedInTriageResult>; error?: string }>(
        resp,
        '/api/ai/linkedin-triage'
      );
      if (!resp.ok || !data.triage) {
        throw new Error(data.error || 'Could not analyze LinkedIn message right now.');
      }

      const raw = data.triage;
      const validStages = new Set<LinkedInClientItem['stage']>([
        'outreach',
        'qualified',
        'proposal',
        'active_client',
        'retainer',
      ]);
      const validIntents = new Set<LinkedInTriageResult['intentCategory']>([
        'hot_meeting',
        'partnership_influencer',
        'warm_nurture',
        'support_other',
      ]);
      const defaultDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

      const normalized: LinkedInTriageResult = {
        senderName: String(raw.senderName || senderName || 'LinkedIn Contact').trim().slice(0, 120),
        company: String(raw.company || company || 'Prospect Company').trim().slice(0, 120),
        intentCategory: validIntents.has(raw.intentCategory as LinkedInTriageResult['intentCategory'])
          ? (raw.intentCategory as LinkedInTriageResult['intentCategory'])
          : 'hot_meeting',
        opportunityScore: Math.max(0, Math.min(100, Number(raw.opportunityScore) || 80)),
        recommendedStage: validStages.has(raw.recommendedStage as LinkedInClientItem['stage'])
          ? (raw.recommendedStage as LinkedInClientItem['stage'])
          : 'qualified',
        estimatedMonthlyValue: Math.max(0, Number(raw.estimatedMonthlyValue) || 3500),
        ceoSummary: String(raw.ceoSummary || 'Strong inbound commercial opportunity ready for discovery call.').trim(),
        draftReply: String(raw.draftReply || '').trim(),
        meetingTitle: String(raw.meetingTitle || `Discovery Call — ${company || 'LinkedIn Opportunity'}`).trim(),
        meetingAgenda: String(raw.meetingAgenda || 'Review growth goals, 30-day roadmap, and deliverables.').trim(),
        suggestedNextFollowUp:
          typeof raw.suggestedNextFollowUp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.suggestedNextFollowUp)
            ? raw.suggestedNextFollowUp
            : defaultDate,
        delegatedTasks: Array.isArray(raw.delegatedTasks)
          ? raw.delegatedTasks.slice(0, 4).map((t) => ({
              title: String(t.title || 'Follow up on LinkedIn opportunity').trim().slice(0, 180),
              assigneeRole: String(t.assigneeRole || 'Sales / Marketing').trim().slice(0, 60),
              priority: (['low', 'medium', 'high', 'urgent'].includes(String(t.priority))
                ? t.priority
                : 'high') as DailyTaskItem['priority'],
              dueDate:
                typeof t.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)
                  ? t.dueDate
                  : defaultDate,
              guidance: String(t.guidance || '').trim().slice(0, 600),
            }))
          : [],
      };

      setResult(normalized);
      setReplyDraft(normalized.draftReply);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach CEO Agent triage service.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopyReply = async () => {
    try {
      await navigator.clipboard.writeText(replyDraft);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedReply(true);
    setTimeout(() => setCopiedReply(false), 2000);
  };

  const handleApplyToErp = async () => {
    if (!result || applying) return;
    setApplying(true);
    try {
      const client: LinkedInClientItem = {
        id: generateSafeId('cli'),
        name: result.senderName,
        company: result.company,
        linkedinUrl: linkedinUrl.trim().startsWith('http')
          ? linkedinUrl.trim().slice(0, 260)
          : 'https://www.linkedin.com',
        whatsappPhone: '',
        email: '',
        stage: result.recommendedStage,
        monthlyValue: result.estimatedMonthlyValue,
        nextFollowUp: result.suggestedNextFollowUp,
        notes: `${result.ceoSummary} · Meeting: ${result.meetingTitle}`.slice(0, 1000),
        ownerId,
      };
      await onCreateClient(client);

      if (onCreateTask && result.delegatedTasks.length > 0) {
        const primaryProject = projects[0];
        for (const dt of result.delegatedTasks) {
          const hint = dt.assigneeRole.toLowerCase();
          const matchedMember =
            teamMembers.find((m) =>
              `${m.role} ${m.department} ${m.skills} ${m.fullName}`.toLowerCase().includes(hint)
            ) ||
            teamMembers.find((m) => m.role !== 'admin') ||
            teamMembers[0];

          await onCreateTask({
            id: generateSafeId('tsk'),
            title: dt.title,
            projectId: primaryProject?.id || 'proj_linkedin_ops',
            projectName: primaryProject?.name || 'LinkedIn Opportunity Pipeline',
            assigneeId: matchedMember?.userId || ownerId,
            assigneeName: matchedMember?.fullName || dt.assigneeRole || 'Operations Lead',
            assigneePhone: matchedMember?.whatsappPhone || '+15550100000',
            priority: dt.priority,
            status: 'assigned',
            dueDate: dt.dueDate,
            workNotes: `Delegated by Nitya (CEO Agent) from LinkedIn inbox (${result.senderName} · ${result.company}).`,
            guidance: dt.guidance || result.meetingAgenda,
            ownerId,
          });
        }
      }
      setAppliedToErp(true);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div data-testid="linkedin-inbox-copilot" className="space-y-6 erp-view-enter">
      {/* Intro & Safe Sync Architecture Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">
              LinkedIn Inbox &amp; Opportunity CEO Copilot
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
            Paste any LinkedIn DM, outreach reply, or partnership inquiry below—or forward LinkedIn inbox emails automatically via Make.com / n8n into the Automations webhook. Nitya (CEO) &amp; Kabir (CSO) score the opportunity, draft a human reply, prepare your Google Calendar meeting, and delegate tasks to your agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {SAMPLE_INBOX_MESSAGES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => loadSample(sample)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              Load Sample: {sample.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Inbox Message Input */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 self-start"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            1. Paste LinkedIn Inbox Message or Outreach Reply
          </h3>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="li-sender" className="block text-xs font-medium text-slate-700 mb-1">
                Sender Name (optional)
              </label>
              <input
                id="li-sender"
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Auto-detected if blank"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="li-company" className="block text-xs font-medium text-slate-700 mb-1">
                Company (optional)
              </label>
              <input
                id="li-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Auto-detected if blank"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="li-url" className="block text-xs font-medium text-slate-700 mb-1">
              LinkedIn Profile URL (optional)
            </label>
            <input
              id="li-url"
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div>
            <label htmlFor="li-msg" className="block text-xs font-medium text-slate-700 mb-1">
              LinkedIn Inbox Thread / Reply *
            </label>
            <textarea
              id="li-msg"
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Paste the prospect's LinkedIn message, connection reply, or partnership inquiry here..."
              className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div>
            <label htmlFor="li-goal" className="block text-xs font-medium text-slate-700 mb-1">
              CEO Agent Objective
            </label>
            <input
              id="li-goal"
              type="text"
              value={founderGoal}
              onChange={(e) => setFounderGoal(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing}
            data-testid="analyze-linkedin-inbox-btn"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {analyzing ? 'Nitya (CEO) is Analyzing Opportunity...' : 'Analyze with CEO Agent (Nitya)'}
          </button>
        </form>

        {/* Right: Structured CEO Assessment, Reply, Meeting & Delegation */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          {!result ? (
            <div className="py-12 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <Bot className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Ready to triage your LinkedIn inbox
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Paste any incoming message or load a sample on the left. Nitya will score the deal, write a natural reply, prepare a Google Calendar meeting invite, and generate delegated tasks for Kabir, Ananya, and Meera.
              </p>
            </div>
          ) : (
            <div data-testid="linkedin-triage-result" className="space-y-5 erp-view-enter">
              {/* Top Score & Executive Summary */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs text-blue-700 font-semibold">
                    {INTENT_LABELS[result.intentCategory]} · Recommended Stage: {result.recommendedStage.replace('_', ' ')}
                  </p>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {result.senderName}{' '}
                    <span className="font-normal text-slate-500">· {result.company}</span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{result.ceoSummary}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Opportunity Score</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                      {result.opportunityScore}/100
                    </p>
                  </div>
                  <div className="text-right pl-3 border-l border-slate-200">
                    <p className="text-[11px] text-slate-500">Est. Value</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {formatCurrency(result.estimatedMonthlyValue, currencyCode)}/mo
                    </p>
                  </div>
                </div>
              </div>

              {/* Ready-to-Send LinkedIn Reply */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="li-draft-reply" className="text-xs font-semibold text-slate-900">
                    Ready-to-Send LinkedIn Reply
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyReply()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                  >
                    {copiedReply ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedReply ? 'Copied Reply' : 'Copy Reply'}
                  </button>
                </div>
                <textarea
                  id="li-draft-reply"
                  rows={4}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs leading-relaxed bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              {/* Meeting Proposal + Calendar Shortcut */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-slate-900">{result.meetingTitle}</p>
                  <p className="text-xs text-slate-600">{result.meetingAgenda}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Suggested follow-up / call date: {result.suggestedNextFollowUp}
                  </p>
                </div>
                {onOpenGoogleWorkspace && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenGoogleWorkspace({
                        tab: 'calendar_gmail',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Book in Google Calendar
                  </button>
                )}
              </div>

              {/* Delegated Agent / Team Tasks */}
              {result.delegatedTasks.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-900">
                    CEO Delegation Plan ({result.delegatedTasks.length} Tasks Ready)
                  </h4>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                    {result.delegatedTasks.map((t, idx) => (
                      <li key={idx} className="p-3 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{t.title}</span>
                          <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {t.assigneeRole} · Due {t.dueDate}
                          </span>
                        </div>
                        {t.guidance && <p className="text-slate-600">{t.guidance}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* One-Click Apply CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Records lead in LinkedIn CRM &amp; dispatches delegated tasks to Work Hub.
                </span>
                <button
                  type="button"
                  disabled={applying || appliedToErp}
                  onClick={() => void handleApplyToErp()}
                  data-testid="apply-linkedin-triage-btn"
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    appliedToErp
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {appliedToErp ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Saved to CRM &amp; Delegated Tasks
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      {applying ? 'Saving...' : 'Add to CRM & Delegate All Tasks'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Zero-Ban Free LinkedIn Inbox Automation Note */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600">
        <div className="flex items-start gap-2.5">
          <Send className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-slate-900">Auto-Capture LinkedIn Inbox Safely (Make.com / n8n):</strong>{' '}
            LinkedIn prohibits unofficial inbox scraping bots. The safe industry workflow is connecting Gmail (watching LinkedIn message notification emails) in free-tier Make.com or n8n to POST new replies straight into your BizMeals <code className="font-mono text-slate-800">/api/n8n/incoming</code> webhook for automatic CEO triage.
          </p>
        </div>
      </div>
    </div>
  );
}
