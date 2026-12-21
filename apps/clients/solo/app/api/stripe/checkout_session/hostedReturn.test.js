import { expect, it, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as start } from "./route";
import { POST as expire } from "./expire/route";

vi.mock("stripe", () => ({ default: class Stripe {} }));
vi.mock("@dance-engine/utils/solo-edge-config", () => ({
  getSoloEdgeConfig: async () => ({accountUrls: {}}), getUrlOfAccount: () => "https://canonical.example",
}));
vi.mock("@/lib/legacyCheckoutSession", () => ({ legacyCheckoutSession: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("returns to checkout on the original domain and only restores after authenticated expiry", async () => {
  vi.stubEnv("NEXT_PUBLIC_DANCE_ENGINE_API", "https://api.example");
  const api = vi.fn()
    .mockResolvedValueOnce(Response.json({ organisation: { account_id: "acct", checkout_ui_mode: "hosted" } }))
    .mockResolvedValueOnce(Response.json({ checkout: {
      stripe_checkout_url: "https://checkout.stripe.com/pay", stripe_session_id: "cs_test",
      hosted_cancel_secret: "cancel-secret", expires_at: Math.floor(Date.now() / 1000) + 2100,
    } }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", api);
  const origin = "https://alias.example";
  const headers = { origin, "x-site-domain": "alias.example", "x-site-org": "demo" };
  const cart = { buyer: { email: "buyer@example.com" } };
  const res = await start(new Request(origin, {
    method: "POST", headers, body: JSON.stringify({
      cart, buyer: cart.buyer, event_ksuid: "event", tickets: [{}], couponCode: "SALE", cartValue: 1000,
    }),
  }));
  expect(JSON.parse(api.mock.calls[1][1].body).cancel_url).toBe(origin + "/events/event/checkout?code=SALE");
  const { hosted } = await res.json();
  expect(hosted.payload).toBeTruthy();
  const cookie = res.headers.get("set-cookie").split(";")[0];
  const back = (value) => expire(new NextRequest(origin, {
    method: "POST", headers: { ...headers, cookie: value }, body: JSON.stringify({ hosted, eventId: "event" }),
  }));
  expect((await back("")).status).toBe(410);
  expect(await (await back(cookie)).json()).toEqual({ cart });
  expect(JSON.parse(api.mock.calls[2][1].body)).toEqual({ stripe_session_id: "cs_test", stripe_client_secret: "cancel-secret" });
});
