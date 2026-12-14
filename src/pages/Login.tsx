import { useState } from 'react';
import { APP_NAME } from '../config/app';
import { sendPasswordReset, signInWithMagicLink, signInWithPassword, signOut, signUpWithPassword, useAuth } from '../data/auth';
import { ROLES } from '../data/profiles';
import { navigate } from '../router';
import { Mark, Wordmark } from '../components/Logo';
import { Segmented } from '../components/ui';
import { toast } from '../components/uiState';

type Mode = 'signin' | 'signup' | 'magic';

/** Dedicated Supabase Sign-In / Sign-Up page styled in PlanCost's Plumbline aesthetic. */
export function LoginPage() {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [organization, setOrganization] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithPassword(email, password);
        if (res.error) setError(res.error);
        else {
          toast('Signed in and syncing your workspace');
          navigate('/projects');
        }
      } else if (mode === 'signup') {
        if (!fullName.trim()) {
          setError('Please enter your name.');
          return;
        }
        const res = await signUpWithPassword({ email, password, fullName, role, organization });
        if (res.error) setError(res.error);
        else if (res.needsConfirmation) {
          setInfo('Account created! Check your email to confirm your address, then sign in.');
          setMode('signin');
        } else {
          toast(`Welcome to ${APP_NAME}, ${fullName.trim()}`);
          navigate('/profile');
        }
      } else {
        const res = await signInWithMagicLink(email);
        if (res.error) setError(res.error);
        else setInfo('Magic link sent! Open your inbox on this device to sign in.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function onResetPassword() {
    if (!email.trim()) {
      setError('Enter your email address first so we know where to send the reset link.');
      return;
    }
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await sendPasswordReset(email);
      if (res.error) setError(res.error);
      else setInfo('Password reset email sent. Check your inbox.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-aside" aria-label="Account benefits">
        <a className="brand" href="#/">
          <Mark />
          <Wordmark />
        </a>
        <div className="auth-aside-body">
          <span className="lp-kicker" style={{ color: '#e0aa4f' }}>
            Cloud Workspace · Supabase
          </span>
          <h1>Keep every estimate, revision, and report in one place.</h1>
          <p>Sign in to sync your software project estimates across devices, maintain a complete work history audit trail, and sign exported PDF reports with your role and organization.</p>
          <ul className="auth-perks">
            <li>
              <strong>Cloud-synced projects</strong>
              <span>Every estimate, risk register, and GitHub progress update saved safely in Postgres with Row Level Security.</span>
            </li>
            <li>
              <strong>Automatic work history</strong>
              <span>Chronological log of every estimate created, progress check-in, status change, and PDF report exported.</span>
            </li>
            <li>
              <strong>PM defaults &amp; report sign-off</strong>
              <span>Save your organization, labour rate, primary language, and team experience for instant new estimates.</span>
            </li>
          </ul>
        </div>
        <div className="auth-aside-foot">
          <a href="#/projects">Continue offline without signing in →</a>
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="auth-main">
        <div className="auth-card">
          {auth.user ? (
            <div className="stack-lg">
              <div>
                <span className="badge badge-good">Signed in</span>
                <h2 style={{ marginTop: 10 }}>You are signed in as {auth.user.email}</h2>
                <p className="muted" style={{ marginTop: 6 }}>
                  Your profile, projects, and work history are connected to Supabase.
                </p>
              </div>
              <div className="row">
                <a className="btn btn-primary" href="#/projects">
                  Open Projects
                </a>
                <a className="btn" href="#/profile">
                  Profile &amp; Work History
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-danger"
                  onClick={async () => {
                    await signOut();
                    toast('Signed out');
                  }}
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="stack-lg">
              <div>
                <h2>{mode === 'signin' ? `Sign in to ${APP_NAME}` : mode === 'signup' ? 'Create your PM account' : 'Sign in with a magic link'}</h2>
                <p className="muted small" style={{ marginTop: 4 }}>
                  Powered by Supabase Auth. Your data stays private to your account.
                </p>
              </div>

              {!auth.configured && (
                <div className="notice" role="status">
                  <strong>Supabase env vars not set yet.</strong> Add <code className="mono">VITE_SUPABASE_URL</code> and <code className="mono">VITE_SUPABASE_ANON_KEY</code> to your <code className="mono">.env</code> file and run <code className="mono">supabase/schema.sql</code> in the Supabase SQL Editor to enable cloud login. You can still use{' '}
                  <a href="#/profile">local browser profiles</a> offline right now.
                </div>
              )}

              <Segmented<Mode>
                label="Authentication mode"
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError('');
                  setInfo('');
                }}
                options={[
                  { id: 'signin', label: 'Sign in' },
                  { id: 'signup', label: 'Create account' },
                  { id: 'magic', label: 'Magic link' },
                ]}
              />

              <form className="stack" onSubmit={(e) => void onSubmit(e)}>
                {mode === 'signup' && (
                  <>
                    <div className="field">
                      <label htmlFor="auth-name">Full name</label>
                      <input id="auth-name" className="input" required maxLength={60} autoComplete="name" placeholder="Alex Morgan" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="grid grid-2">
                      <div className="field">
                        <label htmlFor="auth-role">Role</label>
                        <select id="auth-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                          {ROLES.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="auth-org">Organization / Team</label>
                        <input id="auth-org" className="input" maxLength={80} placeholder="Optional" value={organization} onChange={(e) => setOrganization(e.target.value)} />
                      </div>
                    </div>
                  </>
                )}

                <div className="field">
                  <label htmlFor="auth-email">Work email</label>
                  <input id="auth-email" className="input" type="email" required autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>

                {mode !== 'magic' && (
                  <div className="field">
                    <div className="row spread">
                      <label htmlFor="auth-password">Password</label>
                      {mode === 'signin' && (
                        <button type="button" className="link small" disabled={busy || !auth.configured} onClick={() => void onResetPassword()}>
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      className="input"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}

                {error && (
                  <p className="notice" role="alert" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
                    {error}
                  </p>
                )}
                {info && (
                  <p className="notice" role="status" style={{ background: 'var(--good-soft)', color: 'var(--good)' }}>
                    {info}
                  </p>
                )}

                <button className="btn btn-primary" disabled={busy || !auth.configured} style={{ width: '100%', marginTop: 4 }}>
                  {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send magic link'}
                </button>
              </form>

              <div className="row spread small muted" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                <a href="#/">← Back to home</a>
                <a href="#/profile">Use local profile instead</a>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
