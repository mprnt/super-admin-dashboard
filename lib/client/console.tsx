'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { call, messageOf } from './api';
import { isModelOne } from '../models';
import type { Kiosk, Organization, PriceList, Printer, StaffUser } from '../types';

/**
 * The whole platform's shape, loaded once and refreshed after every change:
 * partners, QR points, printers, staff and every published rate. The tree, the command palette and
 * the list pages all read from here, so a change made on one page shows on
 * every other without a manual reload.
 *
 * Detail pages still fetch their own record, so a single view never shows
 * stale figures for longer than the next change.
 */

export interface ConsoleData {
  organizations: Organization[];
  kiosks: Kiosk[];
  printers: Printer[];
  users: StaffUser[];
  /** Every rate published, newest first: each partner's own and the MPRNT default. */
  priceLists: PriceList[];
  ready: boolean;
  /** True once the first load has succeeded. Before it, an empty list means "not loaded", not "none". */
  loaded: boolean;
  /** When the data was last read, as a time in milliseconds, or null before the first load. */
  updatedAt: number | null;
  /** True while a reload is in flight. */
  refreshing: boolean;
  error: string | null;
  reload: () => void;
}

const Ctx = createContext<ConsoleData | null>(null);

export function ConsoleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    organizations: Organization[];
    kiosks: Kiosk[];
    printers: Printer[];
    users: StaffUser[];
    priceLists: PriceList[];
    ready: boolean;
    loaded: boolean;
    updatedAt: number | null;
    refreshing: boolean;
    error: string | null;
  }>({ organizations: [], kiosks: [], printers: [], users: [], priceLists: [], ready: false, loaded: false, updatedAt: null, refreshing: true, error: null });
  const [tick, setTick] = useState(0);
  const failures = useRef(0);

  useEffect(() => {
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    setState((s) => ({ ...s, refreshing: true }));

    Promise.all([
      call<{ organizations: Organization[] }>('GET', 'organizations'),
      call<{ kiosks: Kiosk[] }>('GET', 'kiosks'),
      call<{ printers: Printer[] }>('GET', 'printers'),
      call<{ users: StaffUser[] }>('GET', 'users'),
      call<{ priceLists: PriceList[] }>('GET', 'pricing/lists'),
    ])
      .then(([orgs, kiosks, printers, users, prices]) => {
        if (!live) return;
        // This console runs Model 1 only. Partners on another model, and everything that
        // belongs to them, are left out here: they are managed from their own dashboard.
        const partners = orgs.organizations.filter(isModelOne);
        const partnerIds = new Set(partners.map((o) => o.id));
        setState({
          organizations: partners,
          kiosks: kiosks.kiosks.filter((k) => k.organizationId !== null && partnerIds.has(k.organizationId)),
          printers: printers.printers.filter((p) => p.organization !== null && partnerIds.has(p.organization.id)),
          users: users.users.filter((u) => u.organizationId === null || partnerIds.has(u.organizationId)),
          priceLists: prices.priceLists.filter((p) => p.organizationId === null || partnerIds.has(p.organizationId)),
          ready: true,
          loaded: true,
          updatedAt: Date.now(),
          refreshing: false,
          error: null,
        });
        failures.current = 0;
      })
      .catch((e: unknown) => {
        if (!live) return;
        // Keep what is already on screen. Only the first load has nothing to keep, and it
        // tries again by itself, a little later each time, rather than leaving the operator
        // looking at a console that seems empty.
        failures.current += 1;
        setState((s) => ({ ...s, ready: true, refreshing: false, error: messageOf(e) }));
        if (failures.current <= 6) {
          retry = setTimeout(() => setTick((t) => t + 1), Math.min(4000 * failures.current, 20000));
        }
      });

    return () => {
      live = false;
      if (retry) clearTimeout(retry);
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  const value = useMemo<ConsoleData>(() => ({ ...state, reload }), [state, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConsole(): ConsoleData {
  const value = useContext(Ctx);
  if (!value) throw new Error('useConsole must be used inside ConsoleProvider');
  return value;
}

/**
 * Fetches one resource, and refetches on demand. Keeps the previous data while
 * reloading, so a refresh does not blank the page.
 */
export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: path !== null,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (path === null) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    call<T>('GET', path)
      .then((data) => {
        if (live) setState({ data, error: null, loading: false });
      })
      .catch((e: unknown) => {
        if (live) setState((s) => ({ ...s, error: messageOf(e), loading: false }));
      });
    return () => {
      live = false;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
