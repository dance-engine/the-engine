# Checkout experience v3: merge decisions

Branch `feature/checkout-experience-v3`, cut from `main` at `19c15736`, with
`origin/feature/multi-ticket-cart-merge-main` (tip `8ea85828`) merged in.
This log records each change made where the two sides behaved differently, what was decided and why,
so it can be summarised back to Connor.

Connor's replies (18 Dec, his commit `b3372202`) sit under the point they answer, marked **Connor:**.

## 0. The merge itself (`c1579143`)

- **`_bundle_includes`**: both sides wrote the same fix (pass `includes` no longer go in Stripe metadata,
  because big passes went over the 500-character limit). Kept main's copy, which is documented; behaviour is identical.
- **`_checkout_failure`** (main): kept. When Stripe won't create a session, the buyer is told why in plain
  words, that they weren't charged, and gets Stripe's request id as a reference. It is now wired into the
  new `start()`.
- **Solo checkout route** (`apps/clients/solo/app/api/stripe/checkout_session/route.ts`): the branch only
  passed the API's `message` through for statuses below 500, which hid the message above. Restored main's
  behaviour: the `message` is passed through on any status (the technical `error` field still isn't).
- **`pnpm-lock.yaml`**: regenerated with `pnpm install --lockfile-only` rather than merged by hand.
- **Found, not caused by the merge**: `EventCheckout.tsx` passes `compact` to `EventHeroBanner`, which has no
  such prop on either branch, so the solo app fails type-checking. Connor: is there an uncommitted
  `EventHeroBanner` change?

> **Connor:** Retain both fixes. Keeping bundle contents out of Stripe metadata avoids the size limit.
> Passing the API's buyer-facing message through Solo on 5xx responses preserves the explanation and Stripe
> reference without exposing the technical error.
>
> No missing banner change: `compact` was left on the checkout page even though `EventHeroBanner` didn't
> support it. Removing the prop in `d39091f2` fixed the Solo type check.

## 1. Ticket creation after payment (`completed()`)

Bugs fixed (no decision needed):
- **Buyer details were read from the wrong place.** The per-item loop reused the name `metadata`, so the
  buyer's name, email and phone were looked up on the line item, where they never are. The phone from the
  new checkout form never reached the ticket. The buyer is now read once from the session metadata.
- **`stripe_entered_name` was never defined.** It's left over from collecting the name on Stripe (a custom
  field the new checkout no longer adds). If Stripe returned no customer name, the handler crashed and no
  tickets were created. Removed.
- **`stripe.checkout.Session.stripe_line_items` doesn't exist.** An order with more than 10 Stripe lines
  would have crashed. Now `list_line_items`.

Decisions:
- **Customer phone: main's rule, per ticket.** On main the buyer's phone went on the ticket holder's
  customer record only when the holder was the buyer (same email). The branch never set it. Now each
  ticket whose holder email matches the buyer's (case-insensitive) carries `customer_phone`; other holders get none.
  *Why:* keeps the ePOS / customer record behaviour main had, without putting the buyer's phone on
  friends' records.
- **Checkouts that span the deploy: not handled.** A session started on the old code and paid after the deploy
  has no `ticket_id` or holder on its lines, so its ticket would get no name or email.
  *Why:* only sessions open during the ~30 minute deploy window are affected; any can be fixed by hand.

Tests: `functions/tests/checkout/test_checkout_completed.py` (4 tests: tickets get their holder and the
session's buyer, the phone rule, no crash without a Stripe name, paging past 10 lines). All 4 fail on the
merged code and pass after the fix.

> **Connor:** Keep the per-ticket phone rule. Reading the buyer once from the session and each holder from
> their ticket lines keeps the two roles separate. Matching email addresses is a sensible way to decide whose
> customer record gets the buyer's phone number. The fixes for missing names and orders over ten lines are
> already in place.
>
> Sessions opened on the old checkout and paid after deployment lack the holder details expected by the new
> flow. The plan allows for manual correction because the overlap is limited to roughly 30 minutes. No
> compatibility path has been added.

## 2. Shop items (organisation items, no event)

**What we found.** On main, a shop basket went through the backend's `checkout/start` like tickets did: it
checked the items (still exist, not pass-only), reserved nothing, and asked Stripe to collect the buyer's
name and phone. On the branch, `start()` only accepts an event order (`# TODO: fix organisatinal items
purchases`), and shop baskets were created directly in Stripe by the solo Next.js route, with Stripe
collecting only the email.

**Why Connor did it (our reading, no notes on PR #183 or in the commits).** It looks like a stop-gap, not a
design decision. Shop checkout arrived on main on 10 Dec, after his branch started. When he rebuilt `start()`
around a validated multi-ticket order on 17 Dec, the no-event path had nowhere to go, so he left the TODO and
moved shop baskets into the route, reusing the route's existing direct-to-Stripe pattern for the legacy
Rebel/POW buttons. One thing he did on purpose that we kept: **prices are resolved on the server**, never
taken from the browser (main trusted the `price_id` the browser sent).

Decisions:
- **Shop orders go back through the backend, via `order.py`.** `CreateCheckoutRequest` has a new `items`
  list (`CheckoutShopItemPublic`: `ksuid` and `price_tier`, `primary` / `secondary` / `tertiary`, because shop
  items name their own prices). `build_order()` sends a request with `items` to the new `build_shop_order()`,
  which reads the `ORG#` item and refuses it if it isn't live, is only sold in a pass (`not_purchaseable` or
  no primary price, as `isSoldOnItsOwn` in the frontend), the chosen price isn't named (only `primary` may be
  unnamed, as on the purchase card) or isn't published to Stripe. Price and Stripe price id come from the
  stored item. Shop items and event tickets in one request are refused, as on main. `start()` reserves
  nothing for a shop order, and its session metadata has no `event_ksuid`, so `unreserve()` and `completed()`
  still know there's nothing to release or count. Stripe branding uses the org's theme.
  *Why:* one place checks and prices every order, Stripe failures get main's plain-language message, and a
  future purchase record or receipt for shop items has one place to live. It closes Connor's TODO rather than
  undoing his work.
- **Shop buyers use our checkout form, not Stripe's.** The item purchase card's button now goes to a new page,
  `/checkout?item={ksuid}&price={tier}`: the item, the same buyer form as the event checkout (name, email,
  phone), then Stripe's embedded payment form (`packages/ui/src/ShopCheckout.tsx`). The buyer form was moved
  out of `EventCheckoutSection` into `BuyerDetailsFields` so both checkouts share it.
  *Why:* shop items are recorded only in Stripe, so the buyer's details are the organiser's only record of who
  bought; this collects the same details as an event order, consistently.
- The solo route's direct-to-Stripe shop code is gone: event and shop orders share one pass-through to
  `checkout/start`. The legacy `priceId` buttons (Rebel/POW) are unchanged.
- **Events sold elsewhere: main's message restored.** `order.py` refused external/listing events with
  400 "This event is not available for checkout." (the same as a draft event). It now gives main's 409 "Tickets
  for this event are not sold here." (`OrderNotSoldHereError`). The reservation still requires a hosted
  event, in case it changes after the check.

Spec and models: `sls.checkout.models.yml` (also fixed `CreateCheckoutRequest`'s `required: ["checkout"]`,
a field that no longer exists), `serverless.models.yml`, then `openapi.json` and `_pydantic` regenerated with
the team's codegen. `openapi.json` also picks up main's sales endpoint, and new random operation ids.

Tests: `tests/checkout/test_checkout_without_event.py` rewritten for the new request shape, keeping all of
main's cases (no reservation without an event, mixing refused, pass-only and missing items refused, big pass
includes kept out of Stripe metadata, Stripe failure messages) and adding shop orders (stored price for the
chosen tier, unnamed/unpublished/draft/pass-only refused, buyer required, failed shop session releases
nothing). `tests/events/test_external_events.py` updated the same way. Whole backend suite (bar the
`tests/pydantic` failures that are on main too): 280 passed.

> **Connor:** Keep the shared flow. The shared buyer form captures the details organisers need for shop sales,
> which are still recorded only in Stripe. Routing both purchase types through `/checkout/start` keeps pricing
> and availability checks together. The specific message for tickets sold elsewhere also makes sense.

For Connor:
- `validate_order()` returns `order.platform_fee`, which `CheckoutOrder` doesn't have, so `/checkout/validate`
  always answers "Unable to validate checkout." Nothing in the frontend calls it yet. Intended to be used?

  > **Connor:** No longer needed. It let us validate multi-ticket orders while payment still supported only
  > one ticket. Once the frontend could send the whole order to `/checkout/start`, that extra request became
  > redundant. Commit `cd5ec211` removed the endpoint and request model. The order checks in `order.py` still
  > run before payment.
- `apps/clients/solo/contexts/CartContext.tsx` (the old event `CartProvider` with `StripeMultiPurchaseButton`)
  isn't rendered anywhere, and its request is now refused by the route. Delete?

  > **Connor:** Yes, `CartContext.tsx` and `StripeMultiPurchaseButton` can go. The current checkout uses
  > `TicketCartProvider`, and the Rebel and POW buttons use the separate single-purchase path. Left out of
  > this feature as a separate cleanup, since it doesn't change the active checkout flow.
- The platform fee is worked out in the solo route from the browser's `cartValue`, for event orders (already
  on the branch) and now shop orders. The backend knows the real subtotal; worth moving the fee there.

  > **Connor:** Agree with the concern, defer the change. Moving the existing formula into the Lambda now
  > would mean revisiting it when the fee rules move into DynamoDB. That's the point to improve the
  > calculation, potentially alongside the coupon manager. Solo still calculates the fee for both event and
  > shop orders in this release.
- Not from this work: ESLint crashes on main too. The root `package.json` override `"ajv@<6.14.0": ">=6.14.0"`
  gives `@eslint/eslintrc` ajv 8, which it can't load.

  > **Connor:** The AJV conflict also affects main. Left out of this feature as a separate cleanup.

## 3. "Only sold in a pass" check

The branch removed main's `_items_not_sold_alone` (with `# TODO: Removed can be purchased alone, might need
to add back in.`). No decision needed: `order.py` already covers it, and more strictly. An item that no longer
exists or isn't live is refused, an item marked `not_purchaseable` is refused, and so is an item with no price
of its own (as `isSoldOnItsOwn` in the frontend; Stripe can't take a £0 card payment anyway). Shop items get
the same rules in `build_shop_order()`. Removed the unused function and the TODO.

> **Connor:** `order.py` covers the pass-only rule, so the old helper can stay deleted.

## 4. Stripe payment receipt

Connor added `receipt_email` in April, set only when our own form gave the buyer's email. On main the website
always had Stripe collect the details instead, so in practice it was never set for website checkouts. The
branch removed it.

Decision: **every order sets `receipt_email` to the buyer's email** (event and shop orders).
*Why:* shop buyers get no confirmation from us (no purchase record or receipt email yet), and with several
tickets per order a buyer who bought only for friends gets no ticket email either. Stripe then sends a receipt
whatever the organiser's own Stripe email settings are. A buyer who also holds a ticket gets both.

> **Connor:** Keep the buyer receipt. The earlier receipt code was added in `da10f8e9` and removed in
> `dbc50447`. Commit `2206fabb` restores it using the buyer's email. That gives someone buying only for friends
> a payment confirmation while the tickets go to their holders.

## Deploy step: Stripe publishable key for the solo app

The embedded checkout (Connor's event checkout, and the new shop checkout) needs the platform's Stripe
publishable key in the browser: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Main never used it (hosted checkout
redirected to Stripe), and it wasn't in any env file, so every order, even a single ticket, stopped with
"Checkout is temporarily unavailable." before reaching the server.
- Set it for the solo app: local `apps/clients/solo/.env` (done 18 Dec), and the solo project's Vercel
  environment variables for preview and production, then redeploy (it's baked in at build time).
- It must be the platform account's key in the same mode as the API's secret key (`pk_test_` on preview,
  `pk_live_` on prod). Not the Clerk key, which also starts `pk_test_`.
- Considered a fallback to Stripe's hosted page when the key is missing; decided against it, because it would
  hide a missing key and leave two payment paths to maintain.

> **Connor:** Still outstanding for release: verify the Solo Stripe key in Vercel. The local test key is
> present. Preview needs the platform's test key and production needs its live key in
> `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. If either value changes, Solo needs a fresh build. Both event and shop
> checkout depend on it.
>
> Agree with leaving automatic fallback out for now, for a different reason. Solo can already request a
> hosted URL by setting `embedded: false`. The unresolved question is when to switch. Once an embedded
> session holds tickets, starting a hosted session could reserve the same places twice. Even after expiry, the
> first reservation may still be waiting for EventBridge to release it. The fallback can wait until there's a
> clear rule for when to switch safely.

## 5. Payment step layout

Decision (18 Dec): **no wrapper around Stripe's form.** The checkout page heading is now "Secure checkout"
(event and shop checkouts). On the payment step, Stripe's embedded form sits directly in its column: no card
around it, no ticket icon, no second "Secure checkout" heading. Our order summary stays beside it, as on the
details step, and "Back to details" stays under the form.
*Why:* the card, icon and repeated heading were clutter. (Briefly tried hiding our order summary too, since
Stripe's form shows the order; kept it, so the buyer keeps the same summary from details to payment.)
- **Stripe's background is the card colour (Connor's branding), shown as a card.** The colour behind
  Stripe's form is set by us, not Stripe: `start()` sends `branding_settings` (theme `colour_card` as the
  background, `colour_primary` for the button; `colour_surface_light` for pre-palette-v2 themes). CSS can't
  change it (cross-origin iframe), and it only changes when the checkout function is deployed. The iframe is
  rounded like our cards, with its edges in line with the heading; Stripe centres its own form inside.
  (We tried the page colour, so Stripe's form could be pulled left to line up with the heading; went back to
  the card colour because a card matching the order summary looks better.)
- **Payment step layout by screen width** (event and shop checkouts). Stripe picks its own layout from the
  iframe's width (we can't see which from outside), so ours follows our breakpoints:
  - **xl and up:** Stripe's card alone, left-aligned, 992px wide: the narrowest at which Stripe keeps its
    two-column layout (found by trying), which shows the order, promotion code box and total itself, so our
    order summary is hidden.
  - **lg to xl:** Stripe is single-column, so the card is 30rem with our order summary beside it.
  - **Below lg:** stacked, our order summary (collapsible on mobile) above Stripe's form.
  The details step is unchanged. The summary's "reset discount" link stays hidden while paying, as Connor had it.

> **Connor:** Keep the responsive summary. The card colour keeps Stripe consistent with the event theme
> without a second wrapper. Showing Solo's summary on smaller screens and hiding it when Stripe displays its
> own avoids repeating the order on wide screens.

## 6. Clickable checkout stages

Decision (18 Dec): the stages above the checkout are links. **Tickets** (or the item's name in the shop
checkout) goes back to the event page's cart (the shop checkout: the home page, since we don't know which
content page the item card was on). **Your details**, from the payment step, goes back to the form.
**Payment**, from the details step, submits the details form, so the browser checks the fields first. The
stage you're on is plain bold text.
*Why:* buyers can move between stages from the top of the page, not only the buttons at the bottom.

> **Connor:** Agree with the links, with one change to going back. Previously, going back cleared the payment
> form while the Stripe session still held the tickets. With `2f266d3b`, **Your details**, **Back to details**
> and the first stage link expire the active session before leaving payment (new
> `POST /public/{organisation}/checkout/expire`, called through Solo's `checkout_session/expire` route).
> Returning to the form preserves the entered details. Proceeding to payment creates a fresh session, so a
> change to the ticket holder can't leave the previous name or email attached to the payment.
>
> The existing `checkout.session.expired` event still calls `unreserve()`. Capacity can take a moment to
> return. Leaving the release to EventBridge avoids a second capacity update from the expiry endpoint.

## 7. Passes can include the organisation's own items

Decision (18 Dec): a bundle (pass) can include organisation items (core → Items: a t-shirt, a membership, a
course, stored as `ITEM#…/ORG#…`) as well as the event's own items. Org items will also be sold on their own at
events, but that waits for the single cart (one order with tickets and org items).
*Why:* passes that come with merch or a membership. The shop checkout already refused an org item with no price
as "can only be bought as part of a pass", so this makes that message true.

- `includes` stays a list of bare ksuids. A ksuid is looked up as the event's item first, then the
  organisation's (`_shared/included_items.py`). Existing bundles and everything that only copies the ids
  (ticket creation, `completed()`, ePOS) are unchanged.
- Saving or publishing a bundle, and checking out a pass, accept org items (live ones, for publish and checkout).
- Reading an event returns `organisation_items`: the org items its live passes include, so the website and
  dashboard can show their names and prices. It's filled in on read and never stored (`SERVER_ONLY_FIELDS`).
- Website: a pass's included org items show by name, and count at their own price towards the pass's saving.
  The pass selector treats them as pass-only for now (the event checkout can't sell them alone yet).
- Dashboard: the bundle editor lists the org items under "Organisation items", below the event's items.
- Dashboard, New ticket (`/tickets/new`): picking a pass that includes an org item keeps the pass.
  `buildIncludeSelection` finds the pass's org items in the event's `organisation_items` and never puts them on
  a ticket on their own. Before this, the org item dropped out of what the pass covered, and the cheapest
  combination could swap the pass for its event items bought singly (checked: "Pass + t-shirt" became the
  party alone).
- Checked and unchanged: the dashboard ticket page shows a pass's `includes` as IDs, not names, for event and
  org items alike. The ePOS till and the ticket API copy the IDs without looking them up.
- `openapi.json` is always the output of `build-json`, committed as generated, never hand-edited.
