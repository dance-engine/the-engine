# Dance Engine docs

Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in the docs app's
`.env.local` using the same Clerk development instance as Core. Keep the secret
server-side. Run `pnpm --filter internal-docs dev` from the repository root
and open https://localhost:3006/. Like Core, the dev server uses Next.js local
HTTPS so browsers can send secure Clerk cookies. Keep the same hostname
throughout sign-in. Next.js may prompt to trust its local certificate on first run.

## Access

Clerk redirects signed-out visitors to `/user/sign-in`. After sign-in, the
home page opens User guides. Every signed-in account can read and search all
pages in `content/docs/user-guides/`, regardless of organisation membership.

Only accounts with the exact `developer` role in Clerk `publicMetadata.roles`
can see the other sections, search internal content, use the API playground
or load internal diagrams. Admin flags and organisation roles do not grant access.

Keep internal SVGs in `diagrams/`. The authenticated route serves them at
`/diagrams/<name>.svg`. Files under `public/` are accessible without signing in.

Run `node --experimental-strip-types --test scripts/access.test.mjs` from this
directory with Node 22.13 or later to check the access rules.

## Deployment

Set both Clerk variables in the Vercel docs project for each environment.
Match the Core Clerk instance for that environment and confirm Clerk supports
the docs hostname. Redeploy after changing the publishable key. Verify the
sign-in redirect and check access with a regular account and a developer
account. Vercel Authentication adds a separate login before Clerk.

## GitHub repository

The Docs overview at `/docs` uses Fumadocs GitHub Info for `dance-engine/the-engine`.
For private repository statistics, set `DOCS_GITHUB_TOKEN` in the docs app's
`.env.local` and Vercel environment. Use a fine-grained token scoped to this
repository with read-only metadata access. Rebuild after changing the token.
If GitHub is unavailable or access is denied, the repository link still works.

## API reference

Open [the local API reference](https://localhost:3006/docs/api). The docs app
generates searchable MDX from `packages/api-spec/openapi.json` before development,
type checks and production builds. Treat `content/docs/api/` as generated output.

After changing the API definitions, run `pnpm build-json` from the repository
root to update the spec. If the docs server is already running, refresh its
pages with `pnpm --filter internal-docs generate-api`.

For Vercel, include files outside the project root and ensure changes to
`packages/api-spec/openapi.json` trigger a docs build.

## Preview playground

Set `DANCE_ENGINE_PREVIEW_API` to the HTTPS origin of the preview API Gateway in
`apps/tools/documentation/.env.local` and in the Vercel docs project. Use the
preview origin for every deployment. Restart the docs server after changing it.
The server reads this variable at request time. Without it, pages still render
and the playground returns HTTP 503.

Choose an operation under **API reference** and press **Send**. The docs proxy
uses the signed-in developer's Clerk session for protected operations and sends
public requests without a token. It never forwards browser cookies to the API.

Preview must trust the Clerk instance used by Docs. Its authorizer checks the
`ClerkJwtAuthorizer` audience, admin status and organisation access. A developer
role opens the playground but does not grant extra API permissions.

**Send** runs a real preview request. Writes, emails and payment operations may
have side effects.
