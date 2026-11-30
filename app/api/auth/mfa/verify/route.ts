import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_BASE, IS_PRODUCTION, MFA_CHALLENGE_COOKIE } from '@/lib/server/config';
import { relayHeaders, setSessionCookies } from '@/lib/server/session';
import { isSameOriginRequest } from '@/lib/gate';
import type { SessionUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface BackendVerify {
  message?: string;
  code?: string;
  data?: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    mustChangePassword: boolean;
    user: { id: string; email: string; role: SessionUser['role']; organizationId: string | null };
  };
}

function clearChallenge(res: NextResponse): void {
  res.cookies.set(MFA_CHALLENGE_COOKIE, '', {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: 'strict',
    path: '/api/auth/mfa',
    maxAge: 0,
  });
}

/**
 * Second sign-in step. Takes the six-digit code (or a recovery code) and, when
 * it passes, opens the console session. The challenge cookie is read here and
 * never returned to the page.
 */
export async function POST(req: NextRequest) {
  const sameOrigin = isSameOriginRequest({
    origin: req.headers.get('origin'),
    referer: req.headers.get('referer'),
    host: req.headers.get('x-forwarded-host') || req.headers.get('host'),
  });
  if (!sameOrigin) {
    return NextResponse.json({ message: 'Cross-origin request refused' }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  if (!body || typeof body.code !== 'string' || body.code.trim().length < 6 || body.code.length > 24) {
    return NextResponse.json({ message: 'Enter the 6-digit code from your authenticator app' }, { status: 400 });
  }

  const challenge = (await cookies()).get(MFA_CHALLENGE_COOKIE)?.value;
  if (!challenge) {
    return NextResponse.json(
      { message: 'Sign-in step expired. Sign in again.', code: 'MFA_CHALLENGE_EXPIRED' },
      { status: 401 }
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE}/admin/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...relayHeaders(req) },
      body: JSON.stringify({ mfaToken: challenge, code: body.code.trim() }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return NextResponse.json(
      { message: 'Cannot reach the MPRNT backend. Check that it is running.' },
      { status: 503 }
    );
  }

  const data = (await upstream.json().catch(() => ({}))) as BackendVerify;

  if (!upstream.ok || !data.data) {
    const res = NextResponse.json(
      { message: data.message || 'Unable to verify the code', code: data.code },
      { status: upstream.status || 500 }
    );
    // A dead challenge cannot be retried, so drop it and send the operator back to the password.
    if (data.code === 'MFA_CHALLENGE_EXPIRED') clearChallenge(res);
    return res;
  }

  const user = data.data.user;
  if (!user || !data.data.accessToken || !data.data.refreshToken || user.role !== 'super_admin') {
    const res = NextResponse.json({ message: 'This account does not have platform access.' }, { status: 403 });
    clearChallenge(res);
    return res;
  }

  const profile: SessionUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    mustChangePassword: data.data.mustChangePassword === true,
    mfaSetupRequired: false,
  };

  const res = NextResponse.json({ ok: true, mustChangePassword: profile.mustChangePassword });
  clearChallenge(res);
  setSessionCookies(
    res,
    {
      accessToken: data.data.accessToken,
      refreshToken: data.data.refreshToken,
      expiresIn: data.data.expiresIn,
    },
    profile
  );
  return res;
}
