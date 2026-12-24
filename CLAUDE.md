# mediateka-api

Local REST API for personal media lists. The feature folders `src/auth/` and `src/media/` follow `*.router.ts` → `*.controller.ts` → `*.service.ts`, with Zod schemas in `*.schema.ts`. Services call `prisma` directly. `src/docs/` has only `docs.router.ts`: it serves the Swagger UI page and `docs/openapi.yaml` at `/docs`.

## Docs

- `PRD.md`: product rules and open questions. Read it before you change how media items, statuses, ratings or auth behave, and before you add a feature.
- `ROADMAP.md`: planned tasks in priority order. Read it when you choose the next task or plan new work.
- `docs/openapi.yaml`: the OpenAPI description of every `/auth` and `/media` endpoint, served at `/docs`. Read it before you add, change or remove an endpoint, and update it in the same change as the endpoint.
- `specs/`: one agreed spec per feature. Read the feature's spec before you plan, build or review it.

## Reuse before you write

### Validation

- Validate requests with `validate({ body, query, params })` from `src/middleware/validate.ts`. The validated body replaces `req.body`. Validated query and params go to `res.locals.query` and `res.locals.params`, because `req.query` is a getter in Express 5. Read them from there, as `src/media/media.controller.ts` does.
- Build media input from the schemas in `src/media/media.schema.ts`: `mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema`, the private `titleSchema`, and `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`. Enum schemas come from the generated Prisma enums, so `prisma/schema.prisma` is their single source.
- Auth input uses `registerSchema` and `loginSchema` from `src/auth/auth.schema.ts`. Both share a private `emailSchema` that lowercases the email.
- Use `z.strictObject` for bodies: unknown keys give 400. Query and params schemas are plain `z.object`, so unknown query keys are ignored.

### Status, rating and completion date

- Derive `status`, `rating` and `completedAt` only through `applyCompletionRule` in `src/media/completion-rule.ts`. It is the single source of the rating and completion rules. Its unit tests are in `src/media/completion-rule.test.ts`.

### Auth and ownership

- Protect a route with the `authenticate` middleware and read the user with `getAuthUser(res)`, both from `src/middleware/authenticate.ts`. The same file has `readSessionToken`, `setSessionCookie` and `clearSessionCookie`.
- Hash session tokens with `hashToken` from `src/helpers/hash-token.ts`.
- Scope every `MediaItem` query by `userId`. A missing item and another user's item both give `404 "Media item not found"` (`src/media/media.service.ts`).
- Return media through `mediaSelect` in `src/media/media.service.ts`. It keeps `userId` out of responses.

### Errors

- Throw `createError(status, message)` from `http-errors`, or a `ZodError` for a field-level 400. `src/middleware/error-handler.ts` formats both as `{ message, errors? }`. Express 5 forwards rejected promises from async handlers, so handlers need no wrapper.

## Checks

Run all three after a change. All passed on 2026-12-24.

- `npm run lint`
- `npm run typecheck`
- `npm run format:check`

`npm test` passed its last run: 100 of 100 tests. Ask the user before you run it: its global setup deletes and recreates `test.db` and runs `prisma migrate deploy` (`vitest.global-setup.ts:7-11`), so it changes files and a database.

## Pitfalls

- Node runs the `.ts` files directly, with type stripping and no build step. Write only erasable TypeScript: union types or `as const` objects instead of `enum`, `namespace` or constructor parameter properties (`erasableSyntaxOnly`).
- Write relative imports with the `.ts` extension. Use `import type` for type-only imports (`verbatimModuleSyntax`).
- `generated/prisma/` is generated and gitignored. Import `Prisma` and the enums from it, and change `prisma/schema.prisma` instead of editing it.
- SQLite stores `type` and `status` as plain TEXT and `rating` as INTEGER with no CHECK (`prisma/migrations/20261117152212_init/migration.sql:23-25`). The Zod schemas and `applyCompletionRule` are the only guards for valid values.
- `npm run db:reset` deletes all data in `dev.db`. Ask the user before you run it or any other migration or seed command.
