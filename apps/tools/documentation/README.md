# Dance Engine internal docs

Run `pnpm --filter internal-docs dev` from the repository root and open http://localhost:3006/docs.

Add pages under `content/docs`. Protect all deployments with Vercel Authentication before publishing internal content.

## API reference

Open [the local API reference](http://localhost:3006/docs/api). The docs app
generates searchable MDX from `functions/openapi.json` before development,
type checks and production builds. Treat `content/docs/api/` as generated output.

After changing the API definitions, run `pnpm build-json` from the repository
root to update the spec. If the docs server is already running, refresh its
pages with `pnpm --filter internal-docs generate-api`.

For Vercel, include files outside the project root and ensure changes to
`functions/openapi.json` trigger a docs build.

## Preview playground

Set `DANCE_ENGINE_PREVIEW_API` to the HTTPS origin of the preview API Gateway in
`apps/tools/documentation/.env.local` and in the Vercel docs project. Use the
preview origin for every deployment. Restart the docs server after changing it.
The server reads this variable at request time. Without it, pages still render
and the playground returns HTTP 503.

Choose an operation under **API reference**. For protected operations, expand
**Header** and enter a short-lived preview Clerk session JWT in **Authorization**.
The proxy accepts the raw JWT or the full `Bearer <JWT>` value. Replace expired
tokens manually. Clear the field before copying code samples or sharing your screen.

**Send** runs a real preview request. Writes, emails and payment operations may
have side effects. The proxy only forwards documented methods and paths to the
configured origin, strips browser cookies and leaves Clerk verification to API Gateway.
