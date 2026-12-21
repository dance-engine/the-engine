# Solo event theme spike

This experiment explores how far an event can change the look and layout of its Solo page. Alongside the event’s colours, each theme controls how the artwork, event details, ticket options and order summary appear. All themes share the same pricing, ticket selection and checkout rules.

Core’s **Event page layout** setting lets organisers choose a theme for an individual event without changing the rest of the website.

## Comparing layouts

With Solo running locally on port 3003 from `spike/theme-styling`, the links below show the same event in each layout. Ticket selection works in preview, but sales are disabled and the saved layout stays unchanged.

- [Default](http://localhost:3003/events/31acxVyv18HlKj2hlK1CQuWi3E5?preview&layout=default) — the current layout for comparison.
- [Bold](http://localhost:3003/events/31acxVyv18HlKj2hlK1CQuWi3E5?preview&layout=bold) — retro poster with chunky lettering and thick outlines.
- [Atelier](http://localhost:3003/events/31acxVyv18HlKj2hlK1CQuWi3E5?preview&layout=atelier) — elegant invitation with soft colours and fine lettering.
- [Fieldnote](http://localhost:3003/events/31acxVyv18HlKj2hlK1CQuWi3E5?preview&layout=fieldnote) — dark, textured journal with warm accents.
- [Afterglow](http://localhost:3003/events/31acxVyv18HlKj2hlK1CQuWi3E5?preview&layout=afterglow) — playful party invite with pastel gradients and tilted photos.

To try another event, add `?preview&layout=bold` to its Solo URL and swap `bold` for any theme name in lowercase.
