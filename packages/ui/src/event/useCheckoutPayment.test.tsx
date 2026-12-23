// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCheckoutPayment } from "./useCheckoutPayment";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let payment: ReturnType<typeof useCheckoutPayment>;
let root: ReturnType<typeof createRoot>;
const session = { sessionId: "cs_1", clientSecret: "secret" };
function Consumer() {
  payment = useCheckoutPayment();
  return null;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn());
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Consumer />));
  act(() => {
    payment.setPaymentStarted(true);
    payment.setSession(session);
  });
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("expires the session before returning to the cart", async () => {
  vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }));
  await act(() => payment.backToDetails("/events/example"));
  expect(fetch).toHaveBeenCalledWith("/api/stripe/checkout_session/expire",
    expect.objectContaining({ method: "POST", body: JSON.stringify(session) }));
  expect(payment.session).toBeNull();
  expect(payment.paymentStarted).toBe(false);
  expect(push).toHaveBeenCalledWith("/events/example");
});

it.each([409, 502])("keeps the payment step if expiry returns %i", async (status) => {
  vi.mocked(fetch).mockResolvedValue(new Response(null, { status }));
  await act(() => payment.backToDetails());
  expect(payment.session).toEqual(session);
  expect(payment.paymentStarted).toBe(true);
  expect(payment.error).toBeTruthy();
  expect(payment.loading).toBe(false);
  expect(push).not.toHaveBeenCalled();
});

it("can go back after a failed start without calling expiry", async () => {
  act(() => payment.setSession(null));
  await act(() => payment.backToDetails());
  expect(fetch).not.toHaveBeenCalled();
  expect(payment.paymentStarted).toBe(false);
});
