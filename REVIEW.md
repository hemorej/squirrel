# Review guide

For reviewing changes to Squirrel locally with Claude. Squirrel is a single-user budget and savings tracker:
Nuxt 4, nuxt-auth-utils (passkeys), Drizzle and PostgreSQL. Merging to `main` deploys and runs migrations.

## What to report

Report **medium severity and above**.

- **High:** security, data loss, wrong money, or a broken deploy. For example: an `/api` route reachable without a
  session; a secret or message text in the logs; an entry recorded twice or lost on retry; a total that includes
  deleted entries or uses float maths on amounts; a migration that fails on existing data or breaks the previous
  release; a new required setting missing from `infra/secrets.list`.
- **Medium:** user-visible wrong behaviour in realistic use. For example: an alert or weekly summary that is missed,
  repeated or early; a date landing in the wrong day, month or year; a typed value silently changed or discarded;
  a failed load or save shown as success; an archived budget accepting new entries.

No nits. Put style, lint and comment or doc wording issues together in one short lower-priority note at the end.
A doc that would lead someone to lose data or break a deploy is not wording: report it at its real severity.

## Reporting bar

- Give the concrete trigger (input or sequence of events), the wrong result, its impact and a suggested fix.
- For docs, quote the statement and name the code that contradicts it.
- Say what you assumed if you could not verify something.
- Skip speculative refactors and code the change neither touches nor affects. Finding nothing is fine.

## Repo rules

- Money is integer cents. Balances are calculated, never stored. Refunds and withdrawals subtract.
- Entries are soft deleted: totals and lists exclude deleted ones.
- Every route that reads or changes data requires a session unless intentionally public. Passkey and enrolment
  routes must not reveal whether an account exists. GETs never change data.
- Never log secrets, tokens, cookies, request bodies or personal data.
- Message text and model output are untrusted; validate before writing.
- Schema changes need a generated migration in `drizzle/` that is safe on existing data.
- Check date handling for timezone shifts and month and year boundaries. The budget's timezone is America/Toronto.
- pnpm only. Question a new dependency that a small helper could replace.
- A behaviour change updates the affected docs (`README.md`, `infra/` docs, `.env.example`, this file) in the same
  PR, and the local `CLAUDE.md` too.

## Past incidents

Already fixed. Check that a change does not bring one back.

- A retried or double-tapped message could be recorded twice: check claims, attempts and the one-entry-per-message index.
- A second, overlapping answer to "create this category?" got an error although the entry was saved: a lost race replays the result.
- An entry could move into, or be added to, something archived meanwhile: check and write in one transaction.
- Alerts fired twice or early, and scheduled runs were missed: check the once-per-period record and `job_runs`.
- Alert checks holding a database lock could exhaust the connection pool: don't hold a connection while waiting for more.
- An exactly reached alert percentage did not fire because of float division: multiply before dividing.
- A failed push counted as sent, so it was never retried: record success only when a device accepted it.
- Entries added by hand did not check alerts: every way of writing an entry should.
- The savings total counted only one year: totals span all years, progress only the current one.
- The weekly summary called a week empty, or showed negative spending: cover refunds and unlisted budgets.
- A refresh overwrote an unsaved budget amount, or a failed load blanked the figures: keep user input and last loaded data.
- A failed undo or load was hidden: show the error without discarding the result.
- A device's push subscription never reached the server: saving it must be retried.
- The rate limiter cleared every count when it tracked many keys: never reset limits early.
- Icons were missing or fetched from a third party: names built in `.ts` files must be bundled.
- The deploy broke when a CI tool version floated: keep deploy tooling pinned.
- A blank budget amount was saved as $0: an empty or unreadable field is rejected, never read as zero.
- A weekly summary missed on Sunday evening was skipped until the next week: scheduled jobs need a catch-up.
