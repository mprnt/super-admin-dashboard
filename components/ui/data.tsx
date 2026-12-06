'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, Empty, Skeleton } from './primitives';

// ---------------------------------------------------------------------------
// Lists: a table on a desktop, a stack of cards on a phone. Both show every field.
// ---------------------------------------------------------------------------

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  mono?: boolean;
  /** Pixels; keeps a column from collapsing so the table scrolls instead. */
  minWidth?: number;
  /** Left off the phone card. The row's detail page still has it. */
  hideMobile?: boolean;
}

export function DataTable<T>({
  columns,
  rows: allRows,
  rowKey,
  empty,
  rowHref,
  onRowClick,
  caption,
  loading = false,
  paginate = false,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  rowHref?: (row: T) => string | undefined;
  onRowClick?: (row: T) => void;
  caption: string;
  /** First load with nothing to show yet: placeholder rows, not an empty state. */
  loading?: boolean;
  /**
   * Shows one page at a time with the shared footer, for a list that holds every row in
   * the browser. A list the server already pages does not set this.
   */
  paginate?: boolean;
}) {
  const [pageOffset, setPageOffset] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const total = allRows.length;
  // A search or a refresh can leave the offset past the end. Step back to the last page.
  useEffect(() => {
    if (pageOffset > 0 && pageOffset >= total) setPageOffset(Math.max(0, Math.floor((total - 1) / pageSize) * pageSize));
  }, [pageOffset, total, pageSize]);
  const rows = paginate ? allRows.slice(pageOffset, pageOffset + pageSize) : allRows;
  const footer =
    paginate && total > PAGE_SIZES[0] ? (
      <Pagination
        offset={pageOffset}
        total={total}
        pageSize={pageSize}
        onOffset={setPageOffset}
        onPageSize={(n) => {
          setPageSize(n);
          setPageOffset(0);
        }}
        noun={caption.toLowerCase()}
      />
    ) : null;

  if (rows.length === 0 && loading) {
    return (
      <div role="status" aria-label={`Loading ${caption}`} className="space-y-3 border-y border-line py-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) return <Empty title={typeof empty === 'string' ? empty : 'Nothing here yet'} />;

  const [first, ...rest] = columns;
  const mobileRest = rest.filter((c) => !c.hideMobile);

  return (
    <>
      {/* Phone: each row is a card. The whole card is the tap target when it links or opens. */}
      <ul className="divide-y divide-line border-y border-line md:hidden" aria-label={caption}>
        {rows.map((row) => {
          const href = rowHref?.(row);
          const body = (
            <>
              {first && (
                <div className="serif min-w-0 text-[17px] font-medium text-ink">
                  {first.cell(row)}
                </div>
              )}
              {mobileRest.length > 0 && (
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  {mobileRest.map((c) => (
                    <div key={c.key} className={cx('min-w-0', mobileRest.length % 2 === 1 && c === mobileRest[mobileRest.length - 1] && 'col-span-2')}>
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-mute">{c.header}</dt>
                      <dd className={cx('mt-0.5 break-words text-ink', c.mono && 'font-mono text-[13px]')}>{c.cell(row) ?? '—'}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          );
          const cardClass = 'block px-1 py-4 transition hover:bg-raised/60';
          return (
            <li key={rowKey(row)}>
              {href ? (
                <Link href={href} className={cx(cardClass, 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-text')}>
                  {body}
                </Link>
              ) : onRowClick ? (
                <button type="button" onClick={() => onRowClick(row)} className={cx(cardClass, 'w-full text-left')}>
                  {body}
                </button>
              ) : (
                <div className="px-1 py-4">{body}</div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Desktop: a dense table. Wide tables scroll inside their own box, never the page. */}
      <div className="hidden md:block">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-max border-separate border-spacing-0 text-[13.5px]">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="text-left text-[10.5px] font-semibold uppercase tracking-[0.1em] text-mute">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className={cx('sticky top-0 whitespace-nowrap border-b-[1.5px] border-ink/70 bg-bg px-3 py-2 font-semibold', c.align === 'right' && 'text-right')}
                    style={c.minWidth ? { minWidth: c.minWidth } : undefined}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const href = rowHref?.(row);
                return (
                  <tr
                    key={rowKey(row)}
                    className={cx('group align-middle transition-colors hover:bg-brand-soft/60 [&:last-child>td]:border-b-[1.5px] [&:last-child>td]:border-ink/70', onRowClick && 'cursor-pointer')}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((c, i) => (
                      <td
                        key={c.key}
                        className={cx(
                          'border-b border-line px-3 py-3 text-ink',
                          c.align === 'right' && 'text-right tabular-nums',
                          c.mono && 'font-mono text-[12.5px]'
                        )}
                      >
                        {href && i === 0 ? (
                          <Link href={href} className="font-semibold text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition hover:text-brand-text hover:decoration-brand-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-text">
                            {c.cell(row)}
                          </Link>
                        ) : (
                          c.cell(row)
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {footer}
    </>
  );
}

// ---------------------------------------------------------------------------
// Page header and breadcrumbs
// ---------------------------------------------------------------------------

export function PageHeader({
  crumbs,
  title,
  meta,
  actions,
}: {
  crumbs?: { label: string; href?: string }[];
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b-[3px] border-double border-ink/80 pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">
            <ol className="flex flex-wrap items-center gap-1.5">
              {crumbs.map((c, i) => (
                <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
                  {i > 0 && <span aria-hidden>/</span>}
                  {c.href ? (
                    <Link href={c.href} className="inline-flex min-h-[32px] items-center truncate transition hover:text-brand-text md:min-h-0">
                      {c.label}
                    </Link>
                  ) : (
                    <span className="truncate text-ink/80">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="break-words text-[34px] font-medium leading-[1.05] text-ink md:text-[44px]">{title}</h1>
        {meta && <div className="mt-2.5 flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-snug text-mute">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Pagination: one footer for every long list
// ---------------------------------------------------------------------------

export const PAGE_SIZES = [25, 50, 100] as const;

/**
 * The footer under a long list. The range, the total, the page size and the way forward
 * and back are always in the same place, on every list. It never asks for more than one
 * page, so a list of five hundred rows costs the same as a list of fifty.
 */
export function Pagination({
  offset,
  total,
  pageSize,
  onOffset,
  onPageSize,
  loading = false,
  noun = 'rows',
}: {
  offset: number;
  total: number;
  pageSize: number;
  onOffset: (offset: number) => void;
  /** When given, the page size can be changed. The caller resets the offset. */
  onPageSize?: (size: number) => void;
  loading?: boolean;
  noun?: string;
}) {
  const first = total === 0 ? 0 : offset + 1;
  const last = Math.min(offset + pageSize, total);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.floor(offset / pageSize) + 1);
  const nf = new Intl.NumberFormat('en-IN');

  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 text-[13px] text-mute">
      <p aria-live="polite" className="tnum">
        {total === 0 ? `No ${noun}` : (
          <>
            Showing <span className="font-semibold text-ink">{nf.format(first)}–{nf.format(last)}</span> of{' '}
            <span className="font-semibold text-ink">{nf.format(total)}</span> {noun}
          </>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">Rows</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-9 rounded-[6px] border border-line-strong bg-surface px-2 text-[13px] text-ink"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="tnum px-1">
          Page {nf.format(page)} of {nf.format(pages)}
        </span>
        <button
          type="button"
          disabled={offset === 0 || loading}
          onClick={() => onOffset(Math.max(0, offset - pageSize))}
          className="inline-flex h-9 items-center rounded-[6px] border border-ink/35 px-3 font-semibold text-ink transition hover:border-ink hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={offset + pageSize >= total || loading}
          onClick={() => onOffset(offset + pageSize)}
          className="inline-flex h-9 items-center rounded-[6px] border border-ink/35 px-3 font-semibold text-ink transition hover:border-ink hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Toasts. On a phone they sit above the bottom tab bar, not under it.
// ---------------------------------------------------------------------------

type ToastTone = 'ok' | 'bad' | 'info';
interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastCtx = createContext<((message: string, tone?: ToastTone) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);

  const push = useCallback((message: string, tone: ToastTone = 'ok') => {
    const id = ++seq.current;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), tone === 'bad' ? 7000 : 4000);
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'bad' ? 'alert' : 'status'}
            className={cx(
              'pointer-events-auto w-full max-w-md rounded-[6px] border-l-[4px] bg-ink px-4 py-3 text-[13.5px] font-medium text-bg shadow-sheet md:w-auto',
              t.tone === 'ok' && 'border-accent',
              t.tone === 'bad' && 'border-bad',
              t.tone === 'info' && 'border-info'
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const push = useContext(ToastCtx);
  if (!push) throw new Error('useToast must be used inside ToastProvider');
  return push;
}

// ---------------------------------------------------------------------------
// Bar series. Decorative: the same numbers are in a table beside it.
// ---------------------------------------------------------------------------

export function BarSeries({ points, height = 140 }: { points: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const width = Math.max(points.length * 22, 240);
  return (
    <div className="no-scrollbar overflow-x-auto">
      <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} className="h-[140px] w-full min-w-[240px]" preserveAspectRatio="none">
        {points.map((p, i) => {
          const h = Math.max(2, (p.value / max) * (height - 8));
          return <rect key={`${p.label}-${i}`} x={i * 22 + 4} y={height - h} width={14} height={h} rx={2} className="fill-brand-text/75" />;
        })}
      </svg>
    </div>
  );
}
