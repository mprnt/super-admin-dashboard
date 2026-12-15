"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { call, messageOf, seg } from "../../lib/client/api";
import { count } from "../../lib/format";
import { eraseReady, eraseRowLines } from "../../lib/shops.ts";
import type { ShopErasePreview, ShopEraseResult } from "../../lib/types";
import { useToast } from "../ui/data";
import { Modal } from "../ui/dialogs";
import { Button, Field, Input, Loading, Notice, Panel } from "../ui/primitives";

/**
 * Removing a shop for good. Everything attached to it goes: QR points, printers,
 * sessions and files, payments, price and billing history, audit history and its
 * admin accounts. Nothing here can be undone, so the dialog shows what will go,
 * and the operator types the shop's slug and enters a current authenticator code.
 * The backend checks both again and refuses a code it has already seen.
 */
/**
 * The one way to delete a partner or shop. Removes everything attached to it in
 * one step: QR points, printers, sessions, files, payments, prices, billing,
 * audit history and admin accounts. Nothing has to be moved or removed first.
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
          This deletes the {noun} with everything attached to it: its QR points,
          printers, print sessions, uploaded files, payments, price and billing
          history, its audit history and its admin accounts. Nothing has to be
          moved or removed first.
        </p>
        <div>
          <Button variant="danger" onClick={() => setOpen(true)}>
            Delete {noun}…
          </Button>
        </div>
      </div>

      <EraseShopDialog
        open={open}
        onClose={() => setOpen(false)}
        shopId={shopId}
        shopName={shopName}
        slug={slug}
        noun={noun}
        afterErase={afterErase}
      />
    </Panel>
  );
}

function EraseShopDialog({
  open,
  onClose,
  shopId,
  shopName,
  slug,
  noun,
  afterErase,
}: {
  open: boolean;
  onClose: () => void;
  shopId: string;
  shopName: string;
  slug: string;
  noun: "partner" | "shop";
  afterErase: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<ShopErasePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Counts what would go, each time the dialog opens. Nothing is removed by this.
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
    call<ShopErasePreview>("GET", `platform/shops/${seg(shopId)}/erase-preview`)
      .then((p) => {
        if (live) setPreview(p);
      })
      .catch((e: unknown) => {
        if (live) setPreviewError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [open, shopId]);

  const ready = Boolean(preview) && eraseReady({ slug, typed, code });
  const lines = preview ? eraseRowLines(preview.rows) : [];

  async function erase() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await call<ShopEraseResult>(
        "POST",
        `platform/shops/${seg(shopId)}/erase`,
        {
          code: code.trim(),
          confirmSlug: typed.trim(),
        },
      );
      toast(`${shopName} has been deleted.`, "ok");
      router.push(afterErase);
    } catch (e) {
      setError(messageOf(e));
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={`Delete ${shopName}?`}
    >
      <div className="space-y-5">
        <Notice tone="bad">
          This cannot be undone. Once deleted, {shopName} disappears from every
          screen, along with its history. Suspend the {noun} instead if you may
          need it again.
        </Notice>

        <div className="space-y-2 text-[14px] leading-relaxed text-mute">
          <p>What will be deleted:</p>
          {previewError && <Notice tone="bad">{previewError}</Notice>}
          {!preview && !previewError && (
            <Loading label="Counting what will be removed" />
          )}
          {preview && (
            <ul className="grid grid-cols-1 gap-x-6 gap-y-1 text-ink sm:grid-cols-2">
              {lines.map((l) => (
                <li
                  key={l.key}
                  className="flex justify-between gap-3 border-b border-line py-1 text-[13.5px]"
                >
                  <span>{l.label}</span>
                  <span className="tnum text-mute">{count(l.count)}</span>
                </li>
              ))}
              {preview.storageObjects > 0 && (
                <li className="flex justify-between gap-3 border-b border-line py-1 text-[13.5px] sm:col-span-2">
                  <span>Stored files</span>
                  <span className="tnum text-mute">
                    {count(preview.storageObjects)}
                  </span>
                </li>
              )}
            </ul>
          )}
        </div>

        <Notice tone="warn">
          Payments already taken are not refunded or cancelled by this. Settle
          any refunds at the payment gateway before removing the shop.
        </Notice>

        <Field label={`Type ${slug} to confirm`}>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={typed.length > 0 && typed.trim() !== slug}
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
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void erase()}
            disabled={!ready || busy}
          >
            {busy ? "Deleting…" : `Delete ${noun} permanently`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
