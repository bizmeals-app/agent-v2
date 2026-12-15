import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { CurrencyCode, DailyTaskItem, LinkedInClientItem, ProjectItem } from '../types';
import { buildProjectClientReport, buildWhatsAppUrl, formatCurrency } from '../utils/erpLogic';

interface ClientReportModalProps {
  projects: ProjectItem[];
  initialProjectId?: string;
  tasks: DailyTaskItem[];
  clients: LinkedInClientItem[];
  businessName?: string;
  currencyCode?: CurrencyCode;
  onClose: () => void;
  onPitchNextProject: (project: ProjectItem) => Promise<void>;
}

export function ClientReportModal({
  projects,
  initialProjectId,
  tasks,
  clients,
  businessName = 'OpsPulse ERP',
  currencyCode = 'USD',
  onClose,
  onPitchNextProject,
}: ClientReportModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.id || ''
  );
  const [includeTeamNames, setIncludeTeamNames] = useState(true);
  const [copied, setCopied] = useState(false);
  const [pitched, setPitched] = useState(false);

  const project =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  if (!project) return null;

  const report = buildProjectClientReport(project, tasks, includeTeamNames);
  const matchingClient = clients.find(
    (c) => c.company.toLowerCase() === project.clientName.toLowerCase()
  );

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(report.clientSummaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePitch = async () => {
    await onPitchNextProject(project);
    setPitched(true);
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
              {businessName} <span aria-hidden="true">·</span> Client Handover &amp; Completion Summary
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

        {/* Scrollable Report Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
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
            </p>
            <pre className="p-3.5 text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-lg whitespace-pre-wrap font-sans max-h-44 overflow-y-auto">
              {report.clientSummaryText}
            </pre>
          </div>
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
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Summary' : 'Copy Client Update'}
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
                report.clientSummaryText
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
