'use client';

import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { call, messageOf } from '../../lib/client/api';
import { PageHeader } from '../ui/data';
import { Button, Field, Input, Notice, Panel } from '../ui/primitives';

interface Setup {
  secret: string;
  otpauthUri: string;
}

/**
 * Two-factor sign-in for platform accounts (SA-01). Enrolment is the only thing
 * a super admin can do until it is confirmed, so this page is where the console
 * holds them. Recovery codes are shown once, here, and not kept anywhere.
 */
export function SecurityView() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [alreadyOn, setAlreadyOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!setup) {
      setQr(null);
      return;
    }
    let alive = true;
    QRCode.toDataURL(setup.otpauthUri, { margin: 1, width: 220 })
      .then((url: string) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        if (alive) setQr(null);
      });
    return () => {
      alive = false;
    };
  }, [setup]);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const data = await call<Setup>('POST', 'auth/mfa/setup');
      setSetup(data);
    } catch (err) {
      const message = messageOf(err);
      if (/already enabled/i.test(message)) setAlreadyOn(true);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const data = await call<{ recoveryCodes: string[] }>('POST', 'auth/mfa/confirm', { code });
      setRecovery(data.recoveryCodes);
      setCode('');
    } catch (err) {
      setError(messageOf(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    try {
      // Refreshes the display profile so the page gate stops holding this session.
      await fetch('/api/auth/mfa/done', { method: 'POST', credentials: 'same-origin' });
      window.location.assign('/');
    } catch {
      setError('Could not finish set-up. Reload the page and try again.');
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Two-factor sign-in" meta={<span>Required for platform accounts</span>} />

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Set up an authenticator app" className="xl:col-span-2">
          {error && (
            <div className="mb-4">
              <Notice tone="bad">{error}</Notice>
            </div>
          )}

          {alreadyOn && (
            <p className="text-sm">
              Two-factor sign-in is already on for this account. <a className="underline" href="/">Go to the console</a>.
            </p>
          )}

          {!alreadyOn && recovery === null && (
            <div className="space-y-4">
              {!setup && (
                <>
                  <p className="text-sm text-mute">
                    Use an app such as Google Authenticator, 1Password or Microsoft Authenticator. You will enter a six-digit code from it each time you
                    sign in.
                  </p>
                  <Button variant="primary" onClick={start} disabled={busy}>
                    {busy ? 'Starting…' : 'Start set-up'}
                  </Button>
                </>
              )}

              {setup && (
                <>
                  <ol className="list-decimal space-y-2 pl-5 text-sm">
                    <li>Scan this code in your authenticator app, or enter the key below by hand.</li>
                    <li>Enter the six-digit code the app shows to confirm.</li>
                  </ol>

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {qr ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="rounded border border-line" />
                    ) : (
                      <div className="flex h-[220px] w-[220px] items-center justify-center rounded border border-line text-sm text-mute">
                        Drawing code…
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="text-xs uppercase tracking-wide text-mute">Key for manual entry</div>
                      <code className="block break-all rounded bg-raised p-3 font-mono text-sm">{setup.secret}</code>
                      <p className="text-xs text-mute">Keep this key private. It is shown only during set-up.</p>
                    </div>
                  </div>

                  <form onSubmit={confirm} className="max-w-sm space-y-4" noValidate>
                    <Field label="Six-digit code from the app">
                      <Input
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        required
                      />
                    </Field>
                    <Button variant="primary" type="submit" disabled={busy || code.length !== 6}>
                      {busy ? 'Checking…' : 'Turn on two-factor sign-in'}
                    </Button>
                  </form>
                </>
              )}
            </div>
          )}

          {recovery && (
            <div className="space-y-4">
              <Notice tone="warn">
                Save these recovery codes now. Each one works once, and they are not shown again. Use one if you lose your authenticator app.
              </Notice>
              <ul className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-4">
                {recovery.map((c) => (
                  <li key={c} className="rounded bg-raised px-3 py-2">
                    {c}
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
                I have saved these recovery codes somewhere safe.
              </label>
              <Button variant="primary" onClick={finish} disabled={!saved || busy}>
                {busy ? 'Continuing…' : 'Continue to the console'}
              </Button>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
