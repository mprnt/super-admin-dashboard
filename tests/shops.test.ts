import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  colorLabel,
  subscriptionStateExplanation,
  subscriptionStateLabel,
  subscriptionSummary,
  subscriptionTone,
  kioskLabel,
  kioskLabelMap,
  overviewCounts,
  priceLines,
  printerCapabilities,
  shopTotals,
  sortedLoadouts,
  sortedPrinters,
  ERASE_LABELS,
  eraseReady,
  eraseRowLines,
} from '../lib/shops.ts';
import type { PlatformShopOverview, PlatformShopPrice, PlatformShopPrinter, PlatformShopSummary } from '../lib/types.ts';

const K1 = '11111111-1111-4111-8111-111111111111';
const K2 = '22222222-2222-4222-8222-222222222222';

const price = (over: Partial<PlatformShopPrice> & Pick<PlatformShopPrice, 'paperTypeCode' | 'colorMode' | 'pricePerPage'>): PlatformShopPrice => ({
  kioskId: null,
  printSides: 'single',
  minUnits: 1,
  paperTypeLabel: over.paperTypeCode,
  effectiveFrom: '2026-01-01T00:00:00.000Z',
  ...over,
});

const printer = (over: Partial<PlatformShopPrinter> & Pick<PlatformShopPrinter, 'id' | 'name' | 'kioskId' | 'kioskCode'>): PlatformShopPrinter => ({
  status: 'online',
  kioskName: 'Front desk',
  supportsColor: true,
  supportsDoubleSided: false,
  maxCopies: 10,
  loadouts: [],
  ...over,
});

const shop = (over: Partial<PlatformShopSummary> & Pick<PlatformShopSummary, 'id' | 'name'>): PlatformShopSummary => ({
  slug: over.name.toLowerCase(),
  status: 'active',
  kiosks: 0,
  printers: 0,
  enabledLoadouts: 0,
  lastActivityAt: null,
  ...over,
});

test('shop totals add up across the list, and an empty list is all zeros', () => {
  assert.deepEqual(shopTotals([]), { shops: 0, kiosks: 0, printers: 0, enabledLoadouts: 0 });
  assert.deepEqual(
    shopTotals([
      shop({ id: 'a', name: 'Alpha', kiosks: 2, printers: 3, enabledLoadouts: 5 }),
      shop({ id: 'b', name: 'Beta', kiosks: 1, printers: 0, enabledLoadouts: 0 }),
    ]),
    { shops: 2, kiosks: 3, printers: 3, enabledLoadouts: 5 }
  );
});

test('a printer lists its capabilities in a fixed order', () => {
  assert.deepEqual(printerCapabilities(printer({ id: 'p', name: 'P', kioskId: K1, kioskCode: 'K1', supportsColor: false, supportsDoubleSided: true, maxCopies: 5 })), [
    'B&W only',
    'Double-sided',
    'Up to 5 copies',
  ]);
  assert.deepEqual(printerCapabilities({ supportsColor: true, supportsDoubleSided: false, maxCopies: 1 }), ['Colour', 'Single-sided', 'Up to 1 copies']);
});

test('loadouts sort by paper type code, so every printer lists them the same way', () => {
  const sorted = sortedLoadouts({
    loadouts: [
      { paperTypeCode: 'A4', enabled: true, updatedAt: '2026-01-01T00:00:00Z' },
      { paperTypeCode: 'A3', enabled: false, updatedAt: '2026-01-01T00:00:00Z' },
    ],
  });
  assert.deepEqual(sorted.map((l) => l.paperTypeCode), ['A3', 'A4']);
});

test('a kiosk is named with its code, and falls back to the code alone when it has no name', () => {
  assert.equal(kioskLabel({ kioskName: 'Front desk', kioskCode: 'K-01' }), 'Front desk (K-01)');
  assert.equal(kioskLabel({ kioskName: '', kioskCode: 'K-01' }), 'K-01');
});

test('printers are ordered by kiosk, then by name', () => {
  const ordered = sortedPrinters([
    printer({ id: 'p3', name: 'Zed', kioskId: K2, kioskCode: 'K-02', kioskName: 'Back' }),
    printer({ id: 'p2', name: 'Beta', kioskId: K1, kioskCode: 'K-01', kioskName: 'Front' }),
    printer({ id: 'p1', name: 'Alpha', kioskId: K1, kioskCode: 'K-01', kioskName: 'Front' }),
  ]);
  // 'Back (K-02)' sorts before 'Front (K-01)', then Alpha before Beta within the Front kiosk.
  assert.deepEqual(ordered.map((p) => p.id), ['p3', 'p1', 'p2']);
});

test('colour mode reads as B&W or Colour', () => {
  assert.equal(colorLabel('bw'), 'B&W');
  assert.equal(colorLabel('color'), 'Colour');
});

test('a shop-wide price that a kiosk replaces is marked, and names the kiosk', () => {
  const labels = new Map([[K1, 'Front desk (K-01)']]);
  const lines = priceLines(
    [
      price({ paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 2 }),
      price({ kioskId: K1, paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 3 }),
    ],
    labels
  );
  const shopLine = lines.find((l) => l.kioskId === null)!;
  const kioskLine = lines.find((l) => l.kioskId === K1)!;

  assert.equal(shopLine.appliesTo, 'Every QR point');
  assert.equal(shopLine.note, 'overridden');
  assert.deepEqual(shopLine.overriddenBy, ['Front desk (K-01)']);
  assert.equal(kioskLine.appliesTo, 'Front desk (K-01)');
  assert.equal(kioskLine.note, 'overrides');
});

test('a shop-wide price no kiosk replaces carries no note, and a kiosk price for another paper type does not override it', () => {
  const lines = priceLines(
    [
      price({ paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 2 }),
      price({ kioskId: K1, paperTypeCode: 'A3', colorMode: 'bw', pricePerPage: 4 }),
      price({ kioskId: K1, paperTypeCode: 'A4', colorMode: 'color', pricePerPage: 9 }),
    ],
    new Map([[K1, 'Front desk']])
  );
  const shopLine = lines.find((l) => l.kioskId === null)!;
  assert.equal(shopLine.note, null, 'A4 B&W has no kiosk price, so nothing replaces it');
  assert.deepEqual(shopLine.overriddenBy, []);
  for (const l of lines.filter((x) => x.kioskId)) {
    assert.equal(l.note, null, `${l.paperTypeCode} ${l.colorMode} is not a replacement of a shop-wide price`);
  }
});

test('rows read in order: shop-wide first, then kiosks by label, paper type, B&W before colour', () => {
  const lines = priceLines(
    [
      price({ kioskId: K2, paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 1 }),
      price({ paperTypeCode: 'A4', colorMode: 'color', pricePerPage: 7 }),
      price({ paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 2 }),
      price({ kioskId: K1, paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 1 }),
    ],
    new Map([
      [K1, 'Alpha kiosk'],
      [K2, 'Beta kiosk'],
    ])
  );
  assert.deepEqual(
    lines.map((l) => `${l.appliesTo}:${l.colorMode}`),
    ['Every QR point:bw', 'Every QR point:color', 'Alpha kiosk:bw', 'Beta kiosk:bw']
  );
});

test('a kiosk with no name in the printers is shown by its ID, not left blank', () => {
  const [line] = priceLines([price({ kioskId: K2, paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 1 })], new Map());
  assert.equal(line?.appliesTo, K2);
});

test('the kiosk label map comes from the printers, one entry per kiosk', () => {
  const map = kioskLabelMap([
    printer({ id: 'p1', name: 'One', kioskId: K1, kioskCode: 'K-01', kioskName: 'Front' }),
    printer({ id: 'p2', name: 'Two', kioskId: K1, kioskCode: 'K-01', kioskName: 'Front' }),
  ]);
  assert.equal(map.size, 1);
  assert.equal(map.get(K1), 'Front (K-01)');
});

test('overview counts: kiosks are counted once each, enabled loadouts across printers', () => {
  const overview: PlatformShopOverview = {
    shop: { id: 'a', name: 'Alpha', slug: 'alpha', status: 'active' },
    subscription: null,
    printers: [
      printer({
        id: 'p1',
        name: 'One',
        kioskId: K1,
        kioskCode: 'K-01',
        loadouts: [
          { paperTypeCode: 'A4', enabled: true, updatedAt: '2026-01-01T00:00:00Z' },
          { paperTypeCode: 'A3', enabled: false, updatedAt: '2026-01-01T00:00:00Z' },
        ],
      }),
      printer({ id: 'p2', name: 'Two', kioskId: K1, kioskCode: 'K-01', loadouts: [{ paperTypeCode: 'A4', enabled: true, updatedAt: '2026-01-01T00:00:00Z' }] }),
    ],
    currentPrices: [price({ paperTypeCode: 'A4', colorMode: 'bw', pricePerPage: 2 })],
    scheduledPrices: [],
  };
  assert.deepEqual(overviewCounts(overview), { printers: 2, kiosks: 1, enabledLoadouts: 2, currentPrices: 1 });
});

test('each subscription state has a plain-words label, a tone and an explanation', () => {
  const states = ['active', 'reminder', 'due', 'grace', 'locked'] as const;
  assert.deepEqual(states.map(subscriptionStateLabel), ['Paid up', 'Bill coming up', 'Bill due today', 'Unpaid, in grace period', 'Locked']);
  assert.deepEqual(states.map(subscriptionTone), ['ok', 'amber', 'warn', 'warn', 'bad']);
  for (const st of states) assert.ok(subscriptionStateExplanation(st).length > 20, st);
});

test('only the locked state tells the operator that QR points are locked', () => {
  for (const st of ['active', 'reminder', 'due', 'grace'] as const) {
    assert.equal(subscriptionStateExplanation(st).includes('QR points are locked'), false, st);
  }
  assert.equal(subscriptionStateExplanation('locked').includes('QR points are locked'), true);
});

test('a subscription summary carries the label, explanation and tone together', () => {
  const summary = subscriptionSummary({
    state: 'grace',
    billDate: '2026-12-01',
    graceEndsOn: '2026-12-06',
    printerCount: 2,
    amount: 599,
    lastPaidBillDate: null,
  });
  assert.equal(summary.label, 'Unpaid, in grace period');
  assert.equal(summary.tone, 'warn');
});

// ---------------------------------------------------------------------------
// Removing a shop
// ---------------------------------------------------------------------------

test('the removal list names only tables with rows, in a fixed order, and never shows raw keys', () => {
  const lines = eraseRowLines({
    print_jobs: 4,
    kiosks: 2,
    payments: 0,
    print_queue_printer_refs_cleared: 3,
    unknown_table: 9,
  });
  assert.deepEqual(
    lines.map((l) => l.label),
    [ERASE_LABELS.kiosks, ERASE_LABELS.print_jobs]
  );
  assert.equal(lines[0]!.count, 2);
});

test('removal stays locked until the slug is typed exactly and a code is entered', () => {
  const slug = 'alpha-shop';
  assert.equal(eraseReady({ slug, typed: '', code: '123456' }), false);
  assert.equal(eraseReady({ slug, typed: 'alpha-shop-2', code: '123456' }), false);
  assert.equal(eraseReady({ slug, typed: 'Alpha-Shop', code: '123456' }), false);
  assert.equal(eraseReady({ slug, typed: slug, code: '12345' }), false);
  assert.equal(eraseReady({ slug, typed: ` ${slug} `, code: '123456' }), true);
  assert.equal(eraseReady({ slug, typed: slug, code: 'ABCDE-FGHIJ' }), true); // a recovery code
});

test('a two-sided price sits beside the one-sided one for the same paper and colour, one-sided first', () => {
  const lines = priceLines(
    [
      price({ paperTypeCode: 'A4', colorMode: 'bw', printSides: 'double', pricePerPage: 8 }),
      price({ paperTypeCode: 'A4', colorMode: 'bw', printSides: 'single', pricePerPage: 5 }),
    ],
    new Map()
  );
  assert.deepEqual(
    lines.map((l) => [l.printSides, l.pricePerPage]),
    [
      ['single', 5],
      ['double', 8],
    ]
  );
});
