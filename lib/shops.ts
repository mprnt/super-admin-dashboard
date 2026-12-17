/**
 * The platform's read-only view of a shop: its printers, loadouts and prices.
 * Pure, so the ordering, the override rule and the labels are tested without a
 * browser.
 *
 * The one rule that matters here: a price set for a QR point (kiosk) overrides
 * the shop-wide price for that kiosk, for the same paper type and colour mode.
 * Every other kiosk keeps the shop-wide price. A shop-wide row that a kiosk
 * price overrides is marked, so nobody reads it as the price a kiosk charges.
 */

import type { Tone } from './tree.ts';
import type {
  PlatformShopOverview,
  PlatformShopPrice,
  PlatformShopPrinter,
  PlatformShopSubscription,
  PlatformShopSummary,
  SubscriptionState,
} from './types.ts';

export interface ShopTotals {
  shops: number;
  kiosks: number;
  printers: number;
  enabledLoadouts: number;
}

/** Sums across the shop list, for the header of the list page. */
export function shopTotals(shops: PlatformShopSummary[]): ShopTotals {
  return shops.reduce<ShopTotals>(
    (acc, s) => ({
      shops: acc.shops + 1,
      kiosks: acc.kiosks + s.kiosks,
      printers: acc.printers + s.printers,
      enabledLoadouts: acc.enabledLoadouts + s.enabledLoadouts,
    }),
    { shops: 0, kiosks: 0, printers: 0, enabledLoadouts: 0 }
  );
}

export function colorLabel(mode: PlatformShopPrice['colorMode']): string {
  return mode === 'color' ? 'Colour' : 'B&W';
}

/** A printer's capabilities as short labels, in a fixed order. */
export function printerCapabilities(p: Pick<PlatformShopPrinter, 'supportsColor' | 'supportsDoubleSided' | 'maxCopies'>): string[] {
  return [
    p.supportsColor ? 'Colour' : 'B&W only',
    p.supportsDoubleSided ? 'Double-sided' : 'Single-sided',
    `Up to ${p.maxCopies} copies`,
  ];
}

/** Loadouts in paper-type order, so every printer lists its paper types the same way. */
export function sortedLoadouts(p: Pick<PlatformShopPrinter, 'loadouts'>): PlatformShopPrinter['loadouts'] {
  return [...p.loadouts].sort((a, b) => a.paperTypeCode.localeCompare(b.paperTypeCode));
}

/** A printer's kiosk as "Front desk (K-01)", falling back to the code when it has no name. */
export function kioskLabel(p: Pick<PlatformShopPrinter, 'kioskName' | 'kioskCode'>): string {
  return p.kioskName ? `${p.kioskName} (${p.kioskCode})` : p.kioskCode;
}

/** Printers in kiosk order, then by name. */
export function sortedPrinters(printers: PlatformShopPrinter[]): PlatformShopPrinter[] {
  return [...printers].sort((a, b) => kioskLabel(a).localeCompare(kioskLabel(b)) || a.name.localeCompare(b.name));
}

export type PriceNote = 'overridden' | 'overrides' | null;

/** One price, ready to show: who it applies to and whether a kiosk price takes its place. */
export interface PriceLine {
  kioskId: string | null;
  /** "Every QR point" for a shop-wide price, otherwise the kiosk's label. */
  appliesTo: string;
  paperTypeCode: string;
  paperTypeLabel: string;
  colorMode: PlatformShopPrice['colorMode'];
  printSides: PlatformShopPrice['printSides'];
  /** The band this line starts at. 1 is the price from the first page. */
  minUnits: number;
  pricePerPage: number;
  effectiveFrom: string;
  /**
   * 'overridden': a shop-wide price that at least one QR point replaces.
   * 'overrides': a QR point price that replaces the shop-wide price for that QR point.
   * null: nothing replaces it.
   */
  note: PriceNote;
  /** For 'overridden': the labels of the QR points that replace this price. */
  overriddenBy: string[];
}

const priceKey = (p: Pick<PlatformShopPrice, 'paperTypeCode' | 'colorMode' | 'printSides'>) =>
  `${p.paperTypeCode}|${p.colorMode}|${p.printSides ?? 'single'}`;

/**
 * A price list as rows for one table: shop-wide prices first, then each kiosk's
 * prices by kiosk label, each group in paper-type order with B&W before colour.
 *
 * Overrides are worked out inside the list given. Pass the current prices to get
 * the override notes for what is in force now. `kioskLabels` names each kiosk; a
 * kiosk with no label falls back to its ID.
 */
export function priceLines(prices: PlatformShopPrice[], kioskLabels: Map<string, string>): PriceLine[] {
  const label = (kioskId: string) => kioskLabels.get(kioskId) ?? kioskId;
  const sidesRank = (p: PlatformShopPrice) => (p.printSides === 'double' ? 1 : 0);
  const bySort = (a: PlatformShopPrice, b: PlatformShopPrice) =>
    a.paperTypeCode.localeCompare(b.paperTypeCode) ||
    (a.colorMode === b.colorMode ? 0 : a.colorMode === 'bw' ? -1 : 1) ||
    sidesRank(a) - sidesRank(b) ||
    a.minUnits - b.minUnits;

  const kioskPrices = prices.filter((p) => p.kioskId);
  const shopPrices = prices.filter((p) => !p.kioskId).sort(bySort);
  const kioskOrder = (a: PlatformShopPrice, b: PlatformShopPrice) =>
    label(a.kioskId ?? '').localeCompare(label(b.kioskId ?? '')) || bySort(a, b);
  const kioskRows = [...kioskPrices].sort(kioskOrder);

  const shopKeys = new Set(shopPrices.map(priceKey));

  const shopLines: PriceLine[] = shopPrices.map((p) => {
    const overriddenBy = kioskPrices
      .filter((k) => priceKey(k) === priceKey(p))
      .map((k) => label(k.kioskId ?? ''));
    // A set's note sits on its first band only, so a set of bands reads as one thing.
    const first = p.minUnits === 1;
    return {
      kioskId: null,
      appliesTo: 'Every QR point',
      paperTypeCode: p.paperTypeCode,
      paperTypeLabel: p.paperTypeLabel,
      colorMode: p.colorMode,
      printSides: p.printSides ?? 'single',
      minUnits: p.minUnits,
      pricePerPage: p.pricePerPage,
      effectiveFrom: p.effectiveFrom,
      note: first && overriddenBy.length > 0 ? 'overridden' : null,
      overriddenBy: first ? overriddenBy : [],
    };
  });

  const kioskLines: PriceLine[] = kioskRows.map((p) => ({
    kioskId: p.kioskId,
    appliesTo: label(p.kioskId ?? ''),
    paperTypeCode: p.paperTypeCode,
    paperTypeLabel: p.paperTypeLabel,
    colorMode: p.colorMode,
    printSides: p.printSides ?? 'single',
    minUnits: p.minUnits,
    pricePerPage: p.pricePerPage,
    effectiveFrom: p.effectiveFrom,
    note: p.minUnits === 1 && shopKeys.has(priceKey(p)) ? 'overrides' : null,
    overriddenBy: [],
  }));

  return [...shopLines, ...kioskLines];
}

/** Kiosk ID to a readable label, taken from the printers (the only place the overview names a kiosk). */
export function kioskLabelMap(printers: PlatformShopPrinter[]): Map<string, string> {
  return new Map(printers.map((p) => [p.kioskId, kioskLabel(p)]));
}

/** Overall counts shown in the header of the shop page. */
export function overviewCounts(o: PlatformShopOverview) {
  const enabled = o.printers.reduce((n, p) => n + p.loadouts.filter((l) => l.enabled).length, 0);
  const kiosks = new Set(o.printers.map((p) => p.kioskId)).size;
  return { printers: o.printers.length, kiosks, enabledLoadouts: enabled, currentPrices: o.currentPrices.length };
}

/** The subscription state as a short label, in plain words. */
export function subscriptionStateLabel(state: SubscriptionState): string {
  switch (state) {
    case 'active':
      return 'Paid up';
    case 'reminder':
      return 'Bill coming up';
    case 'due':
      return 'Bill due today';
    case 'grace':
      return 'Unpaid, in grace period';
    case 'locked':
      return 'Locked';
  }
}

/** What the state means for the shop, in one sentence. */
export function subscriptionStateExplanation(state: SubscriptionState): string {
  switch (state) {
    case 'active':
      return 'Nothing is owed yet. The next bill is more than a week away.';
    case 'reminder':
      return 'The next bill is within a week. Nothing is locked.';
    case 'due':
      return 'The bill is due today and has not been paid.';
    case 'grace':
      return 'The bill date has passed and the bill is unpaid. Printing continues until the grace period ends.';
    case 'locked':
      return 'The grace period has ended and the bill is unpaid. The shop\'s QR points are locked until it is paid.';
  }
}

export function subscriptionTone(state: SubscriptionState): Tone {
  switch (state) {
    case 'active':
      return 'ok';
    case 'reminder':
      return 'amber';
    case 'due':
    case 'grace':
      return 'warn';
    case 'locked':
      return 'bad';
  }
}

/** Printers billed at most at the top tier; the subscription amount is capped the same way. */
export const SUBSCRIPTION_PRINTER_CAP = 4;

export function subscriptionSummary(sub: PlatformShopSubscription): { label: string; explanation: string; tone: Tone } {
  return {
    label: subscriptionStateLabel(sub.state),
    explanation: subscriptionStateExplanation(sub.state),
    tone: subscriptionTone(sub.state),
  };
}

// ---------------------------------------------------------------------------
// Removing a shop. The backend reports row counts per table; these turn them
// into the list an operator reads before confirming.
// ---------------------------------------------------------------------------

/**
 * Human names for the tables an erase removes. A table the backend reports but
 * this map does not name is left out of the list, never shown raw.
 */
export const ERASE_LABELS: Readonly<Record<string, string>> = {
  kiosks: 'QR points',
  printers: 'Printers',
  printer_heartbeats: 'Printer heartbeats',
  printer_paper_loadouts: 'Paper-type settings',
  print_sessions: 'Print sessions',
  session_source_files: 'Uploaded source files',
  documents: 'Uploaded documents',
  print_jobs: 'Print jobs',
  print_queue: 'Queue entries',
  print_attempts: 'Print attempts',
  print_physical_evidence: 'Physical print records',
  payments: 'Payments',
  payment_orders: 'Payment orders',
  payment_transactions: 'Payment transactions',
  payment_refunds: 'Refunds',
  analytics_events: 'Analytics events',
  daily_stats: 'Daily statistics',
  price_lists: 'Price lists',
  shop_price_rules: 'Price rules',
  revenue_split_terms: 'Revenue split terms',
  partner_contracts: 'Partner contract',
  billing_charges: 'Billing charges',
  partner_documents: 'Partner documents',
  partner_onboarding_drafts: 'Onboarding drafts',
  subscription_payments: 'Subscription bills',
  subscription_reminders: 'Subscription reminders',
  admin_users: 'Admin accounts',
  admin_permission_overrides: 'Admin permission overrides',
  audit_logs: 'Audit history entries',
};

/** One line per table that has rows to remove, in the order of ERASE_LABELS. */
export function eraseRowLines(rows: Record<string, number>): { key: string; label: string; count: number }[] {
  return Object.keys(ERASE_LABELS)
    .filter((key) => (rows[key] ?? 0) > 0)
    .map((key) => ({ key, label: ERASE_LABELS[key]!, count: rows[key] ?? 0 }));
}

/**
 * The confirm button stays off until the operator has typed the shop's slug
 * exactly and entered a code. The backend checks both again.
 */
export function eraseReady({ slug, typed, code }: { slug: string; typed: string; code: string }): boolean {
  return typed.trim() === slug && code.trim().length >= 6;
}
