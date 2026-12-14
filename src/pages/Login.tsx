import { useState } from 'react';
import { APP_NAME } from '../config/app';
import { sendPasswordReset, signInWithMagicLink, signInWithPassword, signOut, signUpWithPassword, useAuth } from '../data/auth';
import { ROLES } from '../data/profiles';
import { navigate } from '../router';
import { Mark, Wordmark } from '../components/Logo';
import { LangSwitch } from '../components/LangSwitch';
import { Segmented } from '../components/ui';
import { toast } from '../components/uiState';
import { say, sayx, tr } from '../i18n';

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
        if (res.error) setError(tr(res.error));
        else {
          toast(say('Signed in and syncing your workspace'));
          navigate('/projects');
        }
      } else if (mode === 'signup') {
        if (!fullName.trim()) {
          setError(say('Please enter your name.'));
          return;
        }
        const res = await signUpWithPassword({ email, password, fullName, role, organization });
        if (res.error) setError(tr(res.error));
        else if (res.needsConfirmation) {
          setInfo(say('Account created! Check your email to confirm your address, then sign in.'));
          setMode('signin');
        } else {
          toast(say('Welcome to {0}, {1}', APP_NAME, fullName.trim()));
          navigate('/profile');
        }
      } else {
        const res = await signInWithMagicLink(email);
        if (res.error) setError(tr(res.error));
        else setInfo(say('Magic link sent! Open your inbox on this device to sign in.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function onResetPassword() {
    if (!email.trim()) {
      setError(say('Enter your email address first so we know where to send the reset link.'));
      return;
    }
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await sendPasswordReset(email);
      if (res.error) setError(tr(res.error));
      else setInfo(say('Password reset email sent. Check your inbox.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-aside" aria-label={say('Account benefits')}>
        <a className="brand" href="#/">
          <Mark />
          <Wordmark />
        </a>
        <div className="auth-aside-body">
          <span className="lp-kicker" style={{ color: '#e0aa4f' }}>{say('Cloud Workspace · Supabase')}</span>
          <h1>{say('Keep every estimate, revision, and report in one place.')}</h1>
          <p>{say('Sign in to sync your software project estimates across devices, maintain a complete work history audit trail, and sign exported PDF reports with your role and organization.')}</p>
          <ul className="auth-perks">
            <li>
              <strong>{say('Cloud-synced projects')}</strong>
              <span>{say('Every estimate, risk register, and GitHub progress update saved safely in Postgres with Row Level Security.')}</span>
            </li>
            <li>
              <strong>{say('Automatic work history')}</strong>
              <span>{say('Chronological log of every estimate created, progress check-in, status change, and PDF report exported.')}</span>
            </li>
            <li>
              <strong>{say('PM defaults & report sign-off')}</strong>
              <span>{say('Save your organization, labour rate, primary language, and team experience for instant new estimates.')}</span>
            </li>
          </ul>
        </div>
        <div className="auth-aside-foot">
          <a href="#/projects">{say('Continue offline without signing in →')}</a>
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="auth-main">
        <div className="auth-card">
          {auth.user ? (
            <div className="stack-lg">
              <div>
                <span className="badge badge-good">{say('Signed in')}</span>
                <h2 style={{ marginTop: 10 }}>{say('You are signed in as {0}', auth.user.email)}</h2>
                <p className="muted" style={{ marginTop: 6 }}>{say('Your profile, projects, and work history are connected to Supabase.')}</p>
              </div>
              <div className="row">
                <a className="btn btn-primary" href="#/projects">{say('Open Projects')}</a>
                <a className="btn" href="#/profile">{say('Profile & Work History')}</a>
                <button
                  type="button"
                  className="btn btn-ghost btn-danger"
                  onClick={async () => {
                    await signOut();
                    toast(say('Signed out'));
                  }}
                >{say('Sign out')}</button>
              </div>
            </div>
          ) : (
            <div className="stack-lg">
              <div>
                <h2>{mode === 'signin' ? say('Sign in to {0}', APP_NAME) : mode === 'signup' ? say('Create your PM account') : say('Sign in with a magic link')}</h2>
                <p className="muted small" style={{ marginTop: 4 }}>{say('Powered by Supabase Auth. Your data stays private to your account.')}</p>
              </div>

              {!auth.configured && (
                <div className="notice" role="status">
                  {sayx('{0} Add {1} and {2} to your {3} file and run {4} in the Supabase SQL Editor to enable cloud login. You can still use {5} offline right now.', <strong>{say('Supabase env vars not set yet.')}</strong>, <code className="mono">VITE_SUPABASE_URL</code>, <code className="mono">VITE_SUPABASE_ANON_KEY</code>, <code className="mono">.env</code>, <code className="mono">supabase/schema.sql</code>, <a href="#/profile">{say('local browser profiles')}</a>)}</div>
              )}

              <Segmented<Mode>
                label={say('Authentication mode')}
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError('');
                  setInfo('');
                }}
                options={[
                  { id: 'signin', label: say('Sign in') },
                  { id: 'signup', label: say('Create account') },
                  { id: 'magic', label: say('Magic link') },
                ]}
              />

              <form className="stack" onSubmit={(e) => void onSubmit(e)}>
                {mode === 'signup' && (
                  <>
                    <div className="field">
                      <label htmlFor="auth-name">{say('Full name')}</label>
                      <input id="auth-name" className="input" dir="auto" required maxLength={60} autoComplete="name" placeholder={say('Alex Morgan')} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="grid grid-2">
                      <div className="field">
                        <label htmlFor="auth-role">{say('Role')}</label>
                        <select id="auth-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{tr(r)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="auth-org">{say('Organization / Team')}</label>
                        <input id="auth-org" className="input" dir="auto" maxLength={80} placeholder={say('Optional')} value={organization} onChange={(e) => setOrganization(e.target.value)} />
                      </div>
                    </div>
                  </>
                )}

                <div className="field">
                  <label htmlFor="auth-email">{say('Work email')}</label>
                  <input id="auth-email" className="input" type="email" dir="ltr" required autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>

                {mode !== 'magic' && (
                  <div className="field">
                    <div className="row spread">
                      <label htmlFor="auth-password">{say('Password')}</label>
                      {mode === 'signin' && (
                        <button type="button" className="link small" disabled={busy || !auth.configured} onClick={() => void onResetPassword()}>{say('Forgot password?')}</button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      className="input"
                      type="password"
                      dir="ltr"
                      required
                      minLength={6}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      placeholder={mode === 'signup' ? say('At least 6 characters') : say('Your password')}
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
                  {busy ? say('Please wait…') : mode === 'signin' ? say('Sign in') : mode === 'signup' ? say('Create account') : say('Send magic link')}
                </button>
              </form>

              <div className="row spread small muted" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                <a href="#/">{say('← Back to home')}</a>
                <LangSwitch className="link" />
                <a href="#/profile">{say('Use local profile instead')}</a>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
