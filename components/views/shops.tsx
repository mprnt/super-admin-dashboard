'use client';

import { useMemo, useState } from 'react';
import { qs, seg } from '../../lib/client/api';
import { useResource } from '../../lib/client/console';
import { actionLabel, count, dateTime, money, shortDate } from '../../lib/format';
import {
  colorLabel,
  kioskLabelMap,
  kioskLabel,
  priceLines,
  printerCapabilities,
  shopTotals,
  sortedLoadouts,
  sortedPrinters,
  SUBSCRIPTION_PRINTER_CAP,
  subscriptionSummary,
  type PriceLine,
} from '../../lib/shops.ts';
import type { AuditEntry, PlatformShopOverview, PlatformShopPrinter, PlatformShopSubscription, PlatformShopSummary } from '../../lib/types';
import { DataTable, PageHeader } from '../ui/data';
import { Button, ErrorState, Field, Input, KV, Loading, Notice, Panel, Pill, Stat, cx } from '../ui/primitives';
import { Id, RawRecord, StatusPill, short } from './common';
import { ErasePanel } from './shop-erase';

/** The view-only line every shop page carries. Nothing on these pages writes. */
const VIEW_ONLY = 'View only. Nothing on this page changes a shop, its printers or its prices.';
/** A shop page is read only except for removing the shop, which sits at the bottom. */
const SHOP_VIEW_NOTE = 'View only, except for removing the shop at the bottom of this page. Nothing else here changes a shop, its printers or its prices.';

// ---------------------------------------------------------------------------
// Shops list
// ---------------------------------------------------------------------------

export function ShopsView() {
  const shops = useResource<PlatformShopSummary[]>('platform/shops');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (shops.data ?? []).filter((s) => !needle || `${s.name} ${s.slug} ${s.id}`.toLowerCase().includes(needle));
  }, [shops.data, q]);

  const totals = shopTotals(shops.data ?? []);

  return (
    <>
      <PageHeader
        title="Shops"
        meta={
          shops.data ? (
            <span>
              {count(totals.shops)} shops · {count(totals.kiosks)} QR points · {count(totals.printers)} printers · {count(totals.enabledLoadouts)} paper types on
            </span>
          ) : undefined
        }
      />

      <div className="mb-4">
        <Notice tone="info">{VIEW_ONLY}</Notice>
      </div>

      {shops.error && (
        <div className="mb-4">
          <ErrorState error={shops.error} onRetry={shops.reload} />
        </div>
      )}

      {shops.loading && !shops.data && <Loading label="Loading shops" />}

      {shops.data && (
        <Panel flush>
          <div className="border-b border-line p-4 md:p-5">
            <Field label="Search">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, slug or ID" type="search" />
            </Field>
          </div>

          <div className="p-3 md:p-4">
            <DataTable
              caption="Shops" paginate
              rows={rows}
              rowKey={(s) => s.id}
              empty={q ? 'No shop matches this search' : 'No shops yet'}
              rowHref={(s) => `/shops/${s.id}`}
              columns={[
                { key: 'name', header: 'Shop', cell: (s) => s.name },
                { key: 'status', header: 'Status', cell: (s) => <StatusPill status={s.status} /> },
                { key: 'kiosks', header: 'QR points', align: 'right', cell: (s) => count(s.kiosks) },
                { key: 'printers', header: 'Printers', align: 'right', cell: (s) => count(s.printers) },
                { key: 'loadouts', header: 'Paper types on', align: 'right', cell: (s) => count(s.enabledLoadouts) },
                {
                  key: 'activity',
                  header: 'Last activity',
                  cell: (s) =>
                    s.lastActivityAt ? <span className="tnum">{dateTime(s.lastActivityAt)}</span> : <span className="text-mute">No activity yet</span>,
                },
              ]}
            />
          </div>
        </Panel>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// One shop
// ---------------------------------------------------------------------------

const AUDIT_PAGE = 25;

export function ShopView({ shopId }: { shopId: string }) {
  const overview = useResource<PlatformShopOverview>(`platform/shops/${seg(shopId)}/overview`);
  const [offset, setOffset] = useState(0);
  const audit = useResource<{ total: number; entries: AuditEntry[] }>(
    `audit${qs({ organizationId: shopId, category: 'all', limit: AUDIT_PAGE, offset })}`
  );

  if (overview.loading && !overview.data && !overview.error) return <Loading label="Loading shop" />;

  if (overview.error || !overview.data) {
    return (
      <>
        <PageHeader crumbs={[{ label: 'Shops', href: '/shops' }]} title="Shop" />
        <Notice tone="bad">{overview.error ?? 'This shop could not be loaded.'}</Notice>
      </>
    );
  }

  const data = overview.data;
  const { shop, printers } = data;
  const onCount = printers.reduce((n, p) => n + p.loadouts.filter((l) => l.enabled).length, 0);
  const kiosks = new Set(printers.map((p) => p.kioskId)).size;
  const labels = kioskLabelMap(printers);
  const current = priceLines(data.currentPrices, labels);
  const scheduled = priceLines(data.scheduledPrices, labels);

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Shops', href: '/shops' }]}
        title={shop.name}
        meta={
          <>
            <StatusPill status={shop.status} />
            <span className="font-mono">{shop.slug}</span>
            <Id value={shop.id} />
          </>
        }
      />

      <div className="mb-5">
        <Notice tone="info">{SHOP_VIEW_NOTE}</Notice>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Stat label="QR points" value={count(kiosks)} sub="with a printer" />
        <Stat label="Printers" value={count(printers.length)} />
        <Stat label="Paper types on" value={count(onCount)} sub="across all printers" />
        <Stat label="Prices in force" value={count(data.currentPrices.length)} sub={`${count(data.scheduledPrices.length)} scheduled`} />
      </div>

      <div className="grid gap-4">
        <SubscriptionPanel subscription={data.subscription} />
        <PrintersPanel printers={sortedPrinters(printers)} />
        <PricesPanel
          title="Prices in force"
          hint="A price set for a QR point overrides the shop-wide price for that QR point only. Every other QR point keeps the shop-wide price."
          lines={current}
          empty="No prices are in force for this shop."
          notes
        />
        <PricesPanel
          title="Scheduled prices"
          hint="Prices that take effect later. Each one shows the date and time it starts."
          lines={scheduled}
          empty="No prices are scheduled for this shop."
          startsColumn
        />
        <AuditPanel
          audit={audit.data}
          loading={audit.loading}
          error={audit.error}
          offset={offset}
          onPrev={() => setOffset((o) => Math.max(0, o - AUDIT_PAGE))}
          onNext={() => setOffset((o) => o + AUDIT_PAGE)}
        />
        <RawRecord value={data} label="Shop record" />
        <ErasePanel shopId={shop.id} shopName={shop.name} slug={shop.slug} />
      </div>
    </>
  );
}

function SubscriptionPanel({ subscription }: { subscription: PlatformShopSubscription | null }) {
  return (
    <Panel
      title="Monthly subscription"
      hint="Read only. This shows where the shop stands on its software bill. Nothing here takes a payment or changes the bill."
    >
      {!subscription ? (
        <Notice tone="warn">No subscription is on record for this shop yet.</Notice>
      ) : (
        <SubscriptionDetail subscription={subscription} />
      )}
    </Panel>
  );
}

function SubscriptionDetail({ subscription: sub }: { subscription: PlatformShopSubscription }) {
  const summary = subscriptionSummary(sub);
  return (
    <div className="grid gap-4">
      <div>
        <Pill tone={summary.tone} dot>
          {summary.label}
        </Pill>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink/85">{summary.explanation}</p>
      </div>
      <KV
        columns={3}
        items={[
          {
            label: 'Printers billed',
            value: `${count(sub.printerCount)} (billed for up to ${SUBSCRIPTION_PRINTER_CAP})`,
          },
          { label: 'Monthly amount', value: <span className="tnum">{money(sub.amount)} a month</span> },
          { label: 'Bill date', value: shortDate(sub.billDate) },
          { label: 'Grace ends', value: sub.graceEndsOn ? shortDate(sub.graceEndsOn) : 'Not applicable' },
          { label: 'Last paid bill date', value: sub.lastPaidBillDate ? shortDate(sub.lastPaidBillDate) : 'None yet' },
        ]}
      />
    </div>
  );
}

function PrintersPanel({ printers }: { printers: PlatformShopPrinter[] }) {
  return (
    <Panel
      title="Printers"
      hint="Each printer's paper types, switched on or off. A printer shows what it can do beside them."
      flush
    >
      <div className="p-3 md:p-4">
        <DataTable
          caption="Printers"
          rows={printers}
          rowKey={(p) => p.id}
          empty="This shop has no printers."
          columns={[
            {
              key: 'printer',
              header: 'Printer',
              cell: (p) => (
                <span className="block">
                  <span className="block font-semibold text-ink">{p.name}</span>
                  <span className="block font-mono text-[12px] text-mute" title={p.id}>
                    {p.id}
                  </span>
                </span>
              ),
            },
            { key: 'kiosk', header: 'QR point', cell: (p) => kioskLabel(p) },
            { key: 'status', header: 'Status', cell: (p) => <StatusPill status={p.status} /> },
            {
              key: 'caps',
              header: 'Capabilities',
              cell: (p) => <span className="text-[12.5px] text-mute">{printerCapabilities(p).join(' · ')}</span>,
            },
            {
              key: 'loadouts',
              header: 'Paper types',
              cell: (p) =>
                p.loadouts.length === 0 ? (
                  <span className="text-mute">None set</span>
                ) : (
                  <span className="flex min-w-[220px] flex-wrap gap-1.5">
                    {sortedLoadouts(p).map((l) => (
                      <span key={l.paperTypeCode} className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-[12px] text-ink">{l.paperTypeCode}</span>
                        <Pill tone={l.enabled ? 'ok' : 'muted'}>{l.enabled ? 'On' : 'Off'}</Pill>
                      </span>
                    ))}
                  </span>
                ),
            },
          ]}
        />
      </div>
    </Panel>
  );
}

function PricesPanel({
  title,
  hint,
  lines,
  empty,
  notes = false,
  startsColumn = false,
}: {
  title: string;
  hint: string;
  lines: PriceLine[];
  empty: string;
  notes?: boolean;
  startsColumn?: boolean;
}) {
  return (
    <Panel title={title} hint={hint} flush>
      <div className="p-3 md:p-4">
        <DataTable
          caption={title}
          rows={lines}
          rowKey={(l) => `${l.kioskId ?? 'shop'}|${l.paperTypeCode}|${l.colorMode}|${l.printSides}`}
          empty={empty}
          columns={[
            { key: 'applies', header: 'Applies to', cell: (l) => (l.kioskId ? l.appliesTo : <span className="font-semibold text-ink">{l.appliesTo}</span>) },
            {
              key: 'paper',
              header: 'Paper type',
              cell: (l) => (
                <span className="block">
                  <span className="block">{l.paperTypeLabel}</span>
                  <span className="block font-mono text-[12px] text-mute">{l.paperTypeCode}</span>
                </span>
              ),
            },
            { key: 'color', header: 'Colour', cell: (l) => colorLabel(l.colorMode) },
            { key: 'sides', header: 'Sides', cell: (l) => (l.printSides === 'double' ? 'Two sides' : 'One side') },
            {
              key: 'price',
              header: 'Price',
              align: 'right',
              cell: (l) => (
                <span className="tnum">
                  {money(l.pricePerPage)}
                  <span className="text-mute"> {l.printSides === 'double' ? 'per sheet' : 'per page'}</span>
                  {l.minUnits > 1 && (
                    <span className="block text-xs text-mute">
                      from {l.minUnits} {l.printSides === 'double' ? 'sheets' : 'pages'}
                    </span>
                  )}
                </span>
              ),
            },
            startsColumn
              ? { key: 'starts', header: 'Starts', cell: (l) => <span className="tnum">{dateTime(l.effectiveFrom)}</span> }
              : { key: 'since', header: 'In force since', cell: (l) => <span className="tnum">{dateTime(l.effectiveFrom)}</span> },
            ...(notes
              ? [
                  {
                    key: 'note',
                    header: 'Override',
                    cell: (l: PriceLine) =>
                      l.note === 'overridden' ? (
                        <Pill tone="warn">Overridden at {l.overriddenBy.join(', ')}</Pill>
                      ) : l.note === 'overrides' ? (
                        <Pill tone="amber">Replaces the shop-wide price here</Pill>
                      ) : (
                        <span className="text-mute">—</span>
                      ),
                  },
                ]
              : []),
          ]}
        />
      </div>
    </Panel>
  );
}

function AuditPanel({
  audit,
  loading,
  error,
  offset,
  onPrev,
  onNext,
}: {
  audit: { total: number; entries: AuditEntry[] } | null;
  loading: boolean;
  error: string | null;
  offset: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const total = audit?.total ?? 0;
  const entries = audit?.entries ?? [];
  const from = total === 0 ? 0 : offset + 1;
  const to = offset + entries.length;

  return (
    <Panel
      title="Audit history"
      hint="Every administrative action on this shop, newest first. Entries are never edited or deleted."
      actions={
        <span className="text-[12.5px] text-mute">
          {total === 0 ? 'No entries' : `${count(from)}–${count(to)} of ${count(total)}`}
        </span>
      }
      flush
    >
      {error && (
        <div className="p-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      {loading && !audit && <Loading label="Loading history" />}
      {audit && entries.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-mute md:px-5">Nothing has been recorded for this shop yet.</p>}
      {entries.length > 0 && (
        <ul className="divide-y divide-line">
          {entries.map((e) => (
            <li key={e.id} className="grid gap-1 px-4 py-3 md:grid-cols-[180px_1fr_220px] md:gap-4 md:px-5">
              <span className="tnum text-[12.5px] text-mute">{dateTime(e.createdAt)}</span>
              <span className="min-w-0">
                <span className="font-medium text-ink">{actionLabel(e.action)}</span>
                {e.resourceType && (
                  <span className="ml-2 text-[12px] text-mute">
                    {e.resourceType}
                    {e.resourceId ? ` · ${short(e.resourceId)}` : ''}
                  </span>
                )}
              </span>
              <span className="min-w-0 truncate text-[12.5px] text-mute" title={e.actor?.email ?? undefined}>
                {e.actor ? `${e.actor.name ?? e.actor.email}` : e.actorScope === 'platform' ? 'Platform account' : 'Shop staff'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {total > AUDIT_PAGE && (
        <div className={cx('flex items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-5')}>
          <Button size="sm" onClick={onPrev} disabled={offset === 0 || loading}>
            Newer
          </Button>
          <Button size="sm" onClick={onNext} disabled={offset + AUDIT_PAGE >= total || loading}>
            Older
          </Button>
        </div>
      )}
    </Panel>
  );
}
