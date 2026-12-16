import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Flag,
  Lock,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ClientPortalRecord, MilestoneStatus } from '../types';
import { subscribeClientPortalByToken } from '../services/firestoreService';
import {
  evaluatePortalAccess,
  formatPortalDate,
  formatPortalDateTime,
  isValidPortalTokenFormat,
  maskAccessToken,
  sanitizeExternalUrl,
} from '../utils/clientPortalLogic';
import {
  formatShortTimelineDate,
  getTodayIsoDate,
  isMilestoneOverdue,
  sortMilestonesChronologically,
  summarizeMilestones,
} from '../utils/milestoneLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';

interface ClientMilestonePortalViewProps {
  token: string;
  localRecord: ClientPortalRecord | null;
  isAdminPreview?: boolean;
  onExitPortal: () => void;
}

const PROJECT_STATUS_LABELS: Record<ClientPortalRecord['projectStatus'], string> = {
  planning: 'Planning',
  active: 'Active Delivery',
  in_review: 'Client Review',
  completed: 'Completed',
};

const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: 'Upcoming',
  in_progress: 'In Progress',
  at_risk: 'At Risk',
  completed: 'Completed',
};

export function ClientMilestonePortalView({
  token,
  localRecord,
  isAdminPreview = false,
  onExitPortal,
}: ClientMilestonePortalViewProps) {
  const [remoteRecord, setRemoteRecord] = useState<ClientPortalRecord | null>(null);
  const [remoteResolved, setRemoteResolved] = useState(false);
  const [milestoneFilter, setMilestoneFilter] = useState<'all' | 'open' | 'completed'>('all');

  useEffect(() => {
    if (!isValidPortalTokenFormat(token)) {
      setRemoteRecord(null);
      setRemoteResolved(true);
      return;
    }

    let cancelled = false;
    const unsubscribe = subscribeClientPortalByToken(
      token,
      (docRecord) => {
        if (cancelled) return;
        setRemoteRecord(docRecord);
        setRemoteResolved(true);
      },
      () => {
        if (cancelled) return;
        // Fallback cleanly to local preview record when Firestore rules deny or offline
        setRemoteResolved(true);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [token]);

  // Prefer live Firestore snapshot when available, otherwise use local state synced via App/localStorage
  const resolvedRecord = remoteRecord ?? localRecord;
  const isLoading = !resolvedRecord && !remoteResolved;
  const access = evaluatePortalAccess(resolvedRecord);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-md w-full text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-blue-700 animate-spin mx-auto" />
          <h1 className="text-base font-semibold text-slate-900">
            Verifying Secure Client Access
          </h1>
          <p className="text-xs text-slate-500">
            Connecting to the real-time project milestone stream...
          </p>
        </div>
      </div>
    );
  }

  if (!access.allowed || !resolvedRecord) {
    const heading =
      access.status === 'revoked'
        ? 'Client Portal Access Revoked'
        : access.status === 'expired'
        ? 'Client Portal Link Expired'
        : 'Invalid Client Portal Link';

    return (
      <div
        data-testid="client-portal-blocked"
        className="min-h-screen bg-slate-50 flex flex-col"
      >
        {isAdminPreview && (
          <div className="bg-slate-900 text-white px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">
              Admin Preview · Testing blocked client portal state ({access.status})
            </span>
            <button
              type="button"
              onClick={onExitPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 hover:bg-white/20 text-white font-medium rounded-md transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to ERP
            </button>
          </div>
        )}

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-md w-full text-center space-y-4">
            <div className="w-11 h-11 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-slate-900">{heading}</h1>
              <p className="text-xs text-slate-600 leading-relaxed">{access.reason}</p>
            </div>
            {token && (
              <p className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                Token: {maskAccessToken(token)}
              </p>
            )}
            <div className="pt-1">
              <button
                type="button"
                onClick={onExitPortal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isAdminPreview ? 'Return to Admin Workspace' : 'Open Workspace Sign-In'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const todayIso = getTodayIsoDate();
  const orderedMilestones = sortMilestonesChronologically(resolvedRecord.milestones || []);
  const summary = summarizeMilestones(orderedMilestones, todayIso);
  const sopPercent =
    resolvedRecord.sopTotal > 0
      ? Math.round((resolvedRecord.sopCompleted / resolvedRecord.sopTotal) * 100)
      : 0;

  const visibleMilestones = orderedMilestones.filter((m) => {
    if (milestoneFilter === 'open') return m.status !== 'completed';
    if (milestoneFilter === 'completed') return m.status === 'completed';
    return true;
  });

  return (
    <div
      data-testid="client-milestone-portal-view"
      className="min-h-screen bg-slate-50 text-slate-900 flex flex-col"
    >
      {/* Admin Preview Bar (Hidden for external client visitors) */}
      {isAdminPreview && (
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">
              Client Portal Preview · Scoped read-only view (internal budgets, contacts &amp; private notes excluded)
            </span>
          </div>
          <button
            type="button"
            onClick={onExitPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 hover:bg-white/20 text-white font-medium rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit Client Preview
          </button>
        </div>
      )}

      {/* Top Portal Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className="font-semibold text-blue-700">{resolvedRecord.businessName}</span>
              <span aria-hidden="true">·</span>
              <span>Client Milestone Portal</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 font-medium">
                Live Sync · Updated {formatPortalDateTime(resolvedRecord.updatedAtIso)}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {resolvedRecord.projectName}
            </h1>
            <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Client: <strong className="font-semibold text-slate-800">{resolvedRecord.clientName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Status: {PROJECT_STATUS_LABELS[resolvedRecord.projectStatus]}</span>
              <span aria-hidden="true">·</span>
              <span>Lead: {resolvedRecord.leadName}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Executive KPI Strip */}
        <section aria-label="Project delivery metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Milestone Progress</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-700">
              {summary.completionPct}%
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {summary.completed} of {summary.total} milestones complete
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Quality &amp; SOP Steps</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {sopPercent}%
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {resolvedRecord.sopCompleted} of {resolvedRecord.sopTotal} SOPs verified
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Verified Deliverables</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {resolvedRecord.completedDeliverables.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Completed &amp; logged
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Target Delivery</p>
            <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900">
              {formatShortTimelineDate(resolvedRecord.deadline)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {summary.overdue > 0 ? (
                <span className="text-red-700 font-medium">{summary.overdue} overdue checkpoint</span>
              ) : (
                'On schedule'
              )}
            </p>
          </div>
        </section>

        {/* Project Scope Summary */}
        {resolvedRecord.description && (
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">Scope &amp; Delivery Brief</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {resolvedRecord.description}
            </p>
          </section>
        )}

        {/* Real-Time Milestone Timeline */}
        <section
          aria-label="Live milestone timeline"
          data-testid="portal-milestone-timeline"
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Real-Time Milestone Timeline</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically reflects updates from your project delivery team without refreshing.
              </p>
            </div>

            {orderedMilestones.length > 0 && (
              <div
                role="group"
                aria-label="Filter milestones"
                className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg self-start sm:self-auto"
              >
                {(
                  [
                    { id: 'all', label: `All (${summary.total})` },
                    { id: 'open', label: `Upcoming / Active (${summary.total - summary.completed})` },
                    { id: 'completed', label: `Completed (${summary.completed})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMilestoneFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      milestoneFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Slim Progress Track */}
          {summary.total > 0 && (
            <div className="space-y-1.5">
              <div
                role="progressbar"
                aria-label="Overall milestone completion"
                aria-valuenow={summary.completionPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
              >
                <svg
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                  className="w-full h-full block"
                  aria-hidden="true"
                >
                  <rect
                    x="0"
                    y="0"
                    width={summary.completionPct}
                    height="8"
                    className={summary.completionPct === 100 ? 'fill-emerald-600' : 'fill-blue-700'}
                  />
                </svg>
              </div>
              {summary.nextMilestone && (
                <p className="text-xs text-slate-500">
                  Next upcoming milestone:{' '}
                  <span className="font-semibold text-slate-800">{summary.nextMilestone.title}</span>{' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className="font-mono tabular-nums text-slate-600">
                    {formatShortTimelineDate(summary.nextMilestone.dueDate)}
                  </span>
                </p>
              )}
            </div>
          )}

          {orderedMilestones.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-lg px-4 py-8 text-center space-y-2">
              <Flag className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                Milestones will appear here once scheduled by your project manager.
              </p>
            </div>
          ) : visibleMilestones.length === 0 ? (
            <div className="border border-slate-200 rounded-lg px-4 py-6 text-center text-xs text-slate-500">
              No milestones match the selected filter.
            </div>
          ) : (
            <ol
              key={buildFilterTransitionKey(
                `${resolvedRecord.token}-${milestoneFilter}`,
                visibleMilestones.map((m) => `${m.id}-${m.status}`)
              )}
              className="pt-2 space-y-0"
            >
              {visibleMilestones.map((milestone, idx) => {
                const isLast = idx === visibleMilestones.length - 1;
                const overdue = isMilestoneOverdue(milestone, todayIso);
                const nextCompleted =
                  !isLast &&
                  milestone.status === 'completed' &&
                  visibleMilestones[idx + 1]?.status === 'completed';

                return (
                  <li
                    key={milestone.id}
                    className={`erp-list-item ${getStaggerClass(idx)} relative pl-9 ${
                      isLast ? 'pb-1' : 'pb-5'
                    }`}
                  >
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[11px] top-6 bottom-0 w-px ${
                          nextCompleted ? 'bg-emerald-500' : 'bg-slate-200'
                        }`}
                      />
                    )}

                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-0.5 w-6 h-6 rounded-full flex items-center justify-center ${
                        milestone.status === 'completed'
                          ? 'bg-emerald-600 text-white'
                          : milestone.status === 'at_risk' || overdue
                          ? 'bg-red-50 border-2 border-red-600 text-red-700'
                          : milestone.status === 'in_progress'
                          ? 'bg-blue-50 border-2 border-blue-700 text-blue-700'
                          : 'bg-white border-2 border-slate-300 text-slate-400'
                      }`}
                    >
                      {milestone.status === 'completed' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : milestone.status === 'at_risk' || overdue ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : milestone.status === 'in_progress' ? (
                        <span className="w-2 h-2 rounded-full bg-blue-700" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                      )}
                    </span>

                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900">
                          {milestone.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600">
                            <Calendar className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                            {formatShortTimelineDate(milestone.dueDate)}
                          </span>
                          {resolvedRecord.showTeamNames && milestone.ownerName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Owner: {milestone.ownerName}</span>
                            </>
                          )}
                          {overdue && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700">Overdue</span>
                            </>
                          )}
                        </p>
                        {milestone.notes && (
                          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                            {milestone.notes}
                          </p>
                        )}
                      </div>

                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          milestone.status === 'completed'
                            ? 'text-emerald-700'
                            : milestone.status === 'at_risk' || overdue
                            ? 'text-red-700'
                            : milestone.status === 'in_progress'
                            ? 'text-blue-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {MILESTONE_STATUS_LABELS[milestone.status]}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Verified Completed Deliverables */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Completed Deliverables ({resolvedRecord.completedDeliverables.length})
            </h2>
          </div>

          {resolvedRecord.completedDeliverables.length === 0 ? (
            <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
              Completed deliverables and proof links will appear here as work items are signed off.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Deliverable</th>
                    {resolvedRecord.showTeamNames && <th className="py-2.5 px-4">Completed By</th>}
                    <th className="py-2.5 px-4">Completed On</th>
                    <th className="py-2.5 px-4 text-right">Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {resolvedRecord.completedDeliverables.map((item) => {
                    const safeUrl = sanitizeExternalUrl(item.deliverableUrl);
                    return (
                      <tr key={item.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>{item.title}</span>
                          </div>
                          {item.completionNotes && (
                            <p className="text-slate-600 mt-1 leading-relaxed">
                              {item.completionNotes}
                            </p>
                          )}
                        </td>
                        {resolvedRecord.showTeamNames && (
                          <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">
                            {item.completedBy || 'Project Team'}
                          </td>
                        )}
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {item.completedAt}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                            >
                              View Proof <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">Verified</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Scoped Security Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            Scoped read-only client portal · Token{' '}
            <span className="font-mono text-slate-700">{maskAccessToken(resolvedRecord.token)}</span>
          </span>
          <span>
            {resolvedRecord.expiresAtIso
              ? `Access expires ${formatPortalDate(resolvedRecord.expiresAtIso)}`
              : 'Active until revoked'}
          </span>
        </div>
      </footer>
    </div>
  );
}
