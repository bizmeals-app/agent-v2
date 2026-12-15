import { MilestoneStatus, ProjectMilestone } from '../types';
import { generateSafeId } from './erpLogic';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface MilestoneSummary {
  total: number;
  completed: number;
  inProgress: number;
  atRisk: number;
  overdue: number;
  upcoming: number;
  completionPct: number;
  nextMilestone: ProjectMilestone | null;
}

export interface MilestoneValidationResult {
  ok: boolean;
  error?: string;
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export function sortMilestonesChronologically(
  milestones: ProjectMilestone[]
): ProjectMilestone[] {
  return [...milestones].sort((a, b) => {
    const aValid = isValidIsoDate(a.dueDate);
    const bValid = isValidIsoDate(b.dueDate);
    if (aValid && bValid && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;
    return a.title.localeCompare(b.title);
  });
}

export function isMilestoneOverdue(
  milestone: ProjectMilestone,
  referenceDateIso: string = getTodayIsoDate()
): boolean {
  if (milestone.status === 'completed') return false;
  if (!isValidIsoDate(milestone.dueDate) || !isValidIsoDate(referenceDateIso)) return false;
  return milestone.dueDate < referenceDateIso;
}

export function getNextMilestoneStatus(current: MilestoneStatus): MilestoneStatus {
  switch (current) {
    case 'upcoming':
      return 'in_progress';
    case 'in_progress':
      return 'completed';
    case 'at_risk':
      return 'completed';
    case 'completed':
      return 'upcoming';
  }
}

export function summarizeMilestones(
  milestones: ProjectMilestone[],
  referenceDateIso: string = getTodayIsoDate()
): MilestoneSummary {
  const ordered = sortMilestonesChronologically(milestones);
  const total = ordered.length;
  let completed = 0;
  let inProgress = 0;
  let atRisk = 0;
  let overdue = 0;
  let upcoming = 0;

  for (const m of ordered) {
    if (m.status === 'completed') {
      completed += 1;
      continue;
    }
    if (m.status === 'in_progress') inProgress += 1;
    if (m.status === 'at_risk') atRisk += 1;
    if (m.status === 'upcoming') upcoming += 1;
    if (isMilestoneOverdue(m, referenceDateIso)) overdue += 1;
  }

  const completionPct = total === 0 ? 0 : Math.round((completed / total) * 100);
  const nextMilestone = ordered.find((m) => m.status !== 'completed') || null;

  return {
    total,
    completed,
    inProgress,
    atRisk,
    overdue,
    upcoming,
    completionPct,
    nextMilestone,
  };
}

export function validateMilestoneInput(input: {
  title: string;
  dueDate: string;
}): MilestoneValidationResult {
  const title = input.title.trim();
  if (title.length < 2) {
    return { ok: false, error: 'Milestone title must be at least 2 characters.' };
  }
  if (title.length > 120) {
    return { ok: false, error: 'Milestone title must be 120 characters or fewer.' };
  }
  if (!isValidIsoDate(input.dueDate.trim())) {
    return { ok: false, error: 'Enter a valid target date (YYYY-MM-DD).' };
  }
  return { ok: true };
}

export function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const validBase = isValidIsoDate(baseIso) ? baseIso : getTodayIsoDate();
  const [y, m, d] = validBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function buildDefaultMilestonesForProject(
  deadline: string,
  leadName: string
): ProjectMilestone[] {
  const safeDeadline = isValidIsoDate(deadline) ? deadline : shiftIsoDate(getTodayIsoDate(), 14);
  const safeLead = leadName.trim() || 'Operations Lead';

  return [
    {
      id: generateSafeId('ms'),
      title: 'Kickoff Brief & Scope Confirmation',
      dueDate: shiftIsoDate(safeDeadline, -14),
      status: 'completed',
      ownerName: safeLead,
      notes: 'Confirm client deliverables, SOP checklist, and assigned crew.',
    },
    {
      id: generateSafeId('ms'),
      title: 'Mid-Delivery Quality Checkpoint',
      dueDate: shiftIsoDate(safeDeadline, -6),
      status: 'in_progress',
      ownerName: safeLead,
      notes: 'Review interim progress, site photos, and open daily deliverables.',
    },
    {
      id: generateSafeId('ms'),
      title: 'Final Client Sign-Off & Delivery Report',
      dueDate: safeDeadline,
      status: 'upcoming',
      ownerName: safeLead,
      notes: 'Complete remaining SOP verifications and send executive report.',
    },
  ];
}

export function formatShortTimelineDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate || 'TBD';
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[m - 1]} ${String(d).padStart(2, '0')}, ${y}`;
}
