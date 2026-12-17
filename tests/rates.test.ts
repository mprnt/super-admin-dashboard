import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceChangeLines, shopWideCount } from '../lib/rates.ts';
import type { PlatformRate } from '../lib/types.ts';

const rate = (over: Partial<PlatformRate>): PlatformRate => ({
  organizationId: 'org-1',
  kioskId: null,
  paperTypeCode: 'A4_PLAIN',
  paperTypeLabel: 'A4 plain',
  colorMode: 'bw',
  printSides: 'single',
  minUnits: 1,
  pricePerPage: 5,
  effectiveFrom: '2026-01-01T00:00:00Z',
  ...over,
});

test('shopWideCount counts the partner\'s shop-wide prices only', () => {
  const rates = [
    rate({}),
    rate({ colorMode: 'color' }),
    rate({ kioskId: 'k1' }),
    rate({ organizationId: 'org-2' }),
    rate({ organizationId: null }),
  ];
  assert.equal(shopWideCount(rates, 'org-1'), 2);
  assert.equal(shopWideCount(rates, 'org-3'), 0);
});

test('priceChangeLines reads a pricing change as prices, including two-sided sheets', () => {
  const lines = priceChangeLines({
    before: [{ paperType: 'A4_PLAIN', colorMode: 'bw', printSides: 'single', pricePerPage: 5 }],
    after: [
      { paperType: 'A4_PLAIN', colorMode: 'bw', printSides: 'single', pricePerPage: 5 },
      { paperType: 'A4_PLAIN', colorMode: 'bw', printSides: 'double', pricePerPage: 8 },
    ],
  });
  assert.equal(lines.before.length, 1);
  assert.match(lines.before[0]!, /^A4_PLAIN · B&W · one side, per page · /);
  assert.equal(lines.after.length, 2);
  assert.match(lines.after[1]!, /two sides, per sheet/);
});

test('priceChangeLines copes with an old entry with no sides and with no before', () => {
  const lines = priceChangeLines({ before: [], after: [{ paperType: 'A3_PLAIN', colorMode: 'color', pricePerPage: 12 }] });
  assert.deepEqual(lines.before, []);
  assert.match(lines.after[0]!, /^A3_PLAIN · Colour · one side, per page/);
  assert.deepEqual(priceChangeLines(undefined), { before: [], after: [] });
});
