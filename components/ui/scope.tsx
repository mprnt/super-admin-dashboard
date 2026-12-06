'use client';

import { useMemo, useState } from 'react';
import { useConsole } from '../../lib/client/console';
import { Field, Select, cx } from './primitives';

/** Which partner, QR point and printer a list is narrowed to. An empty string means "all". */
export interface Scope {
  orgId: string;
  kioskId: string;
  printerId: string;
}

const EMPTY: Scope = { orgId: '', kioskId: '', printerId: '' };

/** The scope a list is narrowed to, and a way to change it. Picking a wider choice clears the narrower ones that no longer fit. */
export function useScope(initial?: Partial<Scope>) {
  const [scope, setScope] = useState<Scope>({ ...EMPTY, ...initial });
  return [scope, setScope] as const;
}

/**
 * Three linked drop-downs: Partner, QR point, Printer. The choices come from the partners, QR
 * points and printers the console has already loaded from the backend, so they are always the
 * real ones. Choosing a partner shows only that partner's QR points and printers; choosing a QR
 * point shows only its printers. Each choice also shows how many there are.
 */
export function ScopeFilters({
  scope,
  onChange,
  lockedOrgId,
  show = ['partner', 'qr', 'printer'],
  className,
}: {
  scope: Scope;
  onChange: (next: Scope) => void;
  /** When the page already belongs to one partner, the partner choice is hidden. */
  lockedOrgId?: string;
  show?: ('partner' | 'qr' | 'printer')[];
  className?: string;
}) {
  const ctx = useConsole();
  const orgId = lockedOrgId ?? scope.orgId;

  const partners = useMemo(() => [...ctx.organizations].sort((a, b) => a.name.localeCompare(b.name)), [ctx.organizations]);
  const kiosks = useMemo(
    () => ctx.kiosks.filter((k) => !orgId || k.organizationId === orgId).sort((a, b) => a.kioskId.localeCompare(b.kioskId)),
    [ctx.kiosks, orgId]
  );
  const printers = useMemo(
    () =>
      ctx.printers
        .filter((p) => !orgId || p.organization?.id === orgId)
        .filter((p) => !scope.kioskId || p.kiosk.id === scope.kioskId)
        .sort((a, b) => a.station.label.localeCompare(b.station.label)),
    [ctx.printers, orgId, scope.kioskId]
  );

  const countFor = (id: string, kind: 'org') => (kind === 'org' ? ctx.printers.filter((p) => p.organization?.id === id).length : 0);
  const active = Boolean(scope.orgId || scope.kioskId || scope.printerId);
  const shown = show.filter((s) => !(s === 'partner' && lockedOrgId));

  return (
    <div className={cx('mb-5 flex flex-wrap items-end gap-3', className)}>
      {shown.includes('partner') && (
        <div className="min-w-[180px] flex-1 md:max-w-[260px]"><Field label="Partner">
          <Select value={scope.orgId} onChange={(e) => onChange({ orgId: e.target.value, kioskId: '', printerId: '' })}>
            <option value="">All partners ({partners.length})</option>
            {partners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {countFor(o.id, 'org')} printers
              </option>
            ))}
          </Select>
        </Field></div>
      )}
      {shown.includes('qr') && (
        <div className="min-w-[180px] flex-1 md:max-w-[260px]"><Field label="QR point">
          <Select value={scope.kioskId} onChange={(e) => onChange({ ...scope, kioskId: e.target.value, printerId: '' })}>
            <option value="">All QR points ({kiosks.length})</option>
            {kiosks.map((k) => (
              <option key={k.id} value={k.id}>
                {k.kioskId}
                {k.name ? ` · ${k.name}` : ''}
              </option>
            ))}
          </Select>
        </Field></div>
      )}
      {shown.includes('printer') && (
        <div className="min-w-[180px] flex-1 md:max-w-[260px]"><Field label="Printer">
          <Select value={scope.printerId} onChange={(e) => onChange({ ...scope, printerId: e.target.value })}>
            <option value="">All printers ({printers.length})</option>
            {printers.map((p) => (
              <option key={p.printerId} value={p.printerId}>
                {p.station.label} · {p.kiosk.code}
              </option>
            ))}
          </Select>
        </Field></div>
      )}
      {active && !lockedOrgId && (
        <button type="button" onClick={() => onChange(EMPTY)} className="h-10 px-2 text-[13px] font-semibold text-brand-text underline underline-offset-4">
          Clear filters
        </button>
      )}
    </div>
  );
}
