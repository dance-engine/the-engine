# Dance Engine EPOS

Sell event tickets in person on a Stripe Terminal card reader (BBPOS WisePOS E, server-driven
integration). Hosted at https://epos.danceengine.co.uk. Runs locally on port 3005.

Needs the same env as the scanner: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
`NEXT_PUBLIC_CLERK_SIGN_IN_URL=/user/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/user/sign-up` and
`NEXT_PUBLIC_DANCE_ENGINE_API`.

## How it works

- Staff need the `epos` role on the organisation (set in core admin > users), or super admin.
- Pick the organisation and a live event, then tap tickets. Bundles and student pricing work the same
  as the website (it uses the same `PassSelectorProvider`).
- The till only sends ksuids and the pricing tier; the `Epos` lambda (`functions/functions/epos`)
  prices the basket from DynamoDB, reserves a place, makes a `card_present` PaymentIntent on the
  organisation's Stripe account and sends it to the reader.
- Stripe's `payment_intent.succeeded` (via the Stripe EventBridge bus) counts the sale and puts out
  `checkout.completed` with `source_sale_type: "epos"`, so the ticket is made and emailed by the
  normal fulfilment queue. `payment_intent.canceled` gives the place back.

### Customer details on the till

**Ask customer on till** (next to the customer fields) shows a form on the till for the customer to type their
name, email and optional phone before paying; the answers fill the EPOS fields. Name and email are required when
the basket has a ticket, and skippable for organisation items alone. Staff can still type the details instead.
Simulated tills get a "Fill test answers" button.

## Tills

A till belongs to one organisation's Stripe account at a time. To move it:

1. In the EPOS, open **Tills** for the old organisation and **Release** it.
2. On the till: swipe in from the left > Settings > **Generate pairing code**.
3. In the EPOS for the new organisation: **Tills > Pair a till**, type the code and pick (or add) the venue.

In test mode, pair the code `simulated-wpe` to get a pretend till with "Tap test card" buttons.

### Till screen

While it waits, a till shows a branded screen: the organisation's name small at the top, a logo on
its dark theme colour, and "Powered by Dance Engine". It's drawn by `GET /api/till-screen?org=<slug>[&event=<ksuid>]`
(open it in a browser to preview). With an event, the event's logo and theme come first and the
organisation's fill the gaps.

- **Pairing** a till sets the screen for its venue, unless the venue already has one someone made in the Stripe Dashboard.
- **Tills > Set till branding** (the till button is top right once an organisation is chosen) puts the
  current event's branding, or the organisation's if no event is open, on the chosen till's venue,
  replacing whatever is there. Every till at that venue changes. Stripe takes up to 10 minutes to send it.
