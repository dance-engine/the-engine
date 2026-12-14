"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, useEposApi } from "../lib/eposApi";
import type { CustomerDetails, Reader } from "../types/epos";

type CustomerDetailsPromptProps = {
  org: string;
  reader: Reader;
  /** The basket makes a ticket, so the till insists on a name and email. */
  ticket: boolean;
  onFilled: (details: CustomerDetails) => void;
  onClose: () => void;
};

const POLL_MS = 1500;

const buttonClass =
  "rounded-xl px-5 py-3 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Asks the customer to type their own name, email and phone on the till, before payment.
 * Polls until they finish, then hands the answers back to fill the EPOS's customer fields.
 */
export default function CustomerDetailsPrompt({ org, reader, ticket, onFilled, onClose }: CustomerDetailsPromptProps) {
  const api = useEposApi(org);
  const [status, setStatus] = useState<CustomerDetails["status"] | "starting">("starting");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const finished = useRef(false);
  const tillName = reader.label || reader.serial_number || "the till";

  const ask = useCallback(async () => {
    setStatus("starting");
    setMessage("");
    try {
      await api(`/readers/${reader.id}/details`, { method: "POST", body: { ticket } });
      setStatus("waiting");
    } catch (e) {
      setStatus("failed");
      setMessage(errorMessage(e, "The till couldn't show the form."));
    }
  }, [api, reader.id, ticket]);

  useEffect(() => {
    void ask();
  }, [ask]);

  useEffect(() => {
    if (status !== "waiting") return;
    let stopped = false;
    const poll = async () => {
      try {
        const { details } = await api<{ details: CustomerDetails }>(`/readers/${reader.id}/details`);
        if (stopped || finished.current) return;
        if (details.status === "succeeded") {
          finished.current = true;
          onFilled(details);
        } else if (details.status === "failed" || details.status === "gone") {
          setStatus(details.status);
          setMessage(
            details.status === "gone"
              ? "The till stopped showing the form. Ask again, or type the details here."
              : details.failure_message || "The customer didn't finish the form.",
          );
        }
      } catch {
        // Keep polling through a wifi blip.
      }
    };
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [api, onFilled, reader.id, status]);

  const cancel = async () => {
    finished.current = true;
    setWorking(true);
    try {
      await api(`/readers/${reader.id}/details`, { method: "DELETE" });
    } catch {
      // The form times out on the till anyway.
    } finally {
      setWorking(false);
      onClose();
    }
  };

  const fillTestAnswers = async () => {
    setWorking(true);
    try {
      await api(`/readers/${reader.id}/details/simulate`, { method: "POST", body: {} });
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  const waiting = status === "starting" || status === "waiting";

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-uberdark-background/95 p-6 text-center" role="dialog" aria-modal="true">
      <div className="w-full max-w-md">
        <p className="text-sm uppercase tracking-widest text-slate-400">{tillName}</p>

        {waiting ? (
          <div className="mt-8 flex flex-col items-center gap-4">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-keppel-logo border-t-transparent" aria-hidden="true" />
            <p className="text-xl text-primary-text">
              {status === "starting" ? "Sending the form to the till…" : "Waiting for the customer to type their details on the till"}
            </p>
            <p className="text-sm text-slate-400">
              {ticket ? "Name and email for the ticket, and an optional phone number." : "All optional: they can skip each one."}
            </p>
          </div>
        ) : (
          <div className="mt-8">
            <p className="text-xl font-semibold text-primary-text-highlight">Details not collected</p>
            <p className="mt-2 text-sm text-slate-300">{message}</p>
          </div>
        )}

        {message && waiting ? <p className="mt-4 text-sm text-red-300">{message}</p> : null}

        <div className="mt-8 grid gap-3">
          {!waiting ? (
            <button type="button" onClick={() => void ask()} className={`${buttonClass} bg-cerise-on-light text-white hover:bg-cerise-logo`}>
              Ask again
            </button>
          ) : null}
          {reader.simulated && status === "waiting" ? (
            <button
              type="button"
              onClick={() => void fillTestAnswers()}
              disabled={working}
              className={`${buttonClass} border border-amber-300/60 text-amber-200 hover:bg-amber-300/10`}
            >
              Fill test answers
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void (waiting ? cancel() : onClose())}
            disabled={working}
            className={`${buttonClass} bg-white/10 text-primary-text hover:bg-white/20`}
          >
            {waiting ? "Cancel, I'll type them" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
