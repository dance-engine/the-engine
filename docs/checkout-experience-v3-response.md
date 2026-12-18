# Checkout experience v3 — response to Adam’s merge decisions

18 December 2026 · [Original notes](checkout-experience-v3-decisions.md)

**Still outstanding for release — verify the Solo Stripe key in Vercel.** The local test key is present. Preview needs the platform’s test key and production needs its live key in `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. If either value changes, Solo needs a fresh build. Both event and shop checkout depend on it.

## Changes since the merge review

**Was there a missing banner change?** No. `compact` was left on the checkout page even though `EventHeroBanner` didn’t support it. Removing the prop in `d39091f2` fixed the Solo type check.

**Was the validation endpoint still needed?** No. It let us validate multi-ticket orders while payment still supported only one ticket. Once the frontend could send the whole order to `/checkout/start`, that extra request became redundant. Commit `cd5ec211` removed the endpoint and request model. The order checks in `order.py` still run before payment.

**Clickable stages (§6) — agree with the links, with one change to going back.** Previously, going back cleared the payment form while the Stripe session still held the tickets. With `2f266d3b`, **Your details**, **Back to details** and the first stage link expire the active session before leaving payment. Returning to the form preserves the entered details. Proceeding to payment creates a fresh session, so a change to the ticket holder can’t leave the previous name or email attached to the payment.

The existing `checkout.session.expired` event still calls `unreserve()`. Capacity can take a moment to return. Leaving the release to EventBridge avoids a second capacity update from the expiry endpoint.

## Responses to the other decisions

**Merge fixes (§0) — retain both fixes.** Keeping bundle contents out of Stripe metadata avoids the size limit. Passing the API’s buyer-facing message through Solo on 5xx responses preserves the explanation and Stripe reference without exposing the technical error.

**Fulfilment (§1) — keep the per-ticket phone rule.** Reading the buyer once from the session and each holder from their ticket lines keeps the two roles separate. Matching email addresses is a sensible way to decide whose customer record gets the buyer’s phone number. The fixes for missing names and orders over ten lines are already in place.

**Sessions open during deployment (§1).** Sessions opened on the old checkout and paid after deployment lack the holder details expected by the new flow. The original plan allows for manual correction because the overlap is limited to roughly 30 minutes. No compatibility path has been added.

**Shop checkout and pass-only items (§§2–3) — keep the shared flow.** The shared buyer form captures the details organisers need for shop sales, which are still recorded only in Stripe. Routing both purchase types through `/checkout/start` keeps pricing and availability checks together. `order.py` covers the pass-only rule, so the old helper can stay deleted. The specific message for tickets sold elsewhere also makes sense.

**Receipts (§4) — keep the buyer receipt.** The earlier receipt code was added in `da10f8e9` and removed in `dbc50447`. Commit `2206fabb` restores it using the buyer’s email. That gives someone buying only for friends a payment confirmation while the tickets go to their holders.

**Payment layout (§5) — keep the responsive summary.** The card colour keeps Stripe consistent with the event theme without a second wrapper. Showing Solo’s summary on smaller screens and hiding it when Stripe displays its own avoids repeating the order on wide screens.

## Suggestions left out of this release

**Platform fee — agree with the concern, defer the change.** The Lambda already knows the subtotal from stored prices, while Solo relies on the browser’s `cartValue`. Moving the existing formula into the Lambda now would mean revisiting it when the fee rules move into DynamoDB. That’s the point to improve the calculation, potentially alongside the coupon manager. Solo still calculates the fee for both event and shop orders in this release.

**Hosted checkout — agree with leaving automatic fallback out for now, for a different reason.** Solo can already request a hosted URL by setting `embedded: false`. The unresolved question is when to switch. Once an embedded session holds tickets, starting a hosted session could reserve the same places twice. Even after expiry, the first reservation may still be waiting for EventBridge to release it. The fallback can wait until there’s a clear rule for when to switch safely.

**Old cart and ESLint — separate cleanup.** Yes, the unused `CartContext.tsx` and `StripeMultiPurchaseButton` can go. The current checkout uses `TicketCartProvider`, and the Rebel and POW buttons use the separate single-purchase path. The AJV conflict also affects main. Neither cleanup changes the active checkout flow, so both have been left out of this feature.
