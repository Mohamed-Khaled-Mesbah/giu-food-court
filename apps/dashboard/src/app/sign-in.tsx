'use client';

import { useActionState } from 'react';

import { signIn } from './actions';

export function SignIn() {
  const [error, action, pending] = useActionState(signIn, '');

  return (
    <section className="sign-in-card panel">
      <div className="sign-in-intro">
        <h1>Staff sign-in</h1>
        <p>Use the account assigned to your restaurant.</p>
      </div>
      <form action={action} className="sign-in-form">
        <label>Email address<input type="email" name="email" autoComplete="username" required /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="feedback error">{error}</p>}
        <button type="submit" className="button" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </section>
  );
}
