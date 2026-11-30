import { NextRequest, NextResponse } from 'next/server';
import { API_BASE, IS_PRODUCTION, PROFILE_COOKIE, SESSION_COOKIE_SECONDS } from '@/lib/server/config';
import { getAccessToken, getProfile, relayHeaders } from '@/lib/server/session';
import { isSameOriginRequest } from '@/lib/gate';
import type { SessionUser } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Called once after two-factor enrolment is confirmed. The backend reads the
 * enrolment state from the database on every request, so asking it again is
 * enough to learn the new state; this then clears the held-on-enrolment flag in
 * the display profile cookie. It never grants anything: the backend still
 * decides every request.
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

  const token = await getAccessToken();
  const profile = await getProfile();
  if (!token || !profile) {
    return NextResponse.json({ message: 'Session expired' }, { status: 401 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE}/admin/auth/me`, {
      headers: { Authorization: `Bearer ${token}`, ...relayHeaders(req) },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json({ message: 'Cannot reach the MPRNT backend.' }, { status: 503 });
  }

  if (!upstream.ok) {
    return NextResponse.json({ message: 'Session expired' }, { status: 401 });
  }

  const body = (await upstream.json().catch(() => ({}))) as { data?: { mfaSetupRequired?: boolean } };
  const stillRequired = body.data?.mfaSetupRequired === true;

  const updated: SessionUser = { ...profile, mfaSetupRequired: stillRequired };
  const res = NextResponse.json({ ok: true, mfaSetupRequired: stillRequired });
  // Display-only, like the rest of the profile cookie; see lib/server/session.ts.
  res.cookies.set(PROFILE_COOKIE, JSON.stringify(updated), {
    httpOnly: false,
    secure: IS_PRODUCTION,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_COOKIE_SECONDS,
  });
  return res;
}
