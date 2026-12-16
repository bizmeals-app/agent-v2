import {
  ClientPortalDeliverable,
  ClientPortalRecord,
  DailyTaskItem,
  ProjectItem,
  ProjectMilestone,
} from '../types';
import { sortMilestonesChronologically } from './milestoneLogic';

export const PORTAL_TOKEN_PREFIX = 'cpr_';
export const PORTAL_TOKEN_REGEX = /^cpr_[A-Za-z0-9_-]{24,60}$/;
export const MAX_PORTAL_MILESTONES = 30;
export const MAX_PORTAL_DELIVERABLES = 40;

export type PortalExpiryOption = 7 | 30 | 90 | null;

export interface PortalAccessEvaluation {
  allowed: boolean;
  status: 'active' | 'revoked' | 'expired' | 'invalid';
  reason?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let output = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    const hasB1 = i < bytes.length;
    const b1 = hasB1 ? bytes[i++] : 0;
    const hasB2 = i < bytes.length;
    const b2 = hasB2 ? bytes[i++] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += alphabet[(triplet >> 18) & 0x3f];
    output += alphabet[(triplet >> 12) & 0x3f];
    if (hasB1) output += alphabet[(triplet >> 6) & 0x3f];
    if (hasB2) output += alphabet[triplet & 0x3f];
  }
  return output;
}

/**
 * Generates a cryptographically strong, URL-safe client portal access token
 * with 192 bits of entropy (24 random bytes -> 32 base64url chars + `cpr_` prefix).
 */
export function generateSecurePortalToken(
  getRandomBytes?: (length: number) => Uint8Array
): string {
  const bytes = new Uint8Array(24);
  if (getRandomBytes) {
    bytes.set(getRandomBytes(24).slice(0, 24));
  } else if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographic random generator is unavailable in this environment.');
  }
  return `${PORTAL_TOKEN_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function isValidPortalTokenFormat(token: string): boolean {
  return typeof token === 'string' && PORTAL_TOKEN_REGEX.test(token.trim());
}

/**
 * Masks the middle of an access token for safe display by default (e.g. `cpr_••••••••••••a9f2`).
 */
export function maskAccessToken(token: string): string {
  const clean = token.trim();
  if (clean.length <= 10) return '••••••••';
  const prefix = clean.startsWith(PORTAL_TOKEN_PREFIX) ? PORTAL_TOKEN_PREFIX : clean.slice(0, 4);
  const suffix = clean.slice(-4);
  return `${prefix}••••••••••••${suffix}`;
}

export function buildClientPortalUrl(token: string, origin: string, pathname = '/'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${cleanOrigin}${cleanPath}?clientPortal=${encodeURIComponent(token.trim())}`;
}

export function computeExpiryIso(
  expiryDays: PortalExpiryOption,
  now: Date = new Date()
): string | undefined {
  if (expiryDays === null) return undefined;
  const ms = now.getTime() + expiryDays * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString();
}

export function evaluatePortalAccess(
  record: ClientPortalRecord | null | undefined,
  now: Date = new Date()
): PortalAccessEvaluation {
  if (!record || !isValidPortalTokenFormat(record.token)) {
    return {
      allowed: false,
      status: 'invalid',
      reason: 'This client portal access token is invalid or no longer exists.',
    };
  }
  if (!record.active) {
    return {
      allowed: false,
      status: 'revoked',
      reason: 'Access for this client portal token has been revoked by the project team.',
    };
  }
  if (record.expiresAtIso) {
    const expiresMs = Date.parse(record.expiresAtIso);
    if (!Number.isNaN(expiresMs) && expiresMs <= now.getTime()) {
      return {
        allowed: false,
        status: 'expired',
        reason: 'This client portal link has expired. Request a refreshed link from your project manager.',
      };
    }
  }
  return {
    allowed: true,
    status: 'active',
  };
}

export function sanitizeExternalUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed.slice(0, 260);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export interface BuildClientPortalSnapshotParams {
  project: ProjectItem;
  tasks: DailyTaskItem[];
  businessName: string;
  token: string;
  ownerId: string;
  label?: string;
  showTeamNames: boolean;
  active?: boolean;
  expiresAtIso?: string;
  createdAtIso?: string;
  nowIso?: string;
}

/**
 * Builds a strictly least-privilege, client-safe portal record from an internal project and tasks.
 * Never exposes internal budgets, staff emails, phone numbers, assigned UIDs, or private work notes.
 */
export function buildClientPortalSnapshot(
  params: BuildClientPortalSnapshotParams
): ClientPortalRecord {
  const {
    project,
    tasks,
    businessName,
    token,
    ownerId,
    label,
    showTeamNames,
    active = true,
    expiresAtIso,
    createdAtIso,
    nowIso = new Date().toISOString(),
  } = params;

  const sortedMilestones = sortMilestonesChronologically(project.milestones || []).slice(
    0,
    MAX_PORTAL_MILESTONES
  );

  const clientSafeMilestones: ProjectMilestone[] = sortedMilestones.map((m) => {
    const clean: ProjectMilestone = {
      id: m.id.slice(0, 80),
      title: m.title.trim().slice(0, 120),
      dueDate: m.dueDate.trim().slice(0, 32),
      status: m.status,
    };
    if (showTeamNames && m.ownerName?.trim()) {
      clean.ownerName = m.ownerName.trim().slice(0, 100);
    }
    if (m.notes?.trim()) {
      clean.notes = m.notes.trim().slice(0, 260);
    }
    return clean;
  });

  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const completedDeliverables: ClientPortalDeliverable[] = projectTasks
    .filter((t) => t.status === 'completed')
    .slice(0, MAX_PORTAL_DELIVERABLES)
    .map((t) => {
      const safeUrl = sanitizeExternalUrl(t.deliverableUrl);
      const item: ClientPortalDeliverable = {
        id: t.id.slice(0, 80),
        title: t.title.trim().slice(0, 180),
        completedAt: (t.completedAt || t.dueDate || '').trim().slice(0, 40),
      };
      if (t.completionNotes?.trim()) {
        item.completionNotes = t.completionNotes.trim().slice(0, 600);
      }
      if (safeUrl) {
        item.deliverableUrl = safeUrl;
      }
      if (showTeamNames) {
        const person = (t.completedBy || t.assigneeName || '').trim();
        if (person) item.completedBy = person.slice(0, 120);
      }
      return item;
    });

  const sopTotal = project.sopSteps.length;
  const sopCompleted = project.sopSteps.filter((s) => s.completed).length;

  const record: ClientPortalRecord = {
    token: token.trim(),
    projectId: project.id,
    businessName: (businessName || 'OpsPulse ERP').trim().slice(0, 80),
    projectName: project.name.trim().slice(0, 140),
    clientName: project.clientName.trim().slice(0, 120),
    projectStatus: project.status,
    leadName: project.leadName.trim().slice(0, 120),
    deadline: project.deadline.trim().slice(0, 32),
    description: project.description.trim().slice(0, 1200),
    milestones: clientSafeMilestones,
    sopCompleted,
    sopTotal,
    completedDeliverables,
    showTeamNames,
    active,
    label: (label?.trim() || `${project.clientName} Live Portal`).slice(0, 100),
    ownerId,
    createdAtIso: (createdAtIso || nowIso).slice(0, 40),
    updatedAtIso: nowIso.slice(0, 40),
  };

  if (expiresAtIso) {
    record.expiresAtIso = expiresAtIso.slice(0, 40);
  }

  return record;
}

export function appendPortalLinkToClientSummary(
  summaryText: string,
  portalUrl: string | null
): string {
  if (!portalUrl) return summaryText;
  return `${summaryText}\n\nLive Real-Time Milestone Portal:\n${portalUrl}`;
}

export function formatPortalDate(iso?: string): string {
  if (!iso) return 'No expiry';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatPortalDateTime(iso?: string): string {
  if (!iso) return 'Just now';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
