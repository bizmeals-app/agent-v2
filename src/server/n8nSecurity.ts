import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';

export interface WebhookValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  error?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

/**
 * Returns true if an IPv4 or IPv6 address belongs to a loopback, private,
 * link-local, carrier-grade NAT, multicast, or unspecified range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark range
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 unique local
    if (
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true; // fe80::/10 link-local
    }
    if (ip.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
}

/**
 * Synchronous static validation of user-supplied n8n webhook URLs.
 * Enforces HTTPS and rejects credentials, loopback/private IPs, and internal hostnames.
 */
export function validatePublicWebhookUrl(rawUrl: string): WebhookValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL is required.' };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: 'Webhook URL is too long (max 500 characters).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS webhook URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Only HTTPS webhook URLs are allowed for secure outbound delivery.',
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URL must not include embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTNAMES.has(host)) {
    return { ok: false, error: 'Local or internal hostnames are not permitted.' };
  }

  if (
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.lan') ||
    host.endsWith('.home')
  ) {
    return { ok: false, error: 'Private network domains are not permitted.' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, error: 'Private, loopback, or reserved IP addresses are not permitted.' };
    }
  } else if (!host.includes('.')) {
    return { ok: false, error: 'Webhook hostname must be a public fully-qualified domain.' };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

/**
 * Full async validation that also resolves DNS records and rejects any target
 * that resolves to loopback, private, or cloud metadata IPs.
 */
export async function assertSafePublicWebhookUrl(rawUrl: string): Promise<WebhookValidationResult> {
  const staticCheck = validatePublicWebhookUrl(rawUrl);
  if (!staticCheck.ok || !staticCheck.normalizedUrl) {
    return staticCheck;
  }

  const parsed = new URL(staticCheck.normalizedUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(host)) {
    return staticCheck;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, error: 'Webhook hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          error: 'Webhook destination resolves to a private or restricted IP address.',
        };
      }
    }
  } catch {
    return {
      ok: false,
      error: `Could not reach webhook host "${host}". Check your n8n domain and try again.`,
    };
  }

  return staticCheck;
}

export function signWebhookPayload(secret: string, rawBody: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
