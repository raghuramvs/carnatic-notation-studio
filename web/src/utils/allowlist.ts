/**
 * Client-side email allowlist checker.
 *
 * Works alongside Google Cloud OAuth "Testing" mode (which enforces the primary
 * server-side allowlist of up to 100 Google Test Users before issuing tokens).
 *
 * Supports entries in `VITE_ALLOWED_EMAILS` as either:
 *   - Plain email addresses (case-insensitive, trimmed): `alice@gmail.com`
 *   - SHA-256 hashes of normalized lowercase emails:     `sha256:<64-hex-chars>`
 */

export function parseAllowlistEntries(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * If `rawAllowlist` is empty, returns `true` (deferring access control purely
 * to Google Cloud OAuth Testing mode's Test Users list).
 * Otherwise, requires the user's email to match at least one plain or `sha256:` entry.
 */
export async function isEmailAllowed(
  email: string,
  rawAllowlist: string | undefined,
): Promise<boolean> {
  const entries = parseAllowlistEntries(rawAllowlist);
  if (entries.length === 0) return true;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  if (entries.includes(normalized)) return true;

  const hasHashEntry = entries.some((e) => e.startsWith('sha256:'));
  if (!hasHashEntry) return false;

  const hash = await sha256Hex(normalized);
  return entries.includes(`sha256:${hash}`);
}
