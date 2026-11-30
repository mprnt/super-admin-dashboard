'use client';

import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { safeNextPath, PASSWORD_CHANGE_PATH, MFA_SETUP_PATH } from '../../lib/gate';
import { Button, Field, Input, Notice } from '../ui/primitives';

const NOTICES: Record<string, string> = {
  expired: 'Your session has ended. Sign in again.',
  idle: 'You were signed out after 20 minutes without activity.',
  platform: 'That account does not have platform access.',
  changed: 'Password changed. Sign in with the new one.',
};

interface LoginBody {
  message?: string;
  code?: string;
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  mustChangePassword?: boolean;
}

export function LoginForm() {
  const params = useSearchParams();
  const notice = NOTICES[params.get('notice') ?? ''] ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Second step: after the password is accepted, the authenticator code is asked for.
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function landAt(body: LoginBody) {
    // Temporary passwords and missing enrolment both take precedence over `next`.
    if (body.mfaSetupRequired) return window.location.assign(MFA_SETUP_PATH);
    if (body.mustChangePassword) return window.location.assign(PASSWORD_CHANGE_PATH);
    window.location.assign(safeNextPath(params.get('next')));
  }

  function startOver(message: string | null) {
    setAwaitingCode(false);
    setPassword('');
    setCode('');
    setError(message);
    setBusy(false);
  }

  async function submitPassword() {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
      credentials: 'same-origin',
    });
    const body = (await res.json().catch(() => ({}))) as LoginBody;

    if (!res.ok) {
      setPassword('');
      setError(body.message || 'Unable to sign in');
      setBusy(false);
      return;
    }

    if (body.mfaRequired) {
      setPassword('');
      setAwaitingCode(true);
      setBusy(false);
      return;
    }

    landAt(body);
  }

  async function submitCode() {
    const res = await fetch('/api/auth/mfa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
      credentials: 'same-origin',
    });
    const body = (await res.json().catch(() => ({}))) as LoginBody;

    if (!res.ok) {
      // A dead challenge cannot be retried: go back to the password.
      if (body.code === 'MFA_CHALLENGE_EXPIRED') return startOver(body.message ?? 'Sign in again.');
      setCode('');
      setError(body.message || 'Unable to verify the code');
      setBusy(false);
      return;
    }

    landAt(body);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      if (awaitingCode) await submitCode();
      else await submitPassword();
    } catch {
      setError('Could not reach the console server. Try again.');
      setBusy(false);
    }
  }

  if (awaitingCode) {
    return (
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice tone="bad">{error}</Notice>}

        <p className="text-sm text-mute">
          Enter the 6-digit code from your authenticator app. If you have lost it, use one of your recovery codes instead.
        </p>

        <Field label="Authenticator code">
          <Input
            name="code"
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </Field>

        <Button variant="primary" type="submit" disabled={busy || code.trim().length < 6} className="w-full">
          {busy ? 'Checking…' : 'Verify and sign in'}
        </Button>

        <button type="button" className="w-full text-sm text-mute underline" onClick={() => startOver(null)}>
          Start over
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>

      {notice && <Notice tone="info">{notice}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}

      <Field label="Email">
        <Input
          type="email"
          name="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>

      <Field label="Password">
        <Input type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>

      <Button variant="primary" type="submit" disabled={busy || !email || !password} className="w-full">
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
