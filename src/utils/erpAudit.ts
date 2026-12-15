import { AdminModule, WorkspaceState } from '../types';

export interface OperationalAlertItem {
  id: string;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
  count: number;
  targetModule: AdminModule;
  actionLabel: string;
}

export function computeOperationalAlerts(
  workspace: WorkspaceState,
  todayIso: string = new Date().toISOString().slice(0, 10)
): OperationalAlertItem[] {
  const alerts: OperationalAlertItem[] = [];

  const overdueTasks = workspace.tasks.filter(
    (t) => t.status !== 'completed' && Boolean(t.dueDate) && t.dueDate < todayIso
  );
  if (overdueTasks.length > 0) {
    alerts.push({
      id: 'overdue_tasks',
      severity: 'high',
      title: `${overdueTasks.length} overdue deliverable${overdueTasks.length > 1 ? 's' : ''}`,
      detail: overdueTasks
        .slice(0, 2)
        .map((t) => `${t.title} (${t.assigneeName}, due ${t.dueDate})`)
        .join(' · '),
      count: overdueTasks.length,
      targetModule: 'daily_work',
      actionLabel: 'Review Work',
    });
  }

  const overdueFollowUps = workspace.clients.filter(
    (c) =>
      c.stage !== 'retainer' &&
      Boolean(c.nextFollowUp) &&
      c.nextFollowUp < todayIso
  );
  if (overdueFollowUps.length > 0) {
    alerts.push({
      id: 'overdue_clients',
      severity: 'high',
      title: `${overdueFollowUps.length} overdue client follow-up${overdueFollowUps.length > 1 ? 's' : ''}`,
      detail: overdueFollowUps
        .slice(0, 2)
        .map((c) => `${c.name} (${c.company}, due ${c.nextFollowUp})`)
        .join(' · '),
      count: overdueFollowUps.length,
      targetModule: 'clients',
      actionLabel: 'Open CRM',
    });
  }

  const undispatchedTasks = workspace.tasks.filter(
    (t) => t.status !== 'completed' && !t.whatsappSentAt
  );
  if (undispatchedTasks.length > 0) {
    alerts.push({
      id: 'undispatched_whatsapp',
      severity: 'medium',
      title: `${undispatchedTasks.length} open task${undispatchedTasks.length > 1 ? 's' : ''} not sent on WhatsApp`,
      detail: 'Use Bulk Broadcast or the Follow-Up Queue so assigned staff receive today’s brief.',
      count: undispatchedTasks.length,
      targetModule: 'daily_work',
      actionLabel: 'Send Briefs',
    });
  }

  const projectsWithoutSops = workspace.projects.filter(
    (p) => p.status !== 'completed' && p.sopSteps.length === 0
  );
  if (projectsWithoutSops.length > 0) {
    alerts.push({
      id: 'missing_sops',
      severity: 'medium',
      title: `${projectsWithoutSops.length} active project${projectsWithoutSops.length > 1 ? 's' : ''} missing SOP checklist`,
      detail: projectsWithoutSops
        .slice(0, 2)
        .map((p) => p.name)
        .join(' · '),
      count: projectsWithoutSops.length,
      targetModule: 'projects',
      actionLabel: 'Add SOPs',
    });
  }

  return alerts;
}
