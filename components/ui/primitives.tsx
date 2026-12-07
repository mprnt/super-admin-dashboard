'use client';

import Link from 'next/link';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import type { Tone } from '../../lib/tree.ts';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * The console reads like a printed ledger. Sections are ruled, not boxed. Status is a stamp.
 * Figures are serif. Nothing here is a card with a shadow.
 */

/** Tones for status: always paired with a text label, never colour alone. */
const STAMP: Record<Tone, string> = {
  ok: 'border-ok/55 text-ok',
  warn: 'border-warn/60 text-warn',
  bad: 'border-bad/60 text-bad',
  muted: 'border-line-strong text-mute',
  amber: 'border-brand-text/50 text-brand-text',
};

const DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
  muted: 'bg-mute/60',
  amber: 'bg-brand-text',
};

/**
 * A status stamp: a small outlined label in capitals, like a rubber stamp on a job ticket.
 * The label is always text; the square only repeats it.
 */
export function Pill({ tone = 'muted', children, dot = false }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-1.5 py-[2px] text-[10.5px] font-semibold uppercase leading-[1.3] tracking-[0.09em]',
        STAMP[tone]
      )}
    >
      {dot && <span aria-hidden className={cx('h-[6px] w-[6px] shrink-0 rounded-[1px]', DOT[tone])} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function StatusDot({ tone }: { tone?: Tone }) {
  return <span aria-hidden className={cx('inline-block h-[7px] w-[7px] shrink-0 rounded-[1px]', DOT[tone ?? 'muted'])} />;
}

/** A small label in capitals above a group of fields or figures. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-[11px] font-semibold uppercase tracking-[0.12em] text-mute', className)}>{children}</p>;
}

/**
 * A section of the ledger. A heavy rule across the top, a serif heading, and the body
 * set straight on the page. `flush` is kept for callers that put a table or list under the
 * heading; both forms look the same now, because nothing is boxed.
 */
export function Panel({
  title,
  hint,
  actions,
  children,
  className,
  id,
  flush = false,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
  flush?: boolean;
}) {
  return (
    <section id={id} className={cx('min-w-0 border-t-[2px] border-ink/85', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pb-1 pt-3.5">
          <div className="min-w-0">
            {title && <h2 className="text-[20px] font-semibold leading-tight text-ink">{title}</h2>}
            {hint && <p className="mt-1 max-w-2xl text-[13px] leading-snug text-mute">{hint}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? 'pt-3' : 'pt-4'}>{children}</div>
    </section>
  );
}

/** Every field the record has, as a ruled list: the label small and quiet, the value plain. */
export function KV({
  items,
  columns = 2,
}: {
  items: { label: string; value: ReactNode; mono?: boolean; wide?: boolean }[];
  columns?: 1 | 2 | 3;
}) {
  const grid = columns === 3 ? 'md:grid-cols-3' : columns === 2 ? 'md:grid-cols-2' : 'grid-cols-1';
  return (
    <dl className={cx('grid grid-cols-1 gap-x-10', grid)}>
      {items.map((item) => (
        <div key={item.label} className={cx('min-w-0 border-b border-line py-3', item.wide && 'md:col-span-2')}>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-mute">{item.label}</dt>
          <dd className={cx('mt-1 break-words text-[14.5px] text-ink', item.mono && 'font-mono text-[12.5px]')}>
            {item.value ?? <span className="text-mute">Not set</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const STAT_TONE: Partial<Record<Tone, string>> = { bad: 'text-bad', warn: 'text-warn', ok: 'text-ok' };

/**
 * A headline figure, set like a ledger column head: a heavy rule, the label in capitals,
 * and the number large in serif. No box around it. With `href` it is a link to where the
 * figure is explained.
 */
export function Stat({
  label,
  value,
  sub,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <>
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{label}</div>
      <div
        className={cx(
          'tnum serif mt-1.5 whitespace-nowrap text-[36px] font-medium leading-none tracking-tight',
          (tone && STAT_TONE[tone]) ?? 'text-ink'
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-2 line-clamp-2 text-[13px] leading-snug text-mute">{sub}</div>}
    </>
  );
  const base = 'block min-w-0 border-t-[2px] border-ink/85 pt-3';
  if (href) {
    return (
      <Link href={href} className={cx(base, 'group transition hover:border-brand-text')}>
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}

/** A change against the previous period, in mono with an arrow, or a plain note when there is none. */
export function Delta({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return <span className="text-[13px] text-mute">No earlier period to compare</span>;
  }
  const up = value >= 0;
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-mute">
      <span className={cx('tnum font-mono text-[13px] font-semibold', up ? 'text-ok' : 'text-bad')}>
        {up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
      </span>
      against the period before
    </span>
  );
}

const BUTTON: Record<'default' | 'primary' | 'danger' | 'ghost', string> = {
  default: 'border border-ink/35 bg-transparent text-ink hover:border-ink hover:bg-raised',
  primary: 'border border-brand bg-brand text-brand-ink hover:brightness-110',
  danger: 'border border-bad/50 bg-transparent text-bad hover:bg-bad/10',
  ghost: 'border border-transparent text-brand-text hover:bg-brand-soft',
};

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] font-semibold transition select-none disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text active:translate-y-px';

const BUTTON_SIZE = {
  sm: 'min-h-[40px] px-3.5 text-[13px] md:min-h-[32px]',
  md: 'min-h-[46px] px-5 text-[14px] md:min-h-[40px]',
} as const;

/** A button. At least 40px tall on a phone, the touch target size; compact on a desk. */
export function Button({
  variant = 'default',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON; size?: 'sm' | 'md' }) {
  return <button type="button" {...props} className={cx(BUTTON_BASE, BUTTON_SIZE[size], BUTTON[variant], className)} />;
}

export function LinkButton({
  href,
  children,
  variant = 'default',
  size = 'md',
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof BUTTON;
  size?: 'sm' | 'md';
}) {
  return (
    <Link href={href} className={cx(BUTTON_BASE, BUTTON_SIZE[size], BUTTON[variant])}>
      {children}
    </Link>
  );
}

const FIELD =
  'w-full min-h-[46px] rounded-[8px] border-[1.5px] border-line-strong bg-surface px-3.5 py-2.5 text-ink placeholder:text-mute/60 transition hover:border-ink/45 focus:border-brand-text focus:outline-none focus:ring-4 focus:ring-brand-text/15 disabled:opacity-50 aria-[invalid=true]:border-bad md:min-h-[42px]';

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[13px] font-semibold text-ink">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-[12.5px] leading-snug text-mute">{hint}</span>}
      {error && <span className="mt-1.5 block text-[12.5px] font-medium text-bad">{error}</span>}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(FIELD, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cx(FIELD, 'appearance-none bg-[length:14px] bg-[right_0.85rem_center] bg-no-repeat pr-9', props.className)}
      style={{ backgroundImage: CHEVRON, ...props.style }}
    />
  );
}

/** A small down-chevron for selects, drawn in the mute colour so it reads in both themes. */
const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%238A8F82' stroke-width='1.8'%3E%3Cpath d='M5 8l5 5 5-5'/%3E%3C/svg%3E\")";

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(FIELD, 'min-h-[96px]', props.className)} />;
}

const NOTICE = {
  warn: 'border-warn bg-warn/8 text-ink',
  bad: 'border-bad bg-bad/8 text-ink',
  ok: 'border-ok bg-ok/8 text-ink',
  info: 'border-info bg-info/8 text-ink',
} as const;

/** A margin note: a ruled bar down the left and tinted paper, set in plain ink. */
export function Notice({ tone = 'warn', children }: { tone?: keyof typeof NOTICE; children: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : 'note'} className={cx('border-l-[3px] px-4 py-3 text-[13.5px] leading-relaxed', NOTICE[tone])}>
      {children}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-y border-dashed border-line-strong px-5 py-10 text-center">
      <p className="serif text-[18px] font-medium text-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-[13px] text-mute">{children}</p>}
    </div>
  );
}

/** A placeholder in the shape of the content, so the page does not jump when data arrives. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton', className)} />;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="space-y-3 py-3">
      <span className="sr-only">{label}…</span>
      <Skeleton className="h-3.5 w-2/3" />
      <Skeleton className="h-3.5 w-1/2" />
      <Skeleton className="h-3.5 w-3/5" />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-bad bg-bad/8 px-4 py-3 text-[13.5px] text-ink">
      <span className="min-w-0 flex-1">{error}</span>
      {onRetry && (
        <Button size="sm" variant="danger" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/**
 * Sub-navigation within one partner: plain words on a ruled line, the current page marked
 * by a heavy green underline. Scrolls sideways on a phone, with the edge fading out.
 */
export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number | null }[] }) {
  return (
    <nav aria-label="Sections" className="relative">
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] md:mx-0 md:px-0 md:[mask-image:none]">
        <div className="flex w-max gap-6 md:w-auto md:flex-wrap">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cx(
                'relative inline-flex h-11 items-center gap-1.5 whitespace-nowrap text-[14px] transition',
                item.active ? 'font-semibold text-ink' : 'text-mute hover:text-ink'
              )}
            >
              {item.label}
              {item.count !== undefined && item.count !== null && (
                <span className="tnum font-mono text-[11.5px] font-medium text-mute">{item.count}</span>
              )}
              {item.active && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-brand-text" />}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}

export function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[12.5px]">{children}</span>;
}

/** A small set of mutually exclusive choices, such as a reporting period: one ruled strip, the chosen one filled. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-[6px] border border-ink/70">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'min-h-[36px] whitespace-nowrap px-3.5 text-[12.5px] font-semibold uppercase tracking-[0.06em] transition md:min-h-[32px]',
              i > 0 && 'border-l border-ink/30',
              on ? 'bg-ink text-bg' : 'text-ink/70 hover:bg-raised hover:text-ink'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
