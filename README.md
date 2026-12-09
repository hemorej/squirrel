# Squirrel

Budget and savings-goal tracker fed by short typed messages. See `SPEC.md`; server setup in `infra/README.md`.

    pnpm install
    cp .env.example .env     # fill in
    pnpm db:migrate
    pnpm dev
    pnpm enroll              # one-time link to create a passkey
    pnpm eval:parser         # example messages against the real API (billed)

Load your buckets once: `psql "$DATABASE_URL" -f scripts/seed-2026.local.sql`
