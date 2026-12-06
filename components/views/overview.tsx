'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useConsole, useResource } from '../../lib/client/console';
import { qs } from '../../lib/client/api';
import { ago, count, dateTime, money, shortDate, actionLabel } from '../../lib/format';
import { partnerReadiness, type CheckKey } from '../../lib/readiness.ts';
import type { AttentionJob, AuditEntry, DraftSummary, Lead, OrgComparison, QueueStatus, SeriesPoint } from '../../lib/types';
import { DataTable, PageHeader } from '../ui/data';
import { Button, Delta, LinkButton, Notice, Panel, Pill, Segmented, Skeleton, cx } from '../ui/primitives';
import { Gauge, ReadinessMeter, RevenueChart } from '../ui/insight';
import { Icons } from '../ui/icons';
import { StatusPill, Id } from './common';

const PERIODS = [
  { value: 'day', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;

type Period = (typeof PERIODS)[number]['value'];

const PERIOD_WORDS: Record<Period, string> = { day: 'today', week: 'this week', month: 'this month', year: 'this year' };

/** The short name of each readiness check, for chips and the gap summary. */
const SHORT: Record<CheckKey, string> = {
  contact: 'Contact',
  bank: 'Bank',
  upi: 'UPI',
  rates: 'Own rates',
  qr: 'QR point',
  printer: 'Printer',
  online: 'Online',
  owner: 'Owner',
};

/** How a count of partners missing one check reads in the gap summary. */
const GAP_PHRASE: Record<CheckKey, string> = {
  contact: 'without full contact details',
  bank: 'without a bank account',
  upi: 'without UPI',
  rates: 'on the MPRNT default rates',
  qr: 'without an active QR point',
  printer: 'without a printer',
  online: 'with no printer online',
  owner: 'without an owner account',
};

export function OverviewView() {
  const ctx = useConsole();
  const [period, setPeriod] = useState<Period>('month');

  const comparison = useResource<OrgComparison>(`reports/organizations${qs({ period })}`);
  const series = useResource<{ series: SeriesPoint[] }>(`reports/series${qs({ period })}`);
  const attention = useResource<{ count: number; jobs: AttentionJob[] }>('attention');
  const queue = useResource<QueueStatus>('queue/status');
  const audit = useResource<{ total: number; entries: AuditEntry[] }>(`audit${qs({ limit: 8 })}`);
  const leads = useResource<{ leads: Lead[]; pagination: { total: number } }>(`leads${qs({ limit: 5 })}`);
  const drafts = useResource<{ count: number; drafts: DraftSummary[] }>('onboarding/drafts');

  const orgs = ctx.organizations;
  const active = orgs.filter((o) => o.status === 'active').length;
  const suspended = orgs.length - active;

  const printers = ctx.printers.filter((p) => !p.enrollment.revokedAt && p.status !== 'revoked');
  const onlineNow = printers.filter((p) => (p.status === 'online' || p.status === 'busy') && !p.silent).length;

  const readiness = useMemo(() => {
    const data = { kiosks: ctx.kiosks, printers: ctx.printers, users: ctx.users, priceLists: ctx.priceLists };
    return orgs.map((org) => ({ org, r: partnerReadiness(org, data) }));
  }, [orgs, ctx.kiosks, ctx.printers, ctx.users, ctx.priceLists]);
  const readinessById = useMemo(() => new Map(readiness.map(({ org, r }) => [org.id, r])), [readiness]);
  const fullyReady = readiness.filter(({ r }) => r.done === r.total).length;
  const notReady = readiness
    .filter(({ r }) => r.done < r.total)
    .sort((a, b) => a.r.done - b.r.done || a.org.name.localeCompare(b.org.name));
  const gaps = (Object.keys(SHORT) as CheckKey[])
    .map((key) => ({ key, n: readiness.filter(({ r }) => r.missing.some((m) => m.key === key)).length }))
    .filter((g) => g.n > 0);

  const flagged = ctx.printers
    .filter((p) => (p.status !== 'online' && p.status !== 'busy') || p.silent || Boolean(p.enrollment.revokedAt))
    .sort((a, b) => Number(Boolean(b.enrollment.revokedAt)) - Number(Boolean(a.enrollment.revokedAt)))
    .slice(0, 8);

  const totals = comparison.data?.totals;
  const rows = comparison.data?.organizations ?? [];
  const fulfilment =
    totals && totals.current.paidJobs > 0 ? Math.round((totals.current.completedJobs / totals.current.paidJobs) * 1000) / 10 : null;

  function refreshAll() {
    ctx.reload();
    comparison.reload();
    series.reload();
    attention.reload();
    queue.reload();
    audit.reload();
    leads.reload();
    drafts.reload();
  }

  const attentionCount = attention.data?.count ?? null;
  const queueFailed = queue.data?.queue.failed ?? 0;
  const offline = printers.length - onlineNow;
  const notReadyCount = orgs.length - fullyReady;

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // Printers worth a glance: offline, silent, revoked, or running low on paper or ink.
  const board = ctx.printers
    .filter((p) => !p.enrollment.revokedAt && p.status !== 'revoked')
    .map((p) => {
      const down = p.silent || (p.status !== 'online' && p.status !== 'busy');
      const low = (p.paperLevel !== null && p.paperLevel < 20) || (p.inkLevelBlack !== null && p.inkLevelBlack < 20);
      return { p, down, low, rank: down ? 0 : low ? 1 : 2 };
    })
    .sort((a, b) => a.rank - b.rank || a.p.station.label.localeCompare(b.p.station.label))
    .slice(0, 8);

  return (
    <>
      {/* The briefing: what the day looks like, in a sentence, each part a door. */}
      <section className="mb-10 border-b-[3px] border-double border-ink/80 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-mute">{today}</p>
          <div className="flex max-w-full items-center gap-2">
            <Segmented label="Period" value={period} options={PERIODS} onChange={setPeriod} />
            <Button size="sm" onClick={refreshAll} className="hidden sm:inline-flex">
              <Icons.refresh className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>
        <h1 className="mt-5 max-w-[28ch] text-[34px] font-normal leading-[1.12] text-ink md:max-w-[34ch] md:text-[52px]">
          {attentionCount === null ? (
            <span className="text-mute">Loading…</span>
          ) : attentionCount > 0 ? (
            <>
              <Link href="/attention" className="font-semibold text-bad underline decoration-2 underline-offset-[6px]">
                {count(attentionCount)} paid {attentionCount === 1 ? 'job has' : 'jobs have'} not printed.
              </Link>{' '}
            </>
          ) : (
            <>Every paid job has printed. </>
          )}
          {offline > 0 ? (
            <>
              <Link href="/printers" className="underline decoration-warn decoration-2 underline-offset-[6px]">
                {count(offline)} of {count(printers.length)} printers
              </Link>{' '}
              {offline === 1 ? 'is' : 'are'} offline.{' '}
            </>
          ) : (
            <>All {count(printers.length)} printers are reporting in. </>
          )}
          {notReadyCount > 0 ? (
            <>
              <Link href="/partners" className="underline decoration-line-strong decoration-2 underline-offset-[6px]">
                {count(notReadyCount)} {notReadyCount === 1 ? 'partner' : 'partners'}
              </Link>{' '}
              can’t take payments yet.
            </>
          ) : (
            <>Every partner is ready.</>
          )}
        </h1>
        <p className="mt-4 text-[14px] text-mute">
          {count(orgs.length)} partners · {count(active)} active{suspended > 0 ? ` · ${count(suspended)} suspended` : ''} · {count(ctx.kiosks.length)} QR points · print queue{' '}
          {queue.data ? `${count(queue.data.queue.queued + queue.data.queue.assigned + queue.data.queue.printing)} waiting, ${count(queueFailed)} failed in 24 h` : '…'}
        </p>
      </section>

      {/* The takings. */}
      <section className="grid gap-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mute">Revenue · {PERIOD_WORDS[period]}</p>
          <p className="serif tnum mt-2 text-[56px] font-medium leading-none tracking-tight md:text-[68px]">{money(totals?.current.revenue)}</p>
          <div className="mt-3">{totals ? <Delta value={totals.change.revenuePct} /> : <Skeleton className="h-5 w-48" />}</div>
          <dl className="mt-7 grid grid-cols-3 gap-4 border-t-[1.5px] border-ink/70 pt-4">
            <HeroFigure label="Paid jobs" value={count(totals?.current.paidJobs)} />
            <HeroFigure label="Printed" value={count(totals?.current.completedJobs)} />
            <HeroFigure label="Fulfilment" value={fulfilment === null ? '—' : `${fulfilment}%`} />
          </dl>
        </div>
        <div className="min-w-0">
          {series.error ? (
            <p className="text-[13px] text-mute">{series.error}</p>
          ) : series.loading && !series.data ? (
            <Skeleton className="h-[240px] w-full" />
          ) : (
            <RevenueChart points={(series.data?.series ?? []).map((p) => ({ label: shortDate(p.date), value: p.revenue }))} format={(v) => money(v)} />
          )}
        </div>
      </section>

      {/* Tickets: each paid job that has not printed is a slip with a perforated edge. */}
      <section className="mt-14">
        <SectionHead title="Paid but not printed" hint="The customer paid and nothing came out. Each one may need a refund. Oldest first." href="/attention" cta="See all" />
        {attention.error && <Notice tone="bad">{attention.error}</Notice>}
        {attention.loading && !attention.data && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-[132px]" />
            <Skeleton className="h-[132px]" />
            <Skeleton className="h-[132px]" />
          </div>
        )}
        {attention.data && attention.data.jobs.length === 0 && <Notice tone="ok">Nothing waiting. Every paid job has printed.</Notice>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(attention.data?.jobs ?? []).slice(0, 6).map((j) => (
            <li key={j.jobId}>
              <Link
                href="/attention"
                className="group block border border-ink/45 bg-surface transition hover:-translate-y-0.5 hover:border-ink hover:shadow-pop"
              >
                <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
                  <div className="min-w-0">
                    <p className="font-mono text-[12px] text-mute">№ {j.jobId.slice(0, 8)}</p>
                    <p className="mt-1 truncate text-[14px] font-semibold text-ink">{j.kiosk.code}</p>
                  </div>
                  <p className="serif tnum text-[28px] font-medium leading-none text-ink">{money(j.amount)}</p>
                </div>
                <div className="perf flex items-center justify-between gap-2 px-4 py-2.5">
                  <span className="font-mono text-[12px] text-mute">waiting {ago(j.ageSeconds)}</span>
                  <Pill tone={j.refundCandidate ? 'bad' : 'muted'}>{j.refundBy === 'shop' ? (j.refundCandidate ? 'Shop to refund' : 'Shop’s account') : j.refundCandidate ? 'Refund due' : 'Not yet due'}</Pill>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {attention.data && attention.data.count > 6 && <p className="mt-3 text-[13px] text-mute">{count(attention.data.count - 6)} more on the Unprinted jobs page.</p>}
      </section>

      {/* The fleet board: each printer's paper and ink, the ones in trouble first. */}
      <section className="mt-14">
        <SectionHead title="Printers" hint="Printers with a problem (offline, or low on paper or ink) are shown first." href="/printers" cta="All printers" />
        {board.length === 0 ? (
          <Notice tone="info">No printers enrolled yet.</Notice>
        ) : (
          <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-4">
            {board.map(({ p, down, low }) => (
              <li key={p.printerId} className="border-t border-line first:border-t-0 sm:[&:nth-child(-n+2)]:border-t-0 xl:[&:nth-child(-n+4)]:border-t-0">
                <Link
                  href={p.organization ? `/partners/${p.organization.id}/printers/${encodeURIComponent(p.printerId)}` : '/printers'}
                  className="group block py-4 transition hover:bg-brand-soft/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="serif truncate text-[18px] font-medium text-ink group-hover:text-brand-text">{p.station.label}</p>
                      <p className="truncate text-[12.5px] text-mute">
                        {p.organization?.name ?? 'Unassigned'} · {p.kiosk.code}
                      </p>
                    </div>
                    <Pill tone={down ? 'bad' : low ? 'warn' : 'ok'}>{p.silent ? 'silent' : p.status}</Pill>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <Gauge label="Paper" value={p.paperLevel} />
                    <Gauge label="Ink" value={p.inkLevelBlack} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* The partner ledger. */}
      <section className="mt-14">
        <SectionHead title={`Partners by revenue · ${PERIOD_WORDS[period]}`} hint="The ten that took the most. Every partner is on the comparison page." href="/reports" cta="Compare all" />
        {comparison.error && <Notice tone="bad">{comparison.error}</Notice>}
        {gaps.length > 0 && (
          <p className="mb-4 text-[13.5px] leading-relaxed text-mute">
            Still missing something:{' '}
            {gaps.map((g, i) => (
              <span key={g.key}>
                {i > 0 && ' · '}
                <span className="tnum font-semibold text-ink">{g.n}</span> {GAP_PHRASE[g.key]}
              </span>
            ))}
            .
          </p>
        )}
        <DataTable
          caption="Top partners by revenue this period"
          rows={rows.slice(0, 10)}
          rowKey={(r) => r.organization.id}
          empty="No partners yet"
          loading={comparison.loading && !comparison.data}
          columns={[
            { key: 'name', header: 'Partner', cell: (r) => r.organization.name },
            {
              key: 'activity',
              header: 'Activity',
              cell: (r) => (
                <Pill tone={r.activity === 'active' ? 'ok' : r.activity === 'suspended' ? 'bad' : r.activity === 'new' ? 'amber' : 'warn'}>{r.activity}</Pill>
              ),
            },
            {
              key: 'ready',
              header: 'Readiness',
              cell: (r) => {
                const rd = readinessById.get(r.organization.id);
                return rd ? <ReadinessMeter readiness={rd} /> : '—';
              },
            },
            { key: 'rev', header: 'Revenue', align: 'right', cell: (r) => <span className="font-mono">{money(r.current.revenue)}</span> },
            { key: 'paid', header: 'Paid jobs', align: 'right', cell: (r) => <span className="font-mono">{count(r.current.paidJobs)}</span> },
            { key: 'fleet', header: 'Printers', align: 'right', cell: (r) => <span className="font-mono">{`${r.printersOnline} / ${r.printersTotal}`}</span> },
            {
              key: 'last',
              header: 'Last paid',
              cell: (r) => (r.daysSinceLastPaid === null ? 'Never' : r.daysSinceLastPaid <= 0 ? 'Today' : `${r.daysSinceLastPaid} d ago`),
            },
          ]}
          rowHref={(r) => `/partners/${r.organization.id}`}
        />
        {notReady.length > 0 && (
          <div className="mt-8">
            <h3 className="serif text-[18px] font-medium text-ink">Partners not set up yet</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {notReady.slice(0, 5).map(({ org, r }) => (
                <li key={org.id}>
                  <Link href={`/partners/${org.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-2 py-3 transition hover:bg-brand-soft/40">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block truncate text-[14.5px] font-semibold text-ink group-hover:text-brand-text">{org.name}</span>
                      <span className="block truncate text-[12.5px] text-mute">{org.contactEmail ?? 'No contact email'}</span>
                    </span>
                    <ReadinessMeter readiness={r} />
                    <span className="flex basis-full flex-wrap gap-1 md:basis-auto md:justify-end">
                      {r.missing.slice(0, 3).map((m) => (
                        <Pill key={m.key} tone="bad">
                          {SHORT[m.key]}
                        </Pill>
                      ))}
                      {r.missing.length > 3 && <Pill tone="muted">+{r.missing.length - 3}</Pill>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {notReady.length > 5 && <p className="mt-2 text-[13px] text-mute">{count(notReady.length - 5)} more. Filter Partners by “Missing something”.</p>}
          </div>
        )}
      </section>

      {/* Two feeds: sign-ups in progress, and what has happened on the platform. */}
      <div className="mt-14 grid gap-12 xl:grid-cols-2 xl:gap-14">
        <section>
          <SectionHead title="Onboarding in progress" hint="A draft lapses after 7 days without changes." href="/partners/new" cta="New partner" />
          {drafts.error && <Notice tone="bad">{drafts.error}</Notice>}
          {drafts.data && drafts.data.drafts.length === 0 && <p className="border-y border-line py-6 text-center text-[13.5px] text-mute">No partner is being onboarded right now.</p>}
          <ul className="divide-y divide-line border-y border-line">
            {(drafts.data?.drafts ?? []).slice(0, 5).map((d) => (
              <li key={d.id}>
                <DraftRow draft={d} />
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHead title="Latest enquiries" hint={`${count(leads.data?.pagination.total ?? null)} in total, from the website.`} href="/leads" cta="All leads" />
          {leads.error && <Notice tone="bad">{leads.error}</Notice>}
          {leads.data && leads.data.leads.length === 0 && <p className="border-y border-line py-6 text-center text-[13.5px] text-mute">No enquiries yet.</p>}
          <ul className="divide-y divide-line border-y border-line">
            {(leads.data?.leads ?? []).slice(0, 5).map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate text-[14.5px] font-semibold text-ink">
                    {l.name}
                    {l.company && <span className="font-normal text-mute"> · {l.company}</span>}
                  </p>
                  <span className="shrink-0 font-mono text-[11.5px] text-mute">{dateTime(l.createdAt)}</span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[13px] text-mute">{l.message}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-14">
        <SectionHead title="Recent activity" hint="The last 8 things done in the console." href="/audit" cta="All activity" />
        {audit.error && <Notice tone="bad">{audit.error}</Notice>}
        {audit.loading && !audit.data && <Skeleton className="h-32 w-full" />}
        <ol className="divide-y divide-line border-y border-line">
          {(audit.data?.entries ?? []).map((e) => (
            <li key={e.id} className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-0.5 py-2.5 text-[13.5px] sm:grid-cols-[150px_minmax(0,1fr)_auto]">
              <span className="font-mono text-[11.5px] leading-[22px] text-mute">{dateTime(e.createdAt)}</span>
              <span className="min-w-0 text-ink">
                <span className="font-semibold">{actionLabel(e.action)}</span>
                {e.organization?.name && <span className="text-mute"> · {e.organization.name}</span>}
              </span>
              <span className="col-start-2 truncate text-[12.5px] text-mute sm:col-start-auto sm:text-right">{e.actor?.email ?? (e.actorScope === 'platform' ? 'Platform' : '—')}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

/** A section's title in serif, a line of what it is, and its way in. */
function SectionHead({ title, hint, href, cta }: { title: string; hint?: string; href: string; cta: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-t-[2px] border-ink/85 pt-3">
      <div className="min-w-0">
        <h2 className="text-[22px] font-medium leading-tight text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-[13px] text-mute">{hint}</p>}
      </div>
      <Link href={href} className="shrink-0 text-[13px] font-semibold text-brand-text underline decoration-1 underline-offset-4 hover:decoration-2">
        {cta} →
      </Link>
    </div>
  );
}

function HeroFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-mute">{label}</dt>
      <dd className="serif tnum mt-1 truncate text-[26px] font-medium text-ink">{value}</dd>
    </div>
  );
}

const STEPS: { key: keyof DraftSummary['steps']; label: string }[] = [
  { key: 'business', label: 'Business' },
  { key: 'qrPoint', label: 'QR point' },
  { key: 'owner', label: 'Owner' },
  { key: 'payout', label: 'Bank or UPI' },
];

/** One partner being onboarded: who, how far the wizard got, and when the draft lapses. */
export function DraftRow({ draft }: { draft: DraftSummary }) {
  const updatedSeconds = Math.max(0, Math.round((Date.now() - new Date(draft.updatedAt).getTime()) / 1000));
  const lapsesInDays = Math.max(0, Math.ceil((new Date(draft.expiresAt).getTime() - Date.now()) / 86_400_000));
  const done = STEPS.filter((s) => draft.steps[s.key]).length;
  return (
    <Link href={`/partners/new?draft=${draft.id}`} className="group block py-3 transition hover:bg-brand-soft/40">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink group-hover:text-brand-text">
          {draft.tradingName ?? 'Untitled draft'}
          {draft.city && <span className="font-normal text-mute"> · {draft.city}</span>}
        </span>
        <Pill tone={lapsesInDays <= 1 ? 'bad' : lapsesInDays <= 3 ? 'warn' : 'muted'}>
          {lapsesInDays === 0 ? 'Lapses today' : `Lapses in ${lapsesInDays} d`}
        </Pill>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span aria-hidden className="flex flex-1 gap-1">
          {STEPS.map((s) => (
            <span key={s.key} title={s.label} className={cx('h-[6px] flex-1 border border-ink/45', draft.steps[s.key] ? 'bg-brand-text' : 'bg-transparent')} />
          ))}
        </span>
        <span className="shrink-0 font-mono text-[11.5px] text-mute">
          {done}/{STEPS.length} steps
        </span>
        <span className="sr-only">Done: {STEPS.filter((s) => draft.steps[s.key]).map((s) => s.label).join(', ') || 'nothing yet'}.</span>
      </div>
      <p className="mt-1.5 truncate text-[12px] text-mute">
        {draft.ownerEmail ?? 'No owner yet'} · {draft.documents} document{draft.documents === 1 ? '' : 's'} · updated {ago(updatedSeconds)}
        {draft.createdBy ? ` by ${draft.createdBy}` : ''}
      </p>
    </Link>
  );
}

