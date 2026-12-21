<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Working rules for any coding agent (Claude Code, Cursor, others)

Read `../cpback/BACKEND_PLAN.md` section 0.1 first: it says what is done and what comes next. The rules in `CLAUDE.md` (keep the spec and `database/schema.sql` up to date) apply to every agent.

## The demo must never break
- cp has two modes. With `NEXT_PUBLIC_DATA_SOURCE` unset, it runs on its in-browser demo data (this is the public Vercel demo). Only the VPS build sets `NEXT_PUBLIC_DATA_SOURCE=api` (through the `VPS_BUILD_ENV` repository variable), which makes it use the cpback API.
- Every change must keep demo mode working exactly as before. Put API-mode features in API-only components, chosen with `usesApi("school")` from `lib/api/mode`.
- Never put real data in the demo store or the unauthenticated demo "work" space.

## UI
- Flat solid colours only, no gradients.
- No buttons beside page headings: `PageHeader` actions go on their own row below the heading.
- Never use the section-sign symbol; write "section 32".
- Every new user-facing string goes into `lib/i18n/dict/fr.json`, `pt.json` and `es.json`. `node scripts/i18n-extract.mjs . --missing` lists what is missing.
- People's own words (names, titles, messages, file names) carry `data-no-translate`.
- Forms ask for first, middle and last name, never a single full-name field.

## Code
- API types come from `lib/api/schema.d.ts`, generated from cpback: after an API change, run `php artisan scramble:export --path=docs/openapi.json` in cpback, then `npm run api:types` here.
- The react-hooks lint forbids a synchronous setState in an effect body and reading or writing refs during render.
- Never `git stash` in this repo: with autocrlf, stashed LF files come back as CRLF.
- Running `next build` while `next dev` runs breaks dynamic routes. Use a separate `NEXT_DIST_DIR` for each dev server.
- Katon360 Classroom has nothing to do with tconsole: add no tconsole code, links or billing.
- Secrets (LiveKit secret, VAPID private key, S3 keys) belong only in cpback's server `.env`, never in this repo or in `VPS_BUILD_ENV`.

## Checks before saying work is done
- Typecheck: plain `npx tsc --noEmit -p .` trips over `.next` types. Create a temporary `tsconfig.check.json`:
  `{ "extends": "./tsconfig.json", "include": ["next-env.d.ts","**/*.ts","**/*.tsx","**/*.mts"], "exclude": ["node_modules",".next"] }`
  Run `npx tsc --noEmit -p tsconfig.check.json`, then delete it and run `git checkout -- tsconfig.json` (Next rewrites that file).
- `npx eslint .`: 0 errors. The 4 existing warnings are known.
- `npm test`
- `node scripts/i18n-extract.mjs . --missing`: no more missing strings than before your change.
- Report the results, and say what the local checks can't cover (a real LiveKit server, SMS partners, S3).

## Trying API mode in a browser
1. In cpback: back up `.env`, then append `SANCTUM_STATEFUL_DOMAINS=localhost:3005`, `CORS_ALLOWED_ORIGINS=http://localhost:3005` and `APP_URL=http://localhost:8010`. Run `php artisan config:clear` and `php artisan serve --port=8010`.
2. Here: `NEXT_DIST_DIR=.next-check NEXT_PUBLIC_DATA_SOURCE=api NEXT_PUBLIC_API_URL=http://localhost:8010 npx next dev -p 3005`.
3. Local accounts (password `password`): teacher `KTNC1000008`, student `KTNC1000009`, school administrator `0010712`.
4. Afterwards: restore cpback's `.env`, run `config:clear`, stop the servers you started, delete `.next-check`.
5. Don't run cpback's test suite while its `.env` is changed: a sign-in test reads it.
6. For the live classroom, also start the local LiveKit server (see cpback's `AGENTS.md`, "Testing the live classroom against a real LiveKit server").

Demo mode: `NEXT_DIST_DIR=.next-demo npx next dev -p 3006`. On the sign-in page, open the demo accounts list and click a person. Sign-in is per browser tab.

## Git
Commit each finished piece on `main`. Never push unless the product owner says so: a push to `main` deploys.
