import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Megaphone,
  Send,
  Users,
  Workflow,
} from 'lucide-react';
import { DailyTaskItem, TeamMemberItem, WorkspaceSettings } from '../types';
import { EmployeeWorkloadSummary, formatRoleLabel, generateSafeId } from '../utils/erpLogic';
import {
  BroadcastAudiencePreset,
  BroadcastBatchRecord,
  BroadcastMessageMode,
  buildBulkWhatsAppBatch,
  formatBroadcastDigestText,
  selectAudienceMemberIds,
  validateBroadcastConfig,
} from '../utils/whatsappBroadcast';

const BROADCAST_HISTORY_KEY = 'opspulse_wa_broadcast_history_v1';

interface BulkWhatsAppBroadcastPanelProps {
  teamMembers: TeamMemberItem[];
  tasks: DailyTaskItem[];
  workloadSummaries: EmployeeWorkloadSummary[];
  settings: WorkspaceSettings;
  onLogBroadcastToTasks: (memberUserIds: string[]) => Promise<void>;
  onDispatchBulkN8n?: (batch: BroadcastBatchRecord) => void;
  hasActiveN8nWorkflows?: boolean;
}

function loadBroadcastHistory(): BroadcastBatchRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BROADCAST_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as BroadcastBatchRecord[]).slice(0, 15) : [];
  } catch {
    return [];
  }
}

const AUDIENCE_PRESETS: Array<{ id: BroadcastAudiencePreset; label: string }> = [
  { id: 'open_work', label: 'With Open Work' },
  { id: 'needs_followup', label: 'Needs Follow-Up' },
  { id: 'freelancers', label: 'Freelancers' },
  { id: 'field_staff', label: 'Field Staff' },
  { id: 'all_active', label: 'All Active Team' },
];

export function BulkWhatsAppBroadcastPanel({
  teamMembers,
  tasks,
  workloadSummaries,
  settings,
  onLogBroadcastToTasks,
  onDispatchBulkN8n,
  hasActiveN8nWorkflows = false,
}: BulkWhatsAppBroadcastPanelProps) {
  const sortedSummaries = useMemo(() => {
    return [...workloadSummaries].sort((a, b) => {
      const aOpen = a.activeTasks.length + a.submittedTasks.length;
      const bOpen = b.activeTasks.length + b.submittedTasks.length;
      if (bOpen !== aOpen) return bOpen - aOpen;
      return Number(b.needsFollowUp) - Number(a.needsFollowUp);
    });
  }, [workloadSummaries]);

  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(() => {
    const openIds = selectAudienceMemberIds(workloadSummaries, 'open_work');
    return openIds.length > 0 ? openIds : selectAudienceMemberIds(workloadSummaries, 'all_active');
  });
  const [activePreset, setActivePreset] = useState<BroadcastAudiencePreset | null>('open_work');
  const [mode, setMode] = useState<BroadcastMessageMode>('daily_brief');
  const [customMessage, setCustomMessage] = useState(
    'Hi {name}, quick daily sync for {date}: please confirm progress on your {open_count} active deliverable(s) and reply here if you need any guidance.'
  );
  const [includeTaskList, setIncludeTaskList] = useState(true);
  const [previewUserId, setPreviewUserId] = useState<string>('');
  const [validationError, setValidationError] = useState('');
  const [launching, setLaunching] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [batches, setBatches] = useState<BroadcastBatchRecord[]>(() => loadBroadcastHistory());
  const [activeBatchId, setActiveBatchId] = useState<string | null>(() => {
    const saved = loadBroadcastHistory();
    return saved[0]?.id || null;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(BROADCAST_HISTORY_KEY, JSON.stringify(batches.slice(0, 15)));
    } catch {
      // ignore storage errors
    }
  }, [batches]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const waOptions = useMemo(
    () => ({
      businessName: settings.businessName,
      greeting: settings.whatsappGreeting,
      footer: settings.whatsappFooter,
    }),
    [settings.businessName, settings.whatsappGreeting, settings.whatsappFooter]
  );

  const preparedRecipients = useMemo(
    () =>
      buildBulkWhatsAppBatch(teamMembers, selectedUserIds, tasks, {
        mode,
        customMessage,
        includeTaskList,
        dateLabel: todayStr,
        waOptions,
      }),
    [teamMembers, selectedUserIds, tasks, mode, customMessage, includeTaskList, todayStr, waOptions]
  );

  const effectivePreviewRecipient =
    preparedRecipients.find((r) => r.userId === previewUserId) || preparedRecipients[0] || null;

  const activeBatch = batches.find((b) => b.id === activeBatchId) || null;

  const totalOpenCovered = preparedRecipients.reduce((sum, r) => sum + r.openTaskCount, 0);
  const validPhoneCount = preparedRecipients.filter((r) => r.hasValidPhone).length;

  const toggleMember = (userId: string) => {
    setActivePreset(null);
    setValidationError('');
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const applyPreset = (preset: BroadcastAudiencePreset) => {
    const matched = selectAudienceMemberIds(workloadSummaries, preset);
    setSelectedUserIds(matched);
    setActivePreset(preset);
    setValidationError('');
    if (matched.length > 0) {
      setPreviewUserId(matched[0]);
    }
  };

  const handleSelectAll = () => {
    setActivePreset(null);
    setValidationError('');
    setSelectedUserIds(teamMembers.filter((m) => m.status !== 'paused').map((m) => m.userId));
  };

  const handleClearSelection = () => {
    setActivePreset(null);
    setSelectedUserIds([]);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback silently in restricted environments
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const buildBatchRecord = (n8nDispatched = false): BroadcastBatchRecord => {
    const modeLabel =
      mode === 'daily_brief'
        ? 'Daily Work Briefs'
        : mode === 'followup_nudge'
        ? 'Progress Follow-Up Check-In'
        : 'Custom Team Announcement';

    return {
      id: generateSafeId('bcast'),
      createdAt: `${todayStr} ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      mode,
      label: modeLabel,
      totalRecipients: preparedRecipients.length,
      sentUserIds: n8nDispatched ? preparedRecipients.map((r) => r.userId) : [],
      n8nDispatched,
      recipients: preparedRecipients.map((r) => ({
        userId: r.userId,
        fullName: r.fullName,
        whatsappPhone: r.whatsappPhone,
        openTaskCount: r.openTaskCount,
        message: r.message,
        whatsappUrl: r.whatsappUrl,
      })),
    };
  };

  const handleLaunchBroadcast = async (dispatchToN8n = false) => {
    const err = validateBroadcastConfig(selectedUserIds, mode, customMessage);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError('');
    setLaunching(true);
    try {
      const record = buildBatchRecord(dispatchToN8n);
      await onLogBroadcastToTasks(selectedUserIds);
      setBatches((prev) => [record, ...prev].slice(0, 15));
      setActiveBatchId(record.id);
      if (dispatchToN8n && onDispatchBulkN8n) {
        onDispatchBulkN8n(record);
      }
    } finally {
      setLaunching(false);
    }
  };

  const toggleRecipientSent = (batchId: string, userId: string, forceSent?: boolean) => {
    setBatches((prev) =>
      prev.map((b) => {
        if (b.id !== batchId) return b;
        const already = b.sentUserIds.includes(userId);
        const nextSent =
          forceSent === true
            ? already
              ? b.sentUserIds
              : [...b.sentUserIds, userId]
            : already
            ? b.sentUserIds.filter((id) => id !== userId)
            : [...b.sentUserIds, userId];
        return { ...b, sentUserIds: nextSent };
      })
    );
  };

  const markAllSentInBatch = (batchId: string) => {
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? { ...b, sentUserIds: b.recipients.map((r) => r.userId) }
          : b
      )
    );
  };

  const activeSentCount = activeBatch ? activeBatch.sentUserIds.length : 0;
  const activeTotalCount = activeBatch ? activeBatch.totalRecipients : 0;
  const activeProgressPct =
    activeTotalCount > 0 ? Math.round((activeSentCount / activeTotalCount) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Bulk WhatsApp Daily Broadcast
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Select multiple employees, freelancers, or field staff to prepare personalized WhatsApp briefs, log follow-ups in one click, or trigger an n8n batch dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums shrink-0">
          <span>
            Selected: <strong className="text-slate-900">{preparedRecipients.length}</strong>/{teamMembers.length}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Valid WhatsApp: <strong className="text-slate-900">{validPhoneCount}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Open Tasks Covered: <strong className="text-slate-900">{totalOpenCovered}</strong>
          </span>
        </div>
      </section>

      {/* Main 12-Col Split: Audience Selection (5) + Composer & Dispatch Queue (7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Cols: Multi-Recipient Audience Picker */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Target Team Members ({selectedUserIds.length})
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Quick Audience Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick audience presets">
              {AUDIENCE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    activePreset === preset.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {sortedSummaries.map((item) => {
              const uid = item.member.userId;
              const isChecked = selectedUserIds.includes(uid);
              const openCount = item.activeTasks.length + item.submittedTasks.length;
              const checkboxId = `bulk-wa-member-${item.member.id}`;
              const isPreviewing = effectivePreviewRecipient?.userId === uid;

              return (
                <li
                  key={item.member.id}
                  className={`px-5 py-3.5 flex items-start justify-between gap-3 transition-colors ${
                    isChecked ? 'bg-emerald-50/35' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleMember(uid)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 shrink-0"
                    />
                    <label htmlFor={checkboxId} className="min-w-0 cursor-pointer">
                      <span className="block text-sm font-semibold text-slate-900 truncate">
                        {item.member.fullName}
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5">
                        {formatRoleLabel(item.member.role)} <span aria-hidden="true">·</span>{' '}
                        {item.member.department}
                      </span>
                      <span className="block text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                        {item.member.whatsappPhone || 'No WhatsApp number'} · {openCount} open
                      </span>
                    </label>
                  </div>

                  {isChecked && (
                    <button
                      type="button"
                      onClick={() => setPreviewUserId(uid)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                        isPreviewing
                          ? 'bg-blue-50 text-blue-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {isPreviewing ? 'Previewing' : 'Preview'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Right 7 Cols: Broadcast Composer + Live Dispatch Queue */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Broadcast Message Setup
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Each member gets their own personalized message with their exact open tasks and guidance.
                </p>
              </div>
            </div>

            {/* 3-Mode Segmented Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Broadcast message format">
              {(
                [
                  { id: 'daily_brief', label: 'Daily Work Briefs' },
                  { id: 'followup_nudge', label: 'Progress Follow-Up' },
                  { id: 'custom_announcement', label: 'Custom Update' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setValidationError('');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Custom Broadcast Text Editor */}
            {mode === 'custom_announcement' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="bulk-custom-message"
                    className="text-xs font-medium text-slate-700"
                  >
                    Custom Broadcast Template
                  </label>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Variables: {'{name}'}, {'{open_count}'}, {'{date}'}, {'{business}'}
                  </span>
                </div>
                <textarea
                  id="bulk-custom-message"
                  rows={3}
                  value={customMessage}
                  onChange={(e) => {
                    setCustomMessage(e.target.value);
                    setValidationError('');
                  }}
                  placeholder="Write your update to broadcast to all selected team members..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTaskList}
                    onChange={(e) => setIncludeTaskList(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  Append each recipient&apos;s open deliverable list automatically
                </label>
              </div>
            )}

            {/* Live Personalized Preview */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <label
                  htmlFor="bulk-preview-recipient"
                  className="text-xs font-medium text-slate-700"
                >
                  Live Personalized Preview
                </label>
                {preparedRecipients.length > 0 && (
                  <select
                    id="bulk-preview-recipient"
                    value={effectivePreviewRecipient?.userId || ''}
                    onChange={(e) => setPreviewUserId(e.target.value)}
                    className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                  >
                    {preparedRecipients.map((r) => (
                      <option key={r.userId} value={r.userId}>
                        {r.fullName} ({r.openTaskCount} open)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {effectivePreviewRecipient ? (
                <pre className="p-3.5 text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-lg whitespace-pre-wrap font-sans max-h-52 overflow-y-auto">
                  {effectivePreviewRecipient.message}
                </pre>
              ) : (
                <div className="p-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  Select one or more team members on the left to preview their personalized WhatsApp message.
                </div>
              )}
            </div>

            {validationError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
              >
                {validationError}
              </p>
            )}

            {/* Primary & Secondary Broadcast Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={launching}
                onClick={() => void handleLaunchBroadcast(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {launching
                  ? 'Preparing Queue...'
                  : `Launch Broadcast Queue (${preparedRecipients.length})`}
              </button>

              <button
                type="button"
                disabled={preparedRecipients.length === 0}
                onClick={() =>
                  void handleCopy(
                    'all_digest',
                    formatBroadcastDigestText(preparedRecipients, todayStr)
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
              >
                {copiedKey === 'all_digest' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied All ({preparedRecipients.length})
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy All Briefs
                  </>
                )}
              </button>

              {onDispatchBulkN8n && (
                <button
                  type="button"
                  disabled={launching || preparedRecipients.length === 0}
                  onClick={() => void handleLaunchBroadcast(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
                >
                  <Workflow className="w-3.5 h-3.5" />
                  {hasActiveN8nWorkflows ? 'Send Batch via n8n' : 'Queue n8n Batch'}
                </button>
              )}
            </div>
          </section>

          {/* Active Broadcast Dispatch Checklist */}
          {activeBatch && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Active Dispatch Queue — {activeBatch.label}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Created {activeBatch.createdAt} · {activeSentCount}/{activeTotalCount} sent (
                      {activeProgressPct}%)
                      {activeBatch.n8nDispatched ? ' · Sent to n8n' : ''}
                    </p>
                  </div>
                  {activeSentCount < activeTotalCount && (
                    <button
                      type="button"
                      onClick={() => markAllSentInBatch(activeBatch.id)}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
                    >
                      Mark All Sent
                    </button>
                  )}
                </div>

                {/* Subtle Linear Progress Indicator */}
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-200"
                    style={{ width: `${activeProgressPct}%` }}
                  />
                </div>
              </div>

              <ul className="divide-y divide-slate-100">
                {activeBatch.recipients.map((rec) => {
                  const isSent = activeBatch.sentUserIds.includes(rec.userId);
                  return (
                    <li
                      key={rec.userId}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {rec.fullName}
                          </span>
                          <span
                            className={`text-xs font-medium whitespace-nowrap ${
                              isSent ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {isSent ? '· Sent' : '· Ready'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {rec.whatsappPhone || 'No number'} · {rec.openTaskCount} open task(s)
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={rec.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => toggleRecipientSent(activeBatch.id, rec.userId, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open WhatsApp
                        </a>

                        <button
                          type="button"
                          onClick={() => toggleRecipientSent(activeBatch.id, rec.userId)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                            isSent
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isSent ? 'Sent' : 'Mark Sent'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(`rec_${activeBatch.id}_${rec.userId}`, rec.message)
                          }
                          aria-label={`Copy WhatsApp message for ${rec.fullName}`}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          {copiedKey === `rec_${activeBatch.id}_${rec.userId}` ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* Bottom Table: Recent Broadcast History */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Broadcast Batches ({batches.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every bulk WhatsApp dispatch is tracked here so you can resume sending or copy digests later.
            </p>
          </div>
        </div>

        {batches.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No bulk broadcasts launched yet. Select team members above and click Launch Broadcast Queue to start.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Timestamp</th>
                  <th className="py-2.5 px-4">Broadcast Format</th>
                  <th className="py-2.5 px-4">Recipients</th>
                  <th className="py-2.5 px-4">Progress</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {batches.map((b) => {
                  const sent = b.sentUserIds.length;
                  const isCurrent = b.id === activeBatchId;
                  return (
                    <tr
                      key={b.id}
                      className={isCurrent ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3 px-5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {b.createdAt}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {b.label}
                        {b.n8nDispatched && (
                          <span className="text-blue-700 font-normal"> · n8n</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {b.recipients.map((r) => r.fullName).join(', ')}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            sent === b.totalRecipients ? 'text-emerald-700 font-semibold' : 'text-slate-700'
                          }
                        >
                          {sent}/{b.totalRecipients} sent
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setActiveBatchId(b.id)}
                            className="text-blue-700 hover:underline font-medium"
                          >
                            {isCurrent ? 'Active' : 'Open Queue'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `hist_${b.id}`,
                                b.recipients
                                  .map(
                                    (r, idx) =>
                                      `--- [${idx + 1}/${b.totalRecipients}] ${r.fullName} (${r.whatsappPhone}) ---\n${r.message}`
                                  )
                                  .join('\n\n')
                              )
                            }
                            className="text-slate-600 hover:text-slate-900 font-medium"
                          >
                            {copiedKey === `hist_${b.id}` ? 'Copied' : 'Copy Digest'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
