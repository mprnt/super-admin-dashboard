'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useConsole, useResource } from '../../lib/client/console';
import { parseProfile } from '../../lib/profile.ts';
import { buildSearchIndex, partnerTone } from '../../lib/tree.ts';
import type { SessionUser } from '../../lib/types';
import { ThemeSwitch } from '../ui/theme';
import { Modal } from '../ui/dialogs';
import { Button, ErrorState, Skeleton, StatusDot, cx } from '../ui/primitives';
import { Icons, type IconName } from '../ui/icons';
import { RailBadge } from '../ui/insight';
import { MprntLogo } from '../MprntLogo';
import { Palette } from './Palette';

/** Sign out after this long without input. The backend session is revoked with it. */
const IDLE_MINUTES = 20;
const RECENT_KEY = 'mprnt-recent-partners';
const UUID = /^\/partners\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

function readProfile(): SessionUser | null {
  if (typeof document === 'undefined') return null;
  const pair = document.cookie.split('; ').find((c) => c.startsWith('mprnt_sa_profile='));
  return parseProfile(pair ? pair.slice('mprnt_sa_profile='.length) : null);
}

type BadgeKey = 'drafts' | 'attention' | 'printersDown';
type Badges = Record<BadgeKey, { value: number | null; alert?: boolean }>;

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: BadgeKey;
  /** Whether the item is the current page. Defaults to the path or anything under it. */
  match?: (pathname: string) => boolean;
}

interface Section {
  key: string;
  label: string;
  badge?: BadgeKey;
  items: NavItem[];
}

/**
 * Five sections, one row each across the top. Within a section the pages are a second, smaller
 * row. The partner list is not a menu: with hundreds of partners a list is a wall. Search finds
 * any partner, and the ones the operator opened last sit on the third row.
 */
const SECTIONS: Section[] = [
  {
    key: 'today',
    label: 'Home',
    badge: 'attention',
    items: [
      { href: '/', label: 'Overview', icon: 'home', match: (p) => p === '/' },
      { href: '/attention', label: 'Unprinted jobs', icon: 'alert', badge: 'attention' },
    ],
  },
  {
    key: 'partners',
    label: 'Partners',
    badge: 'drafts',
    items: [
      { href: '/partners', label: 'All partners', icon: 'partners', match: (p) => p === '/partners' || (p.startsWith('/partners/') && !p.startsWith('/partners/new')) },
      { href: '/partners/new', label: 'Add a partner', icon: 'onboarding', badge: 'drafts' },
      { href: '/shops', label: 'Shops', icon: 'partners' },
      { href: '/reports', label: 'Compare partners', icon: 'reports' },
    ],
  },
  {
    key: 'fleet',
    label: 'Printing',
    badge: 'printersDown',
    items: [
      { href: '/printers', label: 'Printers', icon: 'printer', badge: 'printersDown' },
      { href: '/queue', label: 'Print queue', icon: 'queue' },
      { href: '/sessions', label: 'Jobs', icon: 'sessions' },
    ],
  },
  {
    key: 'money',
    label: 'Money',
    items: [
      { href: '/billing', label: 'Billing', icon: 'billing' },
      { href: '/pricing', label: 'Pricing', icon: 'pricing' },
    ],
  },
  {
    key: 'admin',
    label: 'Admin',
    items: [
      { href: '/leads', label: 'Leads', icon: 'leads' },
      { href: '/staff', label: 'Staff', icon: 'staff' },
      { href: '/permissions', label: 'Permissions', icon: 'permissions' },
      { href: '/audit', label: 'Activity log', icon: 'audit' },
    ],
  },
];

const NAV: { title: string | null; items: NavItem[] }[] = SECTIONS.map((s) => ({ title: s.label, items: s.items }));

/** The four places an operator goes most, always one tap away on a phone. */
const TABS: { href: string; label: string; icon: IconName; badge?: BadgeKey; match: (p: string) => boolean }[] = [
  { href: '/', label: 'Home', icon: 'home', match: (p) => p === '/' },
  { href: '/partners', label: 'Partners', icon: 'partners', match: (p) => p.startsWith('/partners') },
  { href: '/attention', label: 'Unprinted', icon: 'alert', badge: 'attention', match: (p) => p.startsWith('/attention') },
  { href: '/printers', label: 'Printers', icon: 'printer', badge: 'printersDown', match: (p) => p.startsWith('/printers') },
];

const isOn = (item: NavItem, pathname: string) =>
  item.match ? item.match(pathname) : pathname === item.href || pathname.startsWith(`${item.href}/`);

function clock(ms: number | null): string {
  if (ms === null) return '';
  return new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function ConsoleShell({ children }: { children: ReactNode }) {
  const data = useConsole();
  const pathname = usePathname();
  const router = useRouter();

  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [profile, setProfile] = useState<SessionUser | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    setProfile(readProfile());
    try {
      const saved = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) setRecent(saved.filter((x): x is string => typeof x === 'string').slice(0, 6));
    } catch {
      /* Storage can be blocked. The rail still works without it. */
    }
  }, []);

  const attention = useResource<{ count: number }>('attention');
  const drafts = useResource<{ count: number }>('onboarding/drafts');

  const { organizations, kiosks, printers, users } = data;
  const index = useMemo(() => buildSearchIndex({ organizations, kiosks, printers, users }), [organizations, kiosks, printers, users]);

  // The partners the operator opened last, newest first.
  useEffect(() => {
    const id = UUID.exec(pathname)?.[1];
    if (!id) return;
    setRecent((list) => {
      const next = [id, ...list.filter((x) => x !== id)].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [pathname]);

  const recentPartners = useMemo(() => {
    const byId = new Map(organizations.map((o) => [o.id, o]));
    const known = recent.map((id) => byId.get(id)).filter((o): o is NonNullable<typeof o> => Boolean(o));
    return (known.length > 0 ? known : [...organizations].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 5)).slice(0, 6);
  }, [recent, organizations]);

  const printersDown = printers.filter(
    (p) => !p.enrollment.revokedAt && p.status !== 'revoked' && (p.silent || (p.status !== 'online' && p.status !== 'busy'))
  ).length;

  const badges: Badges = {
    drafts: { value: drafts.data?.count ?? null },
    attention: { value: attention.data?.count ?? null, alert: true },
    printersDown: { value: data.loaded ? printersDown : null, alert: true },
  };

  // The menu sheet closes when the page changes.
  useEffect(() => setMoreOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const signOut = async (reason?: string) => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      window.location.assign(reason ? `/login?notice=${reason}` : '/login');
    }
  };

  useIdleSignOut(() => void signOut('idle'));

  const onSignOut = async () => {
    setSigningOut(true);
    await signOut();
  };

  const reloadAll = () => {
    data.reload();
    attention.reload();
    drafts.reload();
  };

  const firstLoadFailed = !data.loaded && data.ready && data.error;

  const activeSection = SECTIONS.find((sec) => sec.items.some((i) => isOn(i, pathname))) ?? (pathname.startsWith('/account') ? null : SECTIONS[0]!);
  const recentChips = recentPartners.map((o) => ({ id: o.id, name: o.name, tone: partnerTone(o) }));

  return (
    <div className="min-h-[100dvh]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[6px] focus:bg-ink focus:px-3 focus:py-2 focus:text-bg">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur">
        {/* Row 1: who and where, search, the account. */}
        <div className="border-b border-line">
          <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-3 px-4 md:h-[60px] md:px-8">
            <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="MPRNT overview">
              <MprntLogo variant="mark" className="h-6 w-auto text-brand-text" aria-hidden />
              <MprntLogo variant="wordmark" title="MPRNT" className="h-3 w-auto text-brand-text" />
              <span className="hidden border-l border-line-strong pl-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-mute md:inline">Admin console</span>
            </Link>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search partners, QR points, printers and people"
              className="ml-auto grid h-10 w-10 place-items-center rounded-[6px] text-mute transition hover:bg-raised hover:text-ink lg:ml-8 lg:flex lg:w-[min(420px,36vw)] lg:items-center lg:justify-start lg:gap-2.5 lg:border-b lg:border-ink/40 lg:px-1 lg:hover:bg-transparent"
            >
              <Icons.search className="h-4 w-4 shrink-0" />
              <span className="hidden min-w-0 flex-1 truncate text-left text-[13.5px] lg:block">Search partners, printers, people…</span>
              <kbd className="hidden shrink-0 font-mono text-[11px] text-mute lg:block">⌘K</kbd>
            </button>

            <div className="hidden flex-1 lg:block" />

            <div className="flex items-center gap-1.5">
              {data.updatedAt && (
                <span className="hidden font-mono text-[11.5px] text-mute xl:inline" aria-live="polite">
                  {data.refreshing ? 'updating…' : `as of ${clock(data.updatedAt)}`}
                </span>
              )}
              <button
                type="button"
                onClick={reloadAll}
                aria-label="Reload all data"
                title="Reload all data"
                className="grid h-10 w-10 place-items-center rounded-[6px] text-mute transition hover:bg-raised hover:text-ink"
              >
                <Icons.refresh className={cx('h-[18px] w-[18px]', data.refreshing && 'animate-spin')} />
              </button>
              <Link
                href="/partners/new"
                className="hidden h-9 items-center gap-1.5 rounded-[6px] bg-brand px-3.5 text-[13px] font-semibold text-brand-ink transition hover:brightness-110 md:inline-flex"
              >
                <Icons.plus className="h-4 w-4" />
                New partner
              </Link>
              <div className="hidden lg:block">
                <AccountMenu profile={profile} signingOut={signingOut} onSignOut={() => void onSignOut()} />
              </div>
            </div>
          </div>
        </div>

        {/* Row 2 and 3 (desk): sections, then the pages of the one you are in. */}
        <div className="hidden border-b border-line lg:block">
          <div className="mx-auto max-w-[1320px] px-8">
            <nav aria-label="Sections" className="flex items-end gap-1">
              {SECTIONS.map((sec) => {
                const on = activeSection?.key === sec.key;
                const badge = sec.badge ? badges[sec.badge] : null;
                return (
                  <Link
                    key={sec.key}
                    href={sec.items[0]!.href}
                    aria-current={on ? 'true' : undefined}
                    className={cx(
                      'serif relative -mb-px flex h-11 items-center gap-2 border-b-[3px] px-3.5 text-[18px] transition',
                      on ? 'border-brand-text font-semibold text-ink' : 'border-transparent text-mute hover:text-ink'
                    )}
                  >
                    {sec.label}
                    {badge && <RailBadge value={badge.value} alert={badge.alert} />}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
        <div className="hidden border-b border-line bg-surface/60 lg:block">
          <div className="mx-auto flex h-10 max-w-[1320px] items-center gap-6 px-8 text-[13px]">
            {activeSection && (
              <nav aria-label={`${activeSection.label} pages`} className="flex items-center gap-5">
                {activeSection.items.map((item) => {
                  const on = isOn(item, pathname);
                  const badge = item.badge ? badges[item.badge] : null;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={on ? 'page' : undefined}
                      className={cx('flex items-center gap-1.5 transition', on ? 'font-semibold text-brand-text underline decoration-2 underline-offset-[7px]' : 'text-mute hover:text-ink')}
                    >
                      {item.label}
                      {badge && <RailBadge value={badge.value} alert={badge.alert} />}
                    </Link>
                  );
                })}
              </nav>
            )}
            {recentChips.length > 0 && (
              <div className="ml-auto flex min-w-0 items-center gap-3 overflow-hidden">
                <span className="shrink-0 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mute">Recent</span>
                <ul className="no-scrollbar flex min-w-0 items-center gap-3 overflow-x-auto">
                  {recentChips.map((p) => (
                    <li key={p.id} className="shrink-0">
                      <Link href={`/partners/${p.id}`} className="flex items-center gap-1.5 text-mute transition hover:text-brand-text">
                        <StatusDot tone={p.tone} />
                        <span className="max-w-[140px] truncate">{p.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-6 md:px-8 md:pt-10 lg:pb-20">
        {firstLoadFailed ? (
          <FirstLoadFailed message={data.error ?? ''} onRetry={data.reload} />
        ) : !data.loaded ? (
          <FirstLoad />
        ) : (
          <div key={pathname} className="page-in">
            {data.error && (
              <div className="mb-5">
                <ErrorState error={`Showing the last data we have. ${data.error}`} onRetry={data.reload} />
              </div>
            )}
            {children}
          </div>
        )}
      </main>

      {/* Phone and tablet: the places you go most, one tap away, with everything else under More. */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-[2px] border-ink/80 bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((tab) => {
            const on = tab.match(pathname);
            const Icon = Icons[tab.icon];
            const badge = tab.badge ? badges[tab.badge] : null;
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  aria-current={on ? 'page' : undefined}
                  className={cx('relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition', on ? 'text-brand-text' : 'text-mute')}
                >
                  <span className="relative">
                    <Icon className="h-[22px] w-[22px]" />
                    {badge && badge.value !== null && badge.value > 0 && (
                      <span className="tnum absolute -right-2.5 -top-1.5 min-w-[17px] rounded-full bg-bad px-1 text-center text-[10px] font-bold leading-[17px] text-white">
                        {badge.value > 99 ? '99+' : badge.value}
                      </span>
                    )}
                  </span>
                  {tab.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className="flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-mute transition hover:text-ink"
            >
              <Icons.menu className="h-[22px] w-[22px]" />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu" full focusField={false}>
        <MoreSheet
          badges={badges}
          pathname={pathname}
          profile={profile}
          signingOut={signingOut}
          onSignOut={() => void onSignOut()}
          onFind={() => {
            setMoreOpen(false);
            setPaletteOpen(true);
          }}
        />
      </Modal>

      <Palette open={paletteOpen} onClose={() => setPaletteOpen(false)} index={index} onPick={(href) => router.push(href)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// States before the data is there
// ---------------------------------------------------------------------------

/** Shown while the first load runs, so no page ever shows an empty list that is really "not loaded". */
function FirstLoad() {
  return (
    <div role="status" aria-label="Loading the console" className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[96px]" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function FirstLoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md border-y-[2px] border-ink/80 py-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center text-warn">
        <Icons.alert className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-[24px] font-medium text-ink">The console could not load yet</h1>
      <p className="mt-1.5 text-[14px] leading-relaxed text-mute">{message} It tries again by itself, or you can try now.</p>
      <div className="mt-5">
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The account menu (desk)
// ---------------------------------------------------------------------------

function AccountMenu({ profile, signingOut, onSignOut }: { profile: SessionUser | null; signingOut: boolean; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const initial = (profile?.email ?? '?').charAt(0).toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="grid h-9 w-9 place-items-center rounded-full border border-ink/40 bg-surface font-serif text-[15px] font-semibold text-ink transition hover:border-ink"
      >
        {initial}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-[280px] rounded-[8px] border border-line-strong bg-surface p-4 shadow-pop">
          <p className="truncate text-[13.5px] font-semibold text-ink">{profile?.email ?? 'Signed in'}</p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-mute">{profile?.role?.replace('_', ' ') ?? 'Platform'}</p>
          <div className="my-3 border-t border-line" />
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mute">Appearance</p>
          <ThemeSwitch className="flex w-full" />
          <div className="my-3 border-t border-line" />
          <Link href="/account" role="menuitem" onClick={() => setOpen(false)} className="flex h-9 items-center text-[13.5px] text-ink transition hover:text-brand-text">
            My account and password
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={onSignOut}
            disabled={signingOut}
            className="flex h-9 w-full items-center gap-2 text-[13.5px] text-bad transition hover:underline disabled:opacity-50"
          >
            <Icons.logout className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The menu sheet (phone)
// ---------------------------------------------------------------------------

function MoreSheet({
  badges,
  pathname,
  profile,
  signingOut,
  onSignOut,
  onFind,
}: {
  badges: Badges;
  pathname: string;
  profile: SessionUser | null;
  signingOut: boolean;
  onSignOut: () => void;
  onFind: () => void;
}) {
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onFind}
        className="flex h-12 w-full items-center gap-3 border-b border-ink/40 px-1 text-[14px] text-mute"
      >
        <Icons.search className="h-[18px] w-[18px] shrink-0" />
        <span className="min-w-0 truncate text-left">Search partners, printers, people</span>
      </button>

      {NAV.map((group, gi) => (
        <div key={group.title ?? gi}>
          {group.title && <p className="serif px-1 pb-1 text-[20px] font-medium text-ink">{group.title}</p>}
          <ul className="grid grid-cols-1 gap-1">
            {group.items.map((item) => {
              const on = isOn(item, pathname);
              const Icon = Icons[item.icon];
              const badge = item.badge ? badges[item.badge] : null;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={on ? 'page' : undefined}
                    className={cx(
                      'flex min-h-[48px] items-center gap-3 border-b border-line px-1 text-[16px] transition',
                      on ? 'font-semibold text-brand-text' : 'text-ink hover:text-brand-text'
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {badge && <RailBadge value={badge.value} alert={badge.alert} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="space-y-3 border-t border-line pt-4">
        <ThemeSwitch className="flex w-full" />
        <Link href="/account" className="flex min-h-[52px] items-center gap-3 px-1 transition hover:text-brand-text">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/40 font-serif text-[15px] font-semibold text-ink">
            {(profile?.email ?? '?').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-ink">{profile?.email ?? 'Signed in'}</span>
            <span className="block text-[12.5px] text-mute">My account and password</span>
          </span>
        </Link>
        <Button className="w-full" onClick={onSignOut} disabled={signingOut}>
          <Icons.logout className="h-[18px] w-[18px]" />
          Sign out
        </Button>
      </div>
    </div>
  );
}

/** Signs the operator out after a period with no input, on any page. */
function useIdleSignOut(onIdle: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handler = useRef(onIdle);
  handler.current = onIdle;

  useEffect(() => {
    const limit = IDLE_MINUTES * 60 * 1000;
    const arm = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => handler.current(), limit);
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => {
      events.forEach((e) => window.removeEventListener(e, arm));
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
}
