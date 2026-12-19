// The checkout request format the sites send, by the date it was fixed. Must match CHECKOUT_VERSION in
// functions/functions/checkout/lambda_checkout.py. An organisation whose checkout_version is this value
// gets this checkout; one without it gets the checkout from before it (the API's legacy_checkout.py).
export const CHECKOUT_VERSION = "2026-12-18";

/** Whether the organisation's sites show this checkout (true) or the one from before it (false). */
export const usesCurrentCheckout = (org: { checkout_version?: string | null } | null | undefined) =>
  org?.checkout_version === CHECKOUT_VERSION;
