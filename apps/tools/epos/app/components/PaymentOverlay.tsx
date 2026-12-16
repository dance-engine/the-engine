"use client";

import { useEffect, useRef, useState } from "react";
import { errorMessage, useEposApi } from "../lib/eposApi";
import { formatPounds } from "../lib/format";
import type { Sale } from "../types/epos";

type PaymentOverlayProps = {
  org: string;
  sale: Sale;
  tillName: string;
  /** The till is a Stripe simulated reader, so offer test card buttons. */
  simulated: boolean;
  onPaid: () => void;
  onClosed: () => void;
  onChange: (sale: Sale) => void;
};

const POLL_MS = 1500;

const buttonClass =
  "rounded-xl px-5 py-3 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Shown while the customer pays on the till. Polls the sale until it is paid, fails
 * (staff can send it to the till again) or is cancelled.
 */
export default function PaymentOverlay({ org, sale, tillName, simulated, onPaid, onClosed, onChange }: PaymentOverlayProps) {
  const api = useEposApi(org);
  const [actionError, setActionError] = useState("");
  const [working, setWorking] = useState(false);
  const saleRef = useRef(sale);
  saleRef.current = sale;

  const settled = sale.status === "succeeded" || sale.status === "canceled";

  useEffect(() => {
    if (settled) return;
    let stopped = false;
    const poll = async () => {
      try {
        const { sale: latest } = await api<{ sale: Sale }>(`/sales/${saleRef.current.payment_intent_id}`);
        if (!stopped) onChange({ ...saleRef.current, ...latest });
      } catch {
        // Keep polling: a blip in the venue wifi shouldn't lose a payment.
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [api, onChange, settled]);

  const act = async (path: string, body?: unknown) => {
    setWorking(true);
    setActionError("");
    try {
      const result = await api<{ sale?: Partial<Sale> }>(`/sales/${sale.payment_intent_id}/${path}`, { method: "POST", body: body ?? {} });
      if (result.sale) onChange({ ...sale, ...result.sale });
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  const amount = sale.total ?? sale.amount ?? 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-uberdark-background/95 p-6 text-center" role="dialog" aria-modal="true">
      <div className="w-full max-w-md">
        <p className="text-sm uppercase tracking-widest text-slate-400">{tillName}</p>
        <p className="mt-2 text-6xl font-bold text-primary-text-highlight">{formatPounds(amount)}</p>

        {sale.status === "waiting" ? (
          <div className="mt-8 flex flex-col items-center gap-4">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-cerise-logo border-t-transparent" aria-hidden="true" />
            <p className="text-xl text-primary-text">Tap, insert or swipe a card on the till</p>
          </div>
        ) : null}

        {sale.status === "processing" ? (
          <div className="mt-8 flex flex-col items-center gap-4">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-keppel-logo border-t-transparent" aria-hidden="true" />
            <p className="text-xl text-primary-text">Processing…</p>
          </div>
        ) : null}

        {sale.status === "succeeded" ? (
          <div className="mt-8">
            <p className="text-5xl" aria-hidden="true">✓</p>
            <p className="mt-2 text-2xl font-semibold text-keppel-logo">Paid</p>
            {sale.customer_email ? (
              <p className="mt-2 text-sm text-slate-300">
                {sale.has_ticket === false ? `Stripe will email a receipt to ${sale.customer_email}.` : `The ticket is on its way to ${sale.customer_email}.`}
              </p>
            ) : null}
            <button type="button" onClick={onPaid} className={`${buttonClass} mt-8 w-full bg-cerise-on-light text-white hover:bg-cerise-logo`}>
              Next customer
            </button>
          </div>
        ) : null}

        {sale.status === "failed" ? (
          <div className="mt-8">
            <p className="text-2xl font-semibold text-red-300">Payment didn&apos;t go through</p>
            {sale.failure_message ? <p className="mt-2 text-sm text-slate-300">{sale.failure_message}</p> : null}
            <button type="button" disabled={working} onClick={() => void act("retry")} className={`${buttonClass} mt-6 w-full bg-cerise-on-light text-white hover:bg-cerise-logo`}>
              Try again on the till
            </button>
          </div>
        ) : null}

        {sale.status === "canceled" ? (
          <div className="mt-8">
            <p className="text-2xl font-semibold text-primary-text">Payment cancelled</p>
            <p className="mt-2 text-sm text-slate-300">Nothing was charged. The basket is still there.</p>
            <button type="button" onClick={onClosed} className={`${buttonClass} mt-6 w-full bg-white/10 text-white hover:bg-white/20`}>
              Back to the basket
            </button>
          </div>
        ) : null}

        {actionError ? <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{actionError}</p> : null}

        {!settled ? (
          <button type="button" disabled={working} onClick={() => void act("cancel")} className={`${buttonClass} mt-4 w-full border border-dark-outline text-slate-300 hover:bg-white/10`}>
            Cancel payment
          </button>
        ) : null}

        {simulated && sale.status === "waiting" ? (
          <div className="mt-8 rounded-xl border border-amber-300/40 p-3">
            <p className="text-xs uppercase tracking-wider text-amber-300">Test till</p>
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={working} onClick={() => void act("simulate", { outcome: "approve" })} className={`${buttonClass} flex-1 bg-white/10 text-sm text-white`}>
                Tap test card
              </button>
              <button type="button" disabled={working} onClick={() => void act("simulate", { outcome: "decline" })} className={`${buttonClass} flex-1 bg-white/10 text-sm text-white`}>
                Tap declined card
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
