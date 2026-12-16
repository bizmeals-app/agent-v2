import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { parseJsonResponse, setOperatorSessionToken } from '../utils/apiClient';
import { GoogleSignInButton } from './GoogleSignInButton';

export interface OperatorSessionUser {
  username: string;
  role: 'admin';
  authType: 'operator';
}

interface LoginGateViewProps {
  businessName: string;
  authLoading: boolean;
  onGoogleSignIn: () => Promise<void>;
  onOperatorAuthenticated: (user: OperatorSessionUser) => void;
}

export function LoginGateView({
  businessName,
  authLoading,
  onGoogleSignIn,
  onOperatorAuthenticated,
}: LoginGateViewProps) {
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) return;
        const data = (await res.json()) as { setupRequired?: boolean };
        if (active) {
          setSetupRequired(Boolean(data.setupRequired));
        }
      } catch {
        // Fallback to standard login if status check fails momentarily
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUsername = username.trim();
    if (cleanUsername.length < 3) {
      setError('Enter your Operator ID (minimum 3 characters).');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    if (setupRequired) {
      if (password.length < 8) {
        setError('Create a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = setupRequired ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUsername, password }),
      });
      const data = await parseJsonResponse<{
        token?: string;
        user?: OperatorSessionUser;
        error?: string;
      }>(res, endpoint);

      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || `Authentication failed (${res.status}).`);
      }

      setOperatorSessionToken(data.token);
      setPassword('');
      setConfirmPassword('');
      onOperatorAuthenticated(data.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xs p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            {setupRequired ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {businessName} Sign In
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {statusLoading
              ? 'Checking workspace security...'
              : setupRequired
                ? 'First-run workspace claim: create your Operator ID & Password below, or set ADMIN_USERNAME / ADMIN_PASSWORD in environment secrets.'
                : 'Enter your Operator ID and Password, or sign in with Google to access your ERP & Executive AI Board.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="login-operator-id"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Operator ID
            </label>
            <input
              id="login-operator-id"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter operator ID"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              required
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {setupRequired && (
            <div>
              <label
                htmlFor="login-confirm-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Confirm Password
              </label>
              <input
                id="login-confirm-password"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || statusLoading}
            data-testid="operator-login-submit"
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
          >
            {submitting
              ? setupRequired
                ? 'Securing Workspace...'
                : 'Signing In...'
              : setupRequired
                ? 'Claim Operator Account & Enter ERP'
                : 'Sign in to BizMeals ERP'}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            Or
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <div className="space-y-2">
          <GoogleSignInButton
            onClick={() => void onGoogleSignIn()}
            disabled={authLoading}
            label={authLoading ? 'Connecting Google...' : 'Sign in with Google'}
            fullWidth
          />
          <p className="text-[11px] text-slate-500 text-center leading-relaxed">
            Google sign-in also enables real-time Firestore cloud sync and Drive, Docs, Slides, Sheets, Calendar &amp; Gmail tools.
          </p>
        </div>
      </div>
    </div>
  );
}
