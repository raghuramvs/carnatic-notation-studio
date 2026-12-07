import { useState } from 'react';
import { Lock, Music2, ShieldAlert, AlertCircle, LogIn, Wrench, Sun, Moon } from 'lucide-react';
import {
  getGoogleClientId,
  isDevBypassEnabled,
  signInWithGoogle,
  type AuthSession,
} from '../services/googleAuth';
import type { Theme } from '../utils/useTheme';

interface AuthGateProps {
  onAuthenticated: (session: AuthSession) => void;
  theme: Theme;
  onToggleTheme: () => void;
}

export function AuthGate({ onAuthenticated, theme, onToggleTheme }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deniedEmail, setDeniedEmail] = useState('');

  const clientId = getGoogleClientId();
  const canDevBypass = isDevBypassEnabled();

  async function handleGoogleSignIn() {
    setLoading(true);
    setError('');
    setDeniedEmail('');

    const result = await signInWithGoogle({ prompt: 'select_account consent' });
    setLoading(false);

    if (result.status === 'ok') {
      onAuthenticated(result.session);
    } else if (result.status === 'denied') {
      setDeniedEmail(result.email);
    } else {
      setError(result.message);
    }
  }

  function handleDevDemoEnter() {
    onAuthenticated({
      accessToken: 'dev-demo-token',
      expiresAt: Date.now() + 24 * 3600 * 1000,
      user: {
        email: 'local-dev@example.com',
        name: 'Local Developer (Preview)',
      },
      isDevDemo: true,
    });
  }

  return (
    <div className="min-h-screen bg-[#FAF5EA] dark:bg-[#141311] flex items-center justify-center p-6 relative">
      <button
        type="button"
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="absolute top-4 right-4 p-2 rounded-lg border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#7A6A4E] dark:text-[#D9A24E] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer"
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      <div className="w-full max-w-md bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-sm overflow-hidden">
        <div className="bg-[#1F4B4C] dark:bg-[#193B3C] text-[#FAF5EA] px-6 py-6 flex flex-col items-center text-center gap-2">
          <div className="w-11 h-11 rounded-full bg-[#FAF5EA]/15 flex items-center justify-center">
            <Music2 size={22} />
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight">
            Carnatic Notation Studio
          </h1>
          <p className="text-xs text-[#E4D9C2] max-w-xs">
            Author Carnatic krithi notations from scratch or refine transliterated{' '}
            <code className="font-mono">score.json</code> files — stored privately in your own
            Google Drive.
          </p>
        </div>

        <div className="p-6 flex flex-col gap-4">
          {deniedEmail && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] text-xs text-[#8E2A2A] dark:text-[#F49B9B]">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold mb-0.5">Account not on allowlist</div>
                <p>
                  <span className="font-mono">{deniedEmail}</span> is not authorized to access this
                  app. Sign in with an allowlisted Google account or ask the administrator to add
                  you.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF7EC] dark:bg-[#342916] border border-[#ECCD9B] dark:border-[#6B5125] text-xs text-[#8A5A17] dark:text-[#F0BE66]">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!clientId ? (
            <div className="flex flex-col gap-3 p-4 rounded-lg bg-[#FBF7EC] dark:bg-[#25221D] border border-[#E4D9C2] dark:border-[#342F29] text-xs text-[#5B5044] dark:text-[#C6BCAE]">
              <div className="flex items-center gap-2 font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
                <Wrench size={15} /> Google OAuth Client ID not configured
              </div>
              <p>
                Set <code className="font-mono bg-white dark:bg-[#1B1916] px-1 py-0.5 rounded">VITE_GOOGLE_CLIENT_ID</code>{' '}
                in <code className="font-mono bg-white dark:bg-[#1B1916] px-1 py-0.5 rounded">ui/web/.env.local</code>{' '}
                (for local dev) or in GitHub repository variables (for GitHub Pages). See{' '}
                <code className="font-mono bg-white dark:bg-[#1B1916] px-1 py-0.5 rounded">ui/web/README.md</code> for
                setup steps.
              </p>
            </div>
          ) : (
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#1F4B4C] dark:bg-[#276466] text-white font-medium text-sm hover:bg-[#173939] dark:hover:bg-[#31797B] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn size={16} />
              {loading ? 'Signing in with Google…' : 'Sign in with Google'}
            </button>
          )}

          {canDevBypass && (
            <button
              onClick={handleDevDemoEnter}
              className="w-full py-2 px-4 rounded-lg border border-dashed border-[#A9762F] dark:border-[#D9A24E] text-[#8A5A17] dark:text-[#F0BE66] text-xs font-medium hover:bg-[#FBF7EC] dark:hover:bg-[#25221D] transition-colors cursor-pointer"
            >
              Continue in Local Dev Preview (no Drive sync)
            </button>
          )}

          <div className="flex items-start gap-2 pt-2 border-t border-[#F1E9D6] dark:border-[#2E2A24] text-[11px] text-[#8A7A5C] dark:text-[#9E9281]">
            <Lock size={13} className="shrink-0 mt-0.5" />
            <span>
              Access is restricted to allowlisted Google accounts. Projects are saved only inside a{' '}
              <span className="font-medium text-[#5B5044] dark:text-[#C6BCAE]">Carnatic Notation Studio</span> folder in
              your personal Google Drive (<code className="font-mono">drive.file</code> scope — this
              app cannot view your other Drive files).
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
