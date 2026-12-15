import {
  AlertTriangle,
  ArrowRight,
  Bot,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  MessageSquare,
  Users,
} from 'lucide-react';
import { AdminModule, CurrencyCode, WorkspaceState } from '../types';
import { computeOperationalAlerts } from '../utils/erpAudit';
import { computeDashboardMetrics, formatCurrency } from '../utils/erpLogic';
import { getStaggerClass } from '../utils/motionHelpers';

interface OverviewViewProps {
  workspace: WorkspaceState;
  currencyCode?: CurrencyCode;
  onNavigate: (module: AdminModule) => void;
  onQuickWhatsApp: (memberId: string) => void;
  isLiveCloud: boolean;
  onLoadSampleData?: () => void;
  loadingSample?: boolean;
}

export function OverviewView({
  workspace,
  currencyCode = 'USD',
  onNavigate,
  onQuickWhatsApp,
  isLiveCloud,
  onLoadSampleData,
  loadingSample,
}: OverviewViewProps) {
  const metrics = computeDashboardMetrics(workspace);
  const alerts = computeOperationalAlerts(workspace);
  const urgentTasks = workspace.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 5);
  const isEmpty =
    workspace.projects.length === 0 &&
    workspace.tasks.length === 0 &&
    workspace.clients.length === 0;

  return (
    <div className="space-y-6">
      {/* Live Operational Alerts (Overdue Work, Client Follow-Ups & SOP Gaps) */}
      {alerts.length > 0 && (
        <section
          aria-label="Operational attention required"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-amber-50/60">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Attention Required Today ({alerts.length} operational item{alerts.length > 1 ? 's' : ''})</span>
            </div>
            <span className="text-[11px] text-amber-800 hidden sm:inline">
              Live ERP health check across tasks, clients &amp; SOPs
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {alerts.map((alert, idx) => (
              <li
                key={alert.id}
                className={`erp-list-item ${getStaggerClass(idx)} px-5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs hover:bg-slate-50/70`}
              >
                <div className="min-w-0">
                  <span
                    className={`font-semibold ${
                      alert.severity === 'high' ? 'text-red-700' : 'text-amber-800'
                    }`}
                  >
                    {alert.title}
                  </span>
                  <span className="text-slate-500"> · {alert.detail}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(alert.targetModule)}
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  {alert.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isEmpty && isLiveCloud && onLoadSampleData && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Your cloud ERP workspace is ready
            </h2>
            <p className="text-sm text-slate-600">
              Start adding your own projects, team members, and LinkedIn clients, or load a starter operations template to explore all workflows immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSampleData}
            disabled={loadingSample}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {loadingSample ? 'Loading Template...' : 'Load Starter Business Data'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section aria-label="Key business metrics" className="grid grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-4 gap-4">
        <div className="erp-card-enter erp-stagger-0 bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Active Projects</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.activeProjects}
            <span className="text-sm font-normal text-slate-400"> / {metrics.totalProjects}</span>
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            SOP compliance: <span className="font-medium text-slate-900">{metrics.sopComplianceRate}%</span> ({metrics.sopCompletedSteps}/{metrics.sopTotalSteps} steps)
          </p>
        </div>

        <div className="erp-card-enter erp-stagger-1 bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Daily Tasks Queue</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.pendingTasks}
            <span className="text-sm font-normal text-slate-400"> pending</span>
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Completion rate: <span className="font-medium text-emerald-700">{metrics.taskCompletionRate}%</span> ({metrics.completedTasks} done)
          </p>
        </div>

        <div className="erp-card-enter erp-stagger-2 bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">LinkedIn Pipeline & MRR</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatCurrency(metrics.activePipelineValue, currencyCode)}
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Active retainers: <span className="font-medium text-slate-900">{formatCurrency(metrics.retainerMonthlyRevenue, currencyCode)}/mo</span> · {metrics.totalMarketingLeads} leads
          </p>
        </div>

        <div className="erp-card-enter erp-stagger-3 bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Team & Freelancers</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.activeTeamCount}
            <span className="text-sm font-normal text-slate-400"> active</span>
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {metrics.freelancerCount} freelancers / part-timers · {workspace.invites.filter((i) => i.status === 'open').length} open invites
          </p>
        </div>
      </section>

      {/* Main Two-Column Operations Grid */}
      <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Active Projects & Field SOP Progress */}
        <section className="@4xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Projects & Field SOP Tracking
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live progress across client delivery, field rollouts, and new launches
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Manage Projects <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {workspace.projects.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No projects created yet. Open Projects & SOPs to launch your first workflow.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-5">Project / Client</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">SOP Checklist</th>
                    <th className="py-2.5 px-5 text-right">Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {workspace.projects.map((proj, idx) => {
                    const done = proj.sopSteps.filter((s) => s.completed).length;
                    const total = proj.sopSteps.length;
                    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                    return (
                      <tr
                        key={proj.id}
                        className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80 transition-colors`}
                      >
                        <td className="py-3 px-5">
                          <div className="font-medium text-slate-900">{proj.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {proj.clientName} <span aria-hidden="true">·</span> Lead: {proj.leadName}{' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="whitespace-nowrap">Due {proj.deadline}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          {proj.status === 'completed' ? (
                            <span className="text-emerald-700">Completed</span>
                          ) : proj.status === 'active' ? (
                            <span className="text-blue-700">Active</span>
                          ) : proj.status === 'in_review' ? (
                            <span className="text-amber-700">In Review</span>
                          ) : (
                            <span className="text-slate-600">Planning</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 min-w-[120px]">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-700 rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-slate-600">
                              {done}/{total}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(proj.budget, currencyCode)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right 5 Cols: Today's Daily Work & WhatsApp Queue */}
        <section className="@4xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Daily Work & WhatsApp Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pending updates for freelancers, part-timers & field staff
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('daily_work')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Open Hub <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentTasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              All daily work items are completed.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {urgentTasks.map((task, idx) => (
                <li
                  key={task.id}
                  className={`erp-list-item ${getStaggerClass(idx)} px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/80 transition-colors`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {task.assigneeName} <span aria-hidden="true">·</span> Due {task.dueDate}{' '}
                      <span aria-hidden="true">·</span>{' '}
                      <span
                        className={
                          task.priority === 'urgent'
                            ? 'text-red-700 font-medium'
                            : task.priority === 'high'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-600'
                        }
                      >
                        {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickWhatsApp(task.assigneeId)}
                    aria-label={`Send WhatsApp brief to ${task.assigneeName}`}
                    className="px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Brief
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Operational Productivity Workflow Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daily Productivity Playbook
            </h2>
            <p className="text-xs text-slate-500">
              Four repeatable routines to eliminate scattered chats and spreadsheets
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="w-3.5 h-3.5" />
            Ask AI for Today&apos;s Priorities
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4">
          <button
            type="button"
            onClick={() => onNavigate('daily_work')}
            className="text-left group space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-md p-1 -m-1"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              <Clock className="w-4 h-4 text-blue-700" />
              01. Morning WhatsApp Dispatch
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Generate role-specific daily work briefs and send to every freelancer or field worker in one click.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-left group space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-md p-1 -m-1"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              <ClipboardList className="w-4 h-4 text-blue-700" />
              02. Standardized Field SOPs
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Field staff check off each SOP step in their separate portal so nothing is skipped on-site.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('hr')}
            className="text-left group space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-md p-1 -m-1"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              <Users className="w-4 h-4 text-blue-700" />
              03. Zero-Touch Candidate Links
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Share an invite link with new hires or part-timers—their form auto-creates their portal account.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sheets')}
            className="text-left group space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-md p-1 -m-1"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              <FileSpreadsheet className="w-4 h-4 text-blue-700" />
              04. Google Workspace Suite
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Provision Drive folders, Docs charters, Slides pitch decks, Sheets sync, Calendar milestones, and Gmail follow-ups.
            </p>
          </button>
        </div>
      </section>
    </div>
  );
}
