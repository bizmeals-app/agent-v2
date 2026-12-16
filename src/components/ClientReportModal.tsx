import { useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Link2,
  MessageSquare,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ClientPortalRecord,
  CurrencyCode,
  DailyTaskItem,
  LinkedInClientItem,
  ProjectItem,
} from '../types';
import {
  appendPortalLinkToClientSummary,
  buildClientPortalUrl,
  evaluatePortalAccess,
  formatPortalDate,
  formatPortalDateTime,
  maskAccessToken,
  PortalExpiryOption,
} from '../utils/clientPortalLogic';
import { buildProjectClientReport, buildWhatsAppUrl, formatCurrency } from '../utils/erpLogic';

interface ClientReportModalProps {
  projects: ProjectItem[];
  initialProjectId?: string;
  tasks: DailyTaskItem[];
  clients: LinkedInClientItem[];
  clientPortals: ClientPortalRecord[];
  businessName?: string;
  currencyCode?: CurrencyCode;
  onClose: () => void;
  onPitchNextProject: (project: ProjectItem) => Promise<void>;
  onGeneratePortalLink: (params: {
    projectId: string;
    label: string;
    expiryDays: PortalExpiryOption;
    showTeamNames: boolean;
  }) => Promise<ClientPortalRecord | null>;
  onRevokePortalLink: (token: string) => Promise<void>;
  onRotatePortalLink: (token: string) => Promise<ClientPortalRecord | null>;
  onPreviewPortal: (token: string) => void;
}

export function ClientReportModal({
  projects,
  initialProjectId,
  tasks,
  clients,
  clientPortals,
  businessName = 'OpsPulse ERP',
  currencyCode = 'USD',
  onClose,
  onPitchNextProject,
  onGeneratePortalLink,
  onRevokePortalLink,
  onRotatePortalLink,
  onPreviewPortal,
}: ClientReportModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<'report' | 'portal'>('report');
  const [includeTeamNames, setIncludeTeamNames] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [pitched, setPitched] = useState(false);

  // Portal generator form state
  const [portalLabel, setPortalLabel] = useState('');
  const [expiryDays, setExpiryDays] = useState<PortalExpiryOption>(30);
  const [generating, setGenerating] = useState(false);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [revealedTokens, setRevealedTokens] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const project =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  if (!project) return null;

  const projectPortals = clientPortals
    .filter((p) => p.projectId === project.id)
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));

  const activeProjectPortals = projectPortals.filter((p) => evaluatePortalAccess(p).allowed);
  const primaryActivePortal = activeProjectPortals[0] || null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentPathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const primaryActiveUrl = primaryActivePortal
    ? buildClientPortalUrl(primaryActivePortal.token, currentOrigin, currentPathname)
    : null;

  const report = buildProjectClientReport(project, tasks, includeTeamNames);
  const shareableSummaryText = appendPortalLinkToClientSummary(
    report.clientSummaryText,
    primaryActiveUrl
  );

  const matchingClient = clients.find(
    (c) => c.company.toLowerCase() === project.clientName.toLowerCase()
  );

  const copyText = async (text: string, fieldKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored cleanly inside sandboxed frames
    }
    setCopiedField(fieldKey);
    setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 2000);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareableSummaryText);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handlePitch = async () => {
    await onPitchNextProject(project);
    setPitched(true);
  };

  const handleGeneratePortal = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await onGeneratePortalLink({
        projectId: project.id,
        label: portalLabel.trim() || `${project.clientName} Live Milestone Review`,
        expiryDays,
        showTeamNames: includeTeamNames,
      });
      setPortalLabel('');
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async (token: string) => {
    setBusyToken(token);
    try {
      await onRevokePortalLink(token);
    } finally {
      setBusyToken(null);
    }
  };

  const handleRotate = async (token: string) => {
    setBusyToken(token);
    try {
      await onRotatePortalLink(token);
    } finally {
      setBusyToken(null);
    }
  };

  const toggleRevealToken = (token: string) => {
    setRevealedTokens((prev) => ({ ...prev, [token]: !prev[token] }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-report-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-xs text-slate-500">
              {businessName} <span aria-hidden="true">·</span> Client Handover &amp; Live Milestone Portal
            </p>
            <h2 id="client-report-title" className="text-lg font-bold text-slate-900">
              {project.name}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <label htmlFor="report-project-select" className="sr-only">
              Select project for report
            </label>
            <select
              id="report-project-select"
              value={project.id}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setPitched(false);
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 max-w-[240px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close client delivery report"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Navigation Bar */}
        <div
          role="tablist"
          aria-label="Client delivery report sections"
          className="px-6 border-b border-slate-200 bg-slate-50/70 flex items-center gap-6 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'report'}
            onClick={() => setActiveTab('report')}
            className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'report'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Delivery Report
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'portal'}
            data-testid="tab-client-portal"
            onClick={() => setActiveTab('portal')}
            className={`py-3 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'portal'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Client Portal &amp; Access Tokens
            <span className="font-mono text-[11px] text-slate-500">
              ({activeProjectPortals.length} active)
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === 'report' ? (
            <>
              {/* Quick Portal Banner */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {primaryActivePortal
                        ? 'Live Client Milestone Portal Active'
                        : 'Share Real-Time Milestones with Your Client'}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {primaryActivePortal
                        ? `Token ${maskAccessToken(primaryActivePortal.token)} · Updates sync live as milestones change.`
                        : 'Generate a revocable, high-entropy access token so clients can review milestones in real time without seeing internal budgets or staff contacts.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {primaryActivePortal && primaryActiveUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => void copyText(primaryActiveUrl, 'banner-link')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        {copiedField === 'banner-link' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedField === 'banner-link' ? 'Link Copied' : 'Copy Portal Link'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewPortal(primaryActivePortal.token)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Preview Live Portal
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('portal')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {primaryActivePortal ? 'Manage Tokens' : 'Generate Portal Link'}
                  </button>
                </div>
              </div>

              {/* Executive KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <p className="text-xs text-slate-500">Deliverables Completed</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
                    {report.completionPercent}%
                    <span className="text-xs font-normal text-slate-500">
                      {' '}({report.completedTasks.length}/{report.totalTasks})
                    </span>
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <p className="text-xs text-slate-500">Field / Process SOPs</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                    {report.sopPercent}%
                    <span className="text-xs font-normal text-slate-500">
                      {' '}({report.sopCompleted}/{report.sopTotal})
                    </span>
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <p className="text-xs text-slate-500">Client Account</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                    {project.clientName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    Due {project.deadline}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <p className="text-xs text-slate-500">Project Value</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(project.budget, currencyCode)}
                  </p>
                </div>
              </div>

              {/* Toggle Internal Team Attribution vs Client-Only View */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-slate-100">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTeamNames}
                    onChange={(e) => setIncludeTeamNames(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  Show who completed each deliverable (uncheck for client-only presentation)
                </label>
                {includeTeamNames && report.contributors.length > 0 && (
                  <div className="text-xs text-slate-600">
                    Contributors:{' '}
                    {report.contributors
                      .map((c) => `${c.name} (${c.completedCount} done)`)
                      .join(' · ')}
                  </div>
                )}
              </div>

              {/* Completed Deliverables Proof Table */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Completed Work &amp; Verification Proof ({report.completedTasks.length})
                </h3>
                {report.completedTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
                    No tasks are marked completed yet for this project. Once team members submit finish details, they appear here automatically.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                          <th className="py-2.5 px-4">Deliverable &amp; Finish Summary</th>
                          {includeTeamNames && <th className="py-2.5 px-4">Completed By</th>}
                          <th className="py-2.5 px-4">Finished On</th>
                          <th className="py-2.5 px-4 text-right">Deliverable Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {report.completedTasks.map((t) => (
                          <tr key={t.id}>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                <span>{t.title}</span>
                              </div>
                              {t.completionNotes && (
                                <p className="text-slate-600 mt-1 leading-relaxed">
                                  {t.completionNotes}
                                </p>
                              )}
                            </td>
                            {includeTeamNames && (
                              <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                                {t.completedBy || t.assigneeName}
                              </td>
                            )}
                            <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                              {t.completedAt || t.dueDate}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {t.deliverableUrl ? (
                                <a
                                  href={t.deliverableUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                                >
                                  View Proof <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : (
                                <span className="text-slate-400">Recorded</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Remaining Work Snapshot */}
              {report.inProgressTasks.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    In Progress ({report.inProgressTasks.length})
                  </h3>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                    {report.inProgressTasks.map((t) => (
                      <li key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-slate-800 font-medium">{t.title}</span>
                        <span className="text-slate-500 whitespace-nowrap font-mono">
                          {includeTeamNames ? `${t.assigneeName} · ` : ''}Due {t.dueDate}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Client-Ready Shareable Text */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Ready-to-Send Client Progress Message
                  {primaryActiveUrl && (
                    <span className="font-normal text-emerald-700">
                      {' '}· Includes active live portal link
                    </span>
                  )}
                </p>
                <pre className="p-3.5 text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-lg whitespace-pre-wrap font-sans max-h-44 overflow-y-auto">
                  {shareableSummaryText}
                </pre>
              </div>
            </>
          ) : (
            <div data-testid="client-portal-generator" className="space-y-6 erp-view-enter">
              {/* Secure Link Generator Form */}
              <form
                onSubmit={handleGeneratePortal}
                className="border border-slate-200 rounded-lg p-4 sm:p-5 bg-slate-50/70 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Generate Secure Client Portal Link
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Issues a unique 192-bit cryptographic access token scoped strictly to{' '}
                      <strong className="font-semibold text-slate-800">{project.name}</strong>.
                      Milestones, SOP progress, and completed deliverables sync in real time; internal budgets, phone numbers, and private notes are never shared.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="portal-label-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Portal Label (optional)
                    </label>
                    <input
                      id="portal-label-input"
                      type="text"
                      value={portalLabel}
                      onChange={(e) => setPortalLabel(e.target.value)}
                      placeholder={`${project.clientName} Executive Milestone Review`}
                      maxLength={100}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="portal-expiry-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Token Expiration
                    </label>
                    <select
                      id="portal-expiry-select"
                      value={expiryDays === null ? 'none' : String(expiryDays)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExpiryDays(val === 'none' ? null : (Number(val) as 7 | 30 | 90));
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      <option value="7">Expires in 7 days</option>
                      <option value="30">Expires in 30 days (Recommended)</option>
                      <option value="90">Expires in 90 days</option>
                      <option value="none">No expiry (Revoke manually)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeTeamNames}
                      onChange={(e) => setIncludeTeamNames(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    Display milestone owners &amp; deliverable contributors
                  </label>

                  <button
                    type="submit"
                    disabled={generating}
                    data-testid="generate-portal-link-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {generating ? 'Issuing Token...' : 'Generate Secure Portal Link'}
                  </button>
                </div>
              </form>

              {/* Access Token Inventory */}
              <div data-testid="access-token-list" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Access Tokens for {project.name} ({projectPortals.length})
                  </h3>
                  <span className="text-xs text-slate-500">
                    Rotate or revoke any token instantly
                  </span>
                </div>

                {projectPortals.length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center space-y-1.5">
                    <KeyRound className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-800">
                      No client portal links created for this project yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Generate a secure link above to let {project.clientName} monitor milestones in real time.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {projectPortals.map((portal) => {
                      const statusEval = evaluatePortalAccess(portal);
                      const isRevealed = Boolean(revealedTokens[portal.token]);
                      const portalUrl = buildClientPortalUrl(
                        portal.token,
                        currentOrigin,
                        currentPathname
                      );
                      const isBusy = busyToken === portal.token;

                      return (
                        <li
                          key={portal.token}
                          data-testid={`portal-token-card-${statusEval.status}`}
                          className={`border rounded-lg p-4 space-y-3 transition-colors ${
                            statusEval.allowed
                              ? 'border-slate-200 border-l-4 border-l-blue-700 bg-white'
                              : 'border-slate-200 bg-slate-50/70 opacity-85'
                          }`}
                        >
                          {/* Token Header */}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <p className="text-sm font-semibold text-slate-900">
                                  {portal.label}
                                </p>
                                <span
                                  className={`text-xs font-semibold ${
                                    statusEval.status === 'active'
                                      ? 'text-emerald-700'
                                      : statusEval.status === 'expired'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {statusEval.status === 'active'
                                    ? 'Active'
                                    : statusEval.status === 'expired'
                                    ? 'Expired'
                                    : 'Revoked'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Created {formatPortalDate(portal.createdAtIso)}{' '}
                                <span aria-hidden="true">·</span>{' '}
                                {portal.expiresAtIso
                                  ? `Expires ${formatPortalDate(portal.expiresAtIso)}`
                                  : 'No expiry'}{' '}
                                <span aria-hidden="true">·</span> Last synced{' '}
                                {formatPortalDateTime(portal.updatedAtIso)}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onPreviewPortal(portal.token)}
                                data-testid="preview-live-portal-btn"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                {statusEval.allowed ? 'Open Live Portal' : 'Test Blocked View'}
                              </button>

                              {statusEval.allowed && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleRotate(portal.token)}
                                    data-testid="rotate-portal-token-btn"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    Rotate
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleRevoke(portal.token)}
                                    data-testid="revoke-portal-token-btn"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    Revoke
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Access Token & Shareable URL Grid */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            {/* Access Token View */}
                            <div className="space-y-1">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Access Token
                              </span>
                              <div className="flex items-center gap-1.5">
                                <code
                                  data-testid="portal-access-token-value"
                                  className="flex-1 min-w-0 truncate px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-800 select-all"
                                >
                                  {isRevealed ? portal.token : maskAccessToken(portal.token)}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => toggleRevealToken(portal.token)}
                                  aria-label={isRevealed ? 'Hide access token' : 'Reveal access token'}
                                  data-testid="toggle-reveal-token-btn"
                                  className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors shrink-0"
                                >
                                  {isRevealed ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyText(portal.token, `tok-${portal.token}`)
                                  }
                                  aria-label="Copy access token"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors shrink-0"
                                >
                                  {copiedField === `tok-${portal.token}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  {copiedField === `tok-${portal.token}` ? 'Copied' : 'Token'}
                                </button>
                              </div>
                            </div>

                            {/* Shareable Portal URL */}
                            <div className="space-y-1">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Shareable Portal URL
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  readOnly
                                  aria-label="Shareable client portal link"
                                  value={portalUrl}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyText(portalUrl, `url-${portal.token}`)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shrink-0 whitespace-nowrap"
                                >
                                  {copiedField === `url-${portal.token}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  {copiedField === `url-${portal.token}` ? 'Copied' : 'Copy Link'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handlePitch()}
            disabled={pitched}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {pitched ? 'Next Project Pitch Added to CRM' : 'Pitch Next Project / Retainer in CRM'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedSummary ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedSummary ? 'Copied Summary' : 'Copy Client Update'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>

            <a
              href={buildWhatsAppUrl(
                matchingClient?.whatsappPhone || '',
                shareableSummaryText
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Share via WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
