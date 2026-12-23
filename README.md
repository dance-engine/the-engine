# Dance Engine

Monorepo for the Dance Engine platform: Next.js apps on Vercel and Python Lambdas deployed with Serverless to `eu-west-1`.

| Folder | What's in it |
| --- | --- |
| `apps/core` | Admin app for organisers |
| `apps/clients` | Client websites. `solo` serves multiple organisations |
| `apps/tools` | EPOS, scanner, survey and the internal docs |
| `functions` | Python Lambdas, layers and the API definition |
| `packages` | Shared UI, utilities, Zod schemas and config |
| `aws/s3` | Files synced to the config bucket |

## Getting started

Use Node 22 and pnpm 9.

```sh
pnpm install
pnpm --filter ./apps/core dev
```

See [Local development](apps/tools/documentation/content/docs/development/local-development.mdx) for the other apps and the Python tools.

## Documentation

The docs live in [`apps/tools/documentation/content/docs`](apps/tools/documentation/content/docs). Run them with
`pnpm --filter internal-docs dev` and open https://localhost:3006/docs. Setup and access are covered in the
[docs README](apps/tools/documentation/README.md). Add new documentation there, not as loose Markdown files.

## Conventions

- Commit messages use [Gitmoji](https://gitmoji.dev) ⚡️
- TypeScript and ESLint check the apps. Zod handles validation.
