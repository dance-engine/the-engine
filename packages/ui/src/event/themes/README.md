# Event page themes

Solo passes the site theme name to Event. Core and Solo resolve the same React components here.
The event's optional `theme.presentation_theme` pins a layout. Omitting it follows the site's
registered event layout, then its base theme, then Default. Palette inheritance is independent.
The site header and footer remain outside the event layout.

## Adding a layout

1. For a public event-only layout like Bold, add its label to `eventOnly` in `names.ts`.
   For a shared website theme, define the name, label and access in `packages/utils/src/solo-themes.ts`. Build utils if its
   distribution is stale. Add the name (or full `theme--variant`) to `eventThemeNames` in
   `names.ts`. Core lists registered layouts available to the organisation.
2. Create a sibling of `default/` and export a partial object using `satisfies EventTheme`.
   Use `ComponentProps<EventThemeComponents["Hero"]>` and equivalent types for props.
3. Import that object in `index.ts` and register it in `overrides`. Resolution applies the
   default components, the base overrides and finally the variant overrides.
4. Test the sample preview in Core and a Solo event on mobile and desktop. Check empty,
   selected, included, unavailable, discounted, external, preview and concluded states.

## Component boundaries

- PageLayout places the supplied slots. Render booking once. It already contains the correct
  content for hosted sales, external tickets or a concluded event.
- TicketingLayout places the tier switch, pass cards, single cards, grid and checkout.
  Render the grid when present and use the singles list when there is no grid.
  Preserve the ticket-options and checkout anchors. Call each pass's preview callback on
  hover and keyboard focus, clearing it on leave and blur.
- Ticket cards and grid cells receive display values and guarded callbacks. Preserve disabled
  and selected states. Keep pricing and selection changes in the shared model.
- OrderSummary calls purchaseButton with optional className and style. The checkout controller
  owns the Stripe account, line items, discount code and purchase restrictions.

Use `?preview&layout=bold` on a Solo event URL to preview a registered layout without saving. Preview disables sales.

Deploy the events API with the updated EventThemeObject before saving fixed layouts in Core.
The API stores the layout name as a string. Core filters choices and Solo ignores unknown or
unauthorised event overrides. Only explicitly registered components can be rendered.
