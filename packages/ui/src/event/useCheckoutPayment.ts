import { useState } from "react";
import { useRouter } from "next/navigation";

type CheckoutSession = { sessionId: string; clientSecret: string };

export function useCheckoutPayment() {
  const router = useRouter();
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function backToDetails(destination?: string) {
    if (loading) return;
    setError(null);
    if (session) {
      setLoading(true);
      try {
        const response = await fetch("/api/stripe/checkout_session/expire", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(session),
          signal: AbortSignal.timeout(15000),
        });
        if (response.status === 409) {
          setError("This checkout has already completed. Please check your email.");
          return;
        }
        if (!response.ok) throw new Error();
      } catch {
        setError("Unable to close checkout. Please try again.");
        return;
      } finally {
        setLoading(false);
      }
    }
    setSession(null);
    setPaymentStarted(false);
    if (destination) router.push(destination);
  }

  return { paymentStarted, setPaymentStarted, session, setSession, loading, setLoading, error, setError, backToDetails };
}
