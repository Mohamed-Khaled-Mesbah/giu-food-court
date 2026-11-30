'use client';

import { useActionState, useState } from 'react';
import type { FormEvent } from 'react';

import { completePasswordReset, requestPasswordReset, signIn } from './actions';

type Mode = 'signIn' | 'forgot' | 'reset';

export function SignIn() {
  const [signInError, signInAction, signingIn] = useActionState(signIn, '');
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function switchMode(next: Mode) {
    if (busy || signingIn) return;
    setMode(next);
    setError('');
    setMessage('');
    setShowPassword(false);
  }

  async function handleForgotSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await requestPasswordReset({}, form);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.email) setEmail(result.email);
      setMode('reset');
      setMessage(result.message ?? 'Check your inbox for a reset email.');
    } catch {
      setError('Couldn’t request a reset email. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await completePasswordReset({}, form);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.email) setEmail(result.email);
      setShowPassword(false);
      setMode('signIn');
      setMessage(result.message ?? 'Password updated. Sign in with your new password.');
    } catch {
      setError('Couldn’t update your password. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'forgot') {
    return (
      <section className="sign-in-card panel">
        <div className="sign-in-intro">
          <h1>Forgot your password?</h1>
          <p>Enter the email address for your assigned restaurant staff account.</p>
        </div>
        <form onSubmit={(event) => void handleForgotSubmit(event)} className="sign-in-form">
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {error && <p role="alert" className="feedback error">{error}</p>}
          {message && <p role="status" className="feedback success">{message}</p>}
          <button type="submit" className="button" disabled={busy}>{busy ? 'Sending…' : 'Send reset email'}</button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => switchMode('reset')}>
            I already have a code or link
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => switchMode('signIn')}>
            Back to sign in
          </button>
        </form>
      </section>
    );
  }

  if (mode === 'reset') {
    return (
      <section className="sign-in-card panel">
        <div className="sign-in-intro">
          <h1>Reset your password</h1>
          <p>
            Enter the code from your email. If the email has a Reset Password button, right-click or press and hold it, choose Copy Link, and paste the link below.
          </p>
        </div>
        <form onSubmit={(event) => void handleResetSubmit(event)} className="sign-in-form">
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Reset code or link
            <input type="password" name="codeOrLink" autoComplete="off" required disabled={busy} />
          </label>
          <label>
            New password
            <div className="password-row">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="new-password"
                minLength={6}
                required
                disabled={busy}
              />
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>
          {error && <p role="alert" className="feedback error">{error}</p>}
          {message && <p role="status" className="feedback success">{message}</p>}
          <button type="submit" className="button" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => switchMode('forgot')}>
            Request a new reset email
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => switchMode('signIn')}>
            Back to sign in
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="sign-in-card panel">
      <div className="sign-in-intro">
        <h1>Staff sign-in</h1>
        <p>Use the account assigned to your restaurant.</p>
      </div>
      <form action={signInAction} className="sign-in-form">
        <label>
          Email address
          <input
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Password
          <div className="password-row">
            <input type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" required />
            <button
              type="button"
              className="button secondary"
              disabled={signingIn}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        <div className="sign-in-links">
          <button type="button" className="link-button" disabled={signingIn} onClick={() => switchMode('forgot')}>
            Forgot password?
          </button>
        </div>
        {signInError && <p role="alert" className="feedback error">{signInError}</p>}
        {message && <p role="status" className="feedback success">{message}</p>}
        <button type="submit" className="button" disabled={signingIn}>{signingIn ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="staff-note">
        Staff accounts are provisioned by your project administrator in Supabase and assigned to a restaurant.
      </p>
    </section>
  );
}
