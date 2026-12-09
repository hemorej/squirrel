---
applyTo: "**"
excludeAgent: "cloud-agent"
---

# Code review instructions

Squirrel is a single-user budget tracker: Nuxt 4 with Nuxt UI, nuxt-auth-utils (passkeys), Drizzle and PostgreSQL, pnpm. `SPEC.md` is the source of truth for behaviour. Merging to `main` deploys to production and runs migrations.

## What to review

In priority order:

1. Security vulnerabilities and data loss.
2. Correctness: bugs, unhandled edge cases, race conditions.
3. Regressions: changed behaviour of existing callers, API shapes or stored data.
4. Performance: N+1 queries, unbounded loops, work repeated on hot paths.
5. Documentation that no longer matches the code.
6. Readability that is likely to cause a future mistake.

## What to report

- Report an issue only if you can name the input or sequence of events that triggers it and the resulting wrong behaviour. For documentation, quote the statement and name the code that contradicts it.
- If an issue depends on something you could not verify, say what you assumed.
- State the impact and suggest a concrete fix.
- Skip formatting, naming preferences, style that doesn't hurt readability, and speculative refactors.
- Don't report problems in code the pull request doesn't touch or affect.
- Finding nothing is an acceptable result.

## Documentation alignment

For every behaviour change, check the code comments, `README.md`, `SPEC.md`, `CLAUDE.md`, `infra/` docs and `.env.example`. Flag:

- Comments or docs that now describe old behaviour, including in unchanged lines.
- Renamed or removed files, routes, scripts, tables or environment variables still referenced by their old name.
- New environment variables, routes, tables, scripts or scheduled jobs that are undocumented.
- New server config whose `NUXT_` name is missing from `infra/secrets.list`.

## Project rules

- Money is integer cents. Flag floats, rounding or string arithmetic on amounts.
- Balances are calculated, never stored.
- Every query that reads or changes data requires a session unless the route is intentionally public. Passkey and enrolment routes must not leak whether an account exists.
- Never log secrets, tokens, cookies, request bodies or personal data.
- Schema changes need a generated migration in `drizzle/`, safe to run on existing production data.
- Check date handling for timezone shifts and calendar month or year boundaries.
- Use pnpm. Question new dependencies that a small helper could replace.
