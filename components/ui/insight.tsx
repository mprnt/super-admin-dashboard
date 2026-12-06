'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import type { Readiness } from '../../lib/readiness.ts';
import { Icons } from './icons';
import { cx } from './primitives';

function meterTone(r: Readiness): string {
  if (r.done === r.total) return 'bg-ok';
  if (r.total - r.done <= 2) return 'bg-warn';
  return 'bg-bad';
}

/**
 * How ready a partner is: a row of ruled cells, one per check, inked when done. The figure
 * beside it says the same in words, so colour is never the only signal.
 */
export function ReadinessMeter({ readiness, onRail = false }: { readiness: Readiness; onRail?: boolean }) {
  const tone = meterTone(readiness);
  return (
    <span className="inline-flex shrink-0 items-center gap-2" title={`${readiness.done} of ${readiness.total} ready`}>
      <span aria-hidden className="flex gap-[2px]">
        {readiness.checks.map((c) => (
          <span key={c.key} className={cx('h-[10px] w-[6px] border border-ink/40', c.done ? `${tone} border-transparent` : 'bg-transparent')} />
        ))}
      </span>
      <span className={cx('font-mono text-[11.5px] font-semibold', onRail ? 'text-side-mute' : 'text-mute')}>
        {readiness.done}/{readiness.total}
      </span>
      <span className="sr-only">
        {readiness.done} of {readiness.total} readiness checks done
      </span>
    </span>
  );
}

/** Every readiness check, each linking to the page where it is seen or fixed. */
export function ReadinessChecklist({ readiness, base }: { readiness: Readiness; base: string }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {readiness.checks.map((c) => (
        <li key={c.key}>
          <Link href={base + c.path} className="group flex items-center gap-3 py-3 transition hover:bg-brand-soft/50">
            <span
              className={cx(
                'grid h-6 w-6 shrink-0 place-items-center border-[1.5px]',
                c.done ? 'border-ok text-ok' : 'border-bad text-bad'
              )}
            >
              {c.done ? <Icons.check className="h-3.5 w-3.5" /> : <Icons.cross className="h-3.5 w-3.5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-ink">{c.label}</span>
              <span className="block truncate text-[12.5px] text-mute">{c.detail}</span>
            </span>
            <span className="sr-only">{c.done ? 'Done' : 'Missing'}</span>
            <span className="text-mute transition group-hover:translate-x-0.5 group-hover:text-ink">
              <Icons.chevron />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A count for the navigation: a small stamped square, red only when it needs a person. */
export function RailBadge({ value, alert = false }: { value: number | null | undefined; alert?: boolean }) {
  if (value === null || value === undefined || value === 0) return null;
  return (
    <span
      className={cx(
        'tnum inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-[3px] px-1 font-mono text-[11px] font-bold leading-[18px]',
        alert ? 'bg-bad text-white' : 'border border-ink/40 text-mute'
      )}
    >
      {value > 99 ? '99+' : value}
    </span>
  );
}

/**
 * A level as an ink gauge: a ruled horizontal bar with tick marks every quarter. Low is red,
 * and the figure is always written out beside it.
 */
export function Gauge({ label, value, lowBelow = 20 }: { label: string; value: number | null; lowBelow?: number }) {
  const known = value !== null && Number.isFinite(value);
  const pct = known ? Math.max(0, Math.min(100, value)) : 0;
  const low = known && pct < lowBelow;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between text-[10.5px] font-semibold uppercase tracking-[0.1em] text-mute">
        <span>{label}</span>
        <span className={cx('font-mono text-[11.5px] normal-case tracking-normal', low ? 'text-bad' : 'text-ink')}>{known ? `${Math.round(pct)}%` : 'n/a'}</span>
      </div>
      <div className="relative mt-1.5 h-[8px] border border-ink/50" role="img" aria-label={`${label} ${known ? `${Math.round(pct)} percent` : 'not reported'}`}>
        <span className={cx('absolute inset-y-0 left-0', low ? 'bg-bad' : 'bg-brand-text')} style={{ width: `${pct}%` }} />
        {[25, 50, 75].map((t) => (
          <span key={t} aria-hidden className="absolute inset-y-0 w-px bg-bg/70" style={{ left: `${t}%` }} />
        ))}
      </div>
    </div>
  );
}

/**
 * A figure over time as a drawn line with a soft fill, a faint guide at the peak, and a
 * scrubber: move across it (or arrow-key through it) and the date and amount are read out
 * above. The same figures are in the reports, so the chart is a summary, never the only
 * place a number lives.
 */
export function RevenueChart({ points, format, height = 220 }: { points: { label: string; value: number }[]; format: (v: number) => string; height?: number }) {
  const gid = useId();
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  if (points.length === 0) return <p className="py-10 text-center text-[13px] text-mute">No sales in this period yet.</p>;

  const W = 1000;
  const H = 200;
  const padTop = 18;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = points.length > 1 ? W / (points.length - 1) : 0;
  const x = (i: number) => (points.length > 1 ? i * step : W / 2);
  const y = (v: number) => padTop + (1 - v / max) * (H - padTop - 2);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`;

  const at = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    setHover(Math.round(ratio * (points.length - 1)));
  };

  const shown = hover === null ? null : points[hover]!;

  return (
    <div className="select-none">
      <div className="flex h-6 items-baseline justify-between text-[12px]" aria-live="polite">
        <span className="font-mono text-mute">{shown ? shown.label : `peak ${format(max)}`}</span>
        <span className="font-mono font-semibold text-ink">{shown ? format(shown.value) : ''}</span>
      </div>
      <div
        ref={box}
        className="relative touch-pan-y"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={`Revenue over the period, from ${points[0]!.label} to ${points[points.length - 1]!.label}. Peak ${format(max)}.`}
        onPointerMove={(e) => at(e.clientX)}
        onPointerDown={(e) => at(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1));
          else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? points.length) - 1));
          else if (e.key === 'Escape') setHover(null);
        }}
        onBlur={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgb(var(--c-brand-text))" stopOpacity="0.26" />
              <stop offset="1" stopColor="rgb(var(--c-brand-text))" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((g) => (
            <line key={g} x1="0" x2={W} y1={padTop + g * (H - padTop - 2)} y2={padTop + g * (H - padTop - 2)} stroke="rgb(var(--c-line-strong))" strokeWidth="1" strokeDasharray={g === 1 ? undefined : '3 5'} vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area} fill={`url(#${gid})`} />
          <path d={line} fill="none" stroke="rgb(var(--c-brand-text))" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="rgb(var(--c-ink))" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {hover !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-text bg-bg"
            style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(points[hover]!.value) / H) * 100}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[11px] text-mute">
        <span>{points[0]!.label}</span>
        <span>{points[points.length - 1]!.label}</span>
      </div>
    </div>
  );
}
