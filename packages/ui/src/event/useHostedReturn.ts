import { useEffect, useState } from "react";
import type { useTicketCart } from "./contexts/TicketCartContext";

export const hostedKey = (eventId: string) => `checkout-return:${eventId}`;

export function useHostedReturn(eventId: string, restore: ReturnType<typeof useTicketCart>["restoreCheckout"]) {
  const [status, setStatus] = useState<"checking" | "ready" | "failed" | "complete" | "expired">("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const key = hostedKey(eventId);
    let active = true;
    async function resume() {
      let stored;
      try {
        stored = sessionStorage.getItem(key);
      } catch {
        // Storage may be disabled, including on a first visit to embedded checkout.
      }
      if (!stored) {
        setStatus("ready");
        return;
      }
      try {
        const response = await fetch("/api/stripe/checkout_session/expire", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, hosted: JSON.parse(stored) }),
          signal: AbortSignal.timeout(15000),
        });
        if (!active) return;
        if (response.status === 409 || response.status === 410) {
          sessionStorage.removeItem(key);
          setStatus(response.status === 409 ? "complete" : "expired");
          return;
        }
        if (!response.ok) throw new Error();
        const { cart } = await response.json();
        if (!active) return;
        restore(cart);
        sessionStorage.removeItem(key);
        setStatus("ready");
      } catch {
        if (active) setStatus("failed");
      }
    }
    // Defer until after React's development-only mount/cleanup pass.
    queueMicrotask(() => { if (active) void resume(); });
    // A history restore can bring back the old payment spinner without mounting React again.
    let leftForStripe = false;
    const onHide = () => {
      try {
        leftForStripe = Boolean(sessionStorage.getItem(key));
      } catch {
        leftForStripe = false;
      }
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted && leftForStripe) window.location.reload();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      active = false;
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, [eventId, attempt, restore]);

  return { status, retry: () => { setStatus("checking"); setAttempt((n) => n + 1); } };
}
