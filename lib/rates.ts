/**
 * Pure helpers for the rates the shops charge, as the console shows them. No React
 * and no API imports at runtime, so they run under `node --test`.
 */
import type { PlatformRate } from './types.ts';
import { money } from './format.ts';

/** How many shop-wide prices a partner has set (not counting per-QR-point ones). */
export function shopWideCount(rates: readonly PlatformRate[], orgId: string): number {
  return rates.filter((r) => r.organizationId === orgId && !r.kioskId).length;
}

/** One line of a price change in the activity log, such as "A4 plain · B&W · one side · ₹5.00". */
export function priceLine(row: {
  paperType?: string;
  paperTypeCode?: string;
  colorMode?: string;
  printSides?: string;
  pricePerPage?: number;
  minUnits?: number;
}): string {
  const paper = row.paperType ?? row.paperTypeCode ?? 'Paper';
  const colour = row.colorMode === 'color' ? 'Colour' : 'B&W';
  const sides = row.printSides === 'double' ? 'two sides, per sheet' : 'one side, per page';
  const price = typeof row.pricePerPage === 'number' ? money(row.pricePerPage) : '—';
  const band = row.minUnits && row.minUnits > 1 ? ` · from ${row.minUnits}` : '';
  return `${paper} · ${colour} · ${sides}${band} · ${price}`;
}

/**
 * The before and after of a pricing audit entry, as readable lines. Entries written
 * before sides existed have no printSides, and read as one side.
 */
export function priceChangeLines(details: unknown): { before: string[]; after: string[] } {
  const d = (details ?? {}) as { before?: unknown; after?: unknown };
  const toLines = (list: unknown): string[] =>
    Array.isArray(list) ? list.map((row) => priceLine(row as Parameters<typeof priceLine>[0])) : [];
  return { before: toLines(d.before), after: toLines(d.after) };
}
