import { Lock, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, ErrorBanner } from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { ApiError, api, getApiBaseUrl } from '../services/api';

export function LoginPage() {
  const { setUser, notify } = useAppContext();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || password.length < 8) {
      setError('Enter a valid work email and password (minimum 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.login(email.trim(), password);
      setUser(result.user, result.accessToken);
      notify(`Signed in as ${result.user.fullName}.`, 'success');
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Sign-in failed. Verify credentials and backend availability.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#171C22] px-4 py-10">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[6px] border border-[#252D35] bg-white shadow-2xl">
        <div className="border-b border-[#D9DEE2] bg-[#FAF9F5] px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[4px] bg-[#F28C28] text-[#171C22]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-bold tracking-wide text-[#171C22]">SAFETYVERSE</h1>
              <p className="text-xs text-[#4C5661]">Administrator & Safety Officer Sign In</p>
            </div>
          </div>
        </div>
        <div className="h-1 bg-[#F28C28]" />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-6 py-6" noValidate>
          {error && <ErrorBanner title="Authentication error" message={error} />}

          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[#171C22]">
              Work Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm text-[#171C22]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#171C22]">
              Password
            </label>
            <span id="password-hint" className="block text-[11px] text-[#4C5661]">
              Minimum 8 characters. Role-based permissions apply after sign-in.
            </span>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              aria-describedby="password-hint"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm text-[#171C22]"
            />
          </div>

          <Button type="submit" variant="primary" disabled={submitting} className="w-full">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </Button>

          <div className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3 text-[11px] leading-relaxed text-[#4C5661]">
            <p className="font-semibold text-[#252D35]">No hardcoded bypass accounts</p>
            <p className="mt-1">
              Requests authenticate against <code className="font-mono">{getApiBaseUrl()}/auth/login</code>. Live backend authentication is implemented in Phase 8.
            </p>
          </div>

          <div className="pt-1 text-center">
            <Link to="/" className="text-xs font-medium text-[#526C80] hover:text-[#171C22] hover:underline">
              Return to Dashboard Shell
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
