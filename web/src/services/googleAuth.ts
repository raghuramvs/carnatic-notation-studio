import { isEmailAllowed } from '../utils/allowlist';

export interface GoogleUser {
  email: string;
  name: string;
  picture?: string;
}

export interface AuthSession {
  accessToken: string;
  expiresAt: number;
  user: GoogleUser;
  isDevDemo?: boolean;
}

export type SignInResult =
  | { status: 'ok'; session: AuthSession }
  | { status: 'denied'; email: string }
  | { status: 'error'; message: string };

const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_SCOPES = `${DRIVE_FILE_SCOPE} openid email profile`;
const SESSION_KEY = 'carnatic_studio_auth_v1';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrides?: { prompt?: string; hint?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: GisTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export function getGoogleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function getConfiguredAllowlist(): string {
  return (import.meta.env.VITE_ALLOWED_EMAILS || '').trim();
}

export function isDevBypassEnabled(): boolean {
  return Boolean(import.meta.env.DEV && import.meta.env.VITE_DEV_BYPASS_AUTH === 'true');
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || !parsed?.user?.email) return null;
    // Require at least 60 seconds remaining on token
    if (Date.now() > parsed.expiresAt - 60_000) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted browser contexts
  }
}

export function clearStoredSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

async function waitForGis(timeoutMs = 8000): Promise<GoogleAccountsOAuth2> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const oauth2 = window.google?.accounts?.oauth2;
    if (oauth2) return oauth2;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(
    'Google Identity Services script failed to load. Check your network connection or ad-blocker.',
  );
}

async function fetchGoogleUser(accessToken: string): Promise<GoogleUser> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google profile (${res.status})`);
  }
  const data = (await res.json()) as { email?: string; name?: string; picture?: string };
  if (!data.email) {
    throw new Error('Google did not return an email address for this account.');
  }
  return {
    email: data.email,
    name: data.name || data.email,
    picture: data.picture,
  };
}

/**
 * Initiates Google OAuth2 sign-in with Drive (`drive.file`) + profile scopes,
 * fetches user info, and checks the configured allowlist before returning a session.
 */
export async function signInWithGoogle(options?: {
  prompt?: '' | 'consent' | 'select_account' | 'select_account consent';
  hint?: string;
}): Promise<SignInResult> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return {
      status: 'error',
      message: 'Missing VITE_GOOGLE_CLIENT_ID environment variable.',
    };
  }

  let oauth2: GoogleAccountsOAuth2;
  try {
    oauth2 = await waitForGis();
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : String(err) };
  }

  return new Promise<SignInResult>((resolve) => {
    let settled = false;
    const finish = (result: SignInResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPES,
      callback: async (resp) => {
        if (resp.error || !resp.access_token) {
          finish({
            status: 'error',
            message: resp.error_description || resp.error || 'Sign-in was cancelled.',
          });
          return;
        }

        const grantedScopes = (resp.scope || '').split(/\s+/);
        if (!grantedScopes.includes(DRIVE_FILE_SCOPE)) {
          finish({
            status: 'error',
            message:
              'Google Drive permission was not granted. Please sign in again and check the box allowing access to Google Drive files created by this app.',
          });
          return;
        }

        try {
          const user = await fetchGoogleUser(resp.access_token);
          const allowed = await isEmailAllowed(user.email, getConfiguredAllowlist());
          if (!allowed) {
            oauth2.revoke(resp.access_token);
            finish({ status: 'denied', email: user.email });
            return;
          }

          const expiresInSec = resp.expires_in ?? 3600;
          const session: AuthSession = {
            accessToken: resp.access_token,
            expiresAt: Date.now() + expiresInSec * 1000,
            user,
          };
          saveStoredSession(session);
          finish({ status: 'ok', session });
        } catch (err) {
          finish({
            status: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      },
      error_callback: (err) => {
        finish({
          status: 'error',
          message:
            err?.type === 'popup_closed'
              ? 'Sign-in popup was closed before completing.'
              : err?.message || 'Google sign-in popup could not be opened.',
        });
      },
    });

    client.requestAccessToken({
      prompt: options?.prompt ?? 'select_account consent',
      ...(options?.hint ? { hint: options.hint } : {}),
    });
  });
}

export function signOutGoogle(session: AuthSession | null): void {
  clearStoredSession();
  if (session?.accessToken && !session.isDevDemo) {
    try {
      window.google?.accounts?.oauth2?.revoke(session.accessToken);
    } catch {
      // Ignore revoke errors
    }
  }
}
