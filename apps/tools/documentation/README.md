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
