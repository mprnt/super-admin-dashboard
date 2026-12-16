"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { call, messageOf, seg } from "../../lib/client/api";
import { count } from "../../lib/format";
import { eraseReady, eraseRowLines } from "../../lib/shops.ts";
import type {
  PendingItem,
  PrinterErasePreview,
  PrinterEraseResult,
  ShopErasePreview,
  ShopEraseResult,
} from "../../lib/types";
import { useToast } from "../ui/data";
import { Modal } from "../ui/dialogs";
import { Button, Field, Input, Loading, Notice, Panel } from "../ui/primitives";

/**
 * Removing a shop, a partner or a printer for good. Everything attached to it goes.
 * Anything still open (refunds not settled, payments not completed, prints in the
 * queue, charges due) is listed in one short prompt. It does not stop the delete:
 * the operator can resolve those first, or delete anyway and they go too.
 */

/** One shared dialog for every kind of erase. The operator types the name and enters a code. */
function EraseDialog({
  open,
  onClose,
  title,
  typeTo,
  noun,
  previewPath,
  erasePath,
  body,
  successMessage,
  afterErase,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** The exact text to type back: a shop's slug, or a printer's ID. */
  typeTo: string;
  noun: "partner" | "shop" | "printer";
  previewPath: string;
  erasePath: string;
  /** Sent with the code and the typed text. */
  body: (typed: string, code: string) => Record<string, string>;
  successMessage: string;
  afterErase: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<ShopErasePreview | PrinterErasePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Counts what would go, and what is still open, each time the dialog opens. Nothing is removed by this.
  useEffect(() => {
    if (!open) {
      setPreview(null);
      setPreviewError(null);
      setTyped("");
      setCode("");
      setError(null);
      setBusy(false);
      return;
    }
    let live = true;
    call<ShopErasePreview | PrinterErasePreview>("GET", previewPath)
      .then((p) => {
        if (live) setPreview(p);
      })
      .catch((e: unknown) => {
        if (live) setPreviewError(messageOf(e));
      });
    return () => {
      live = false;
    };
    // previewPath is stable for one open dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const ready = Boolean(preview) && eraseReady({ slug: typeTo, typed, code });
  const lines = preview ? eraseRowLines(preview.rows) : [];
  const pending: PendingItem[] = preview?.pending ?? [];
  const hasPending = pending.length > 0;

  async function erase() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await call<ShopEraseResult | PrinterEraseResult>("POST", erasePath, body(typed.trim(), code.trim()));
      toast(successMessage, "ok");
      router.push(afterErase);
    } catch (e) {
      setError(messageOf(e));
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={busy ? () => undefined : onClose} title={title}>
      <div className="space-y-5">
        <p className="text-[14px] leading-relaxed text-ink">
          This cannot be undone. The {noun} disappears from every screen, along with its history.
        </p>

        {previewError && <Notice tone="bad">{previewError}</Notice>}
        {!preview && !previewError && <Loading label="Checking what is still open" />}

        {preview && hasPending && (
          <Notice tone="warn">
            <p className="font-semibold">Still open:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {pending.map((p) => (
                <li key={p.key}>
                  {p.label}: <span className="tnum">{count(p.count)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2">
              Delete now and these go too. To settle them first, cancel and resolve them, then come back.
            </p>
          </Notice>
        )}

        {preview && (
          <details className="text-[13.5px] text-mute">
            <summary className="cursor-pointer select-none text-ink">
              Everything else that goes
            </summary>
            <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-ink sm:grid-cols-2">
              {lines.map((l) => (
                <li key={l.key} className="flex justify-between gap-3 border-b border-line py-1">
                  <span>{l.label}</span>
                  <span className="tnum text-mute">{count(l.count)}</span>
                </li>
              ))}
              {preview.storageObjects > 0 && (
                <li className="flex justify-between gap-3 border-b border-line py-1 sm:col-span-2">
                  <span>Stored files</span>
                  <span className="tnum text-mute">{count(preview.storageObjects)}</span>
                </li>
              )}
            </ul>
            <p className="mt-2">Payments already taken are not refunded or cancelled by this.</p>
          </details>
        )}

        <Field label={`Type ${typeTo} to confirm`}>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={typed.length > 0 && typed.trim() !== typeTo}
            disabled={busy}
          />
        </Field>

        <Field
          label="Authenticator code"
          hint="The six-digit code from your authenticator app, or one of your recovery codes. Each code works once."
        >
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.slice(0, 24))}
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={24}
            disabled={busy}
          />
        </Field>

        {error && <Notice tone="bad">{error}</Notice>}

        <div className="dialog-actions">
          <Button onClick={onClose} disabled={busy} data-close>
            {hasPending ? "Cancel, resolve first" : "Cancel"}
          </Button>
          <Button variant="danger" onClick={() => void erase()} disabled={!ready || busy}>
            {busy ? "Deleting…" : hasPending ? `Delete ${noun} anyway` : `Delete ${noun} permanently`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * The one way to delete a partner or shop. Removes everything attached to it in one
 * step: QR points, printers, sessions, files, payments, refunds, prices, billing,
 * audit history and admin accounts.
 */
export function ErasePanel({
  shopId,
  shopName,
  slug,
  noun = "shop",
  afterErase = "/shops",
}: {
  shopId: string;
  shopName: string;
  slug: string;
  /** What the record is called on screen: "partner" on a partner page, "shop" elsewhere. */
  noun?: "partner" | "shop";
  /** Where to go once it is removed. */
  afterErase?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Panel
      title={`Delete this ${noun}`}
      hint="Permanent. Everything attached to it is deleted in one step. It cannot be undone."
    >
      <div className="space-y-4">
        <p className="text-[13.5px] leading-relaxed text-ink/85">
          This deletes the {noun} with everything attached to it: its QR points, printers, print
          sessions, uploaded files, payments, refunds, price and billing history, its audit history
          and its admin accounts. Nothing has to be moved or removed first. If money is still open,
          you are asked before anything is deleted.
        </p>
        <div>
          <Button variant="danger" onClick={() => setOpen(true)}>
            Delete {noun}…
          </Button>
        </div>
      </div>

      <EraseDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${shopName}?`}
        typeTo={slug}
        noun={noun}
        previewPath={`platform/shops/${seg(shopId)}/erase-preview`}
        erasePath={`platform/shops/${seg(shopId)}/erase`}
        body={(typed, code) => ({ code, confirmSlug: typed })}
        successMessage={`${shopName} has been deleted.`}
        afterErase={afterErase}
      />
    </Panel>
  );
}

/**
 * Deletes one printer with what was printed on it: its jobs, the sessions those jobs
 * belong to, their payments and refunds, files, attempts, heartbeats and paper settings.
 * The shop and its other printers stay.
 */
export function ErasePrinterPanel({
  printerId,
  printerName,
  afterErase,
}: {
  printerId: string;
  printerName: string;
  afterErase: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Panel
      title="Delete this printer"
      hint="Permanent. Its prints, payments and refunds go with it. It cannot be undone."
    >
      <div className="space-y-4">
        <p className="text-[13.5px] leading-relaxed text-ink/85">
          This deletes the printer, the print jobs it took, the sessions those jobs belong to, and
          their payments, refunds, files and records. Revoking only cuts the printer off. Deleting
          removes it entirely. Nothing has to be settled first.
        </p>
        <div>
          <Button variant="danger" onClick={() => setOpen(true)}>
            Delete printer…
          </Button>
        </div>
      </div>

      <EraseDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${printerName}?`}
        typeTo={printerId}
        noun="printer"
        previewPath={`platform/printers/${seg(printerId)}/erase-preview`}
        erasePath={`platform/printers/${seg(printerId)}/erase`}
        body={(typed, code) => ({ code, confirmPrinterId: typed })}
        successMessage={`${printerName} has been deleted.`}
        afterErase={afterErase}
      />
    </Panel>
  );
}
