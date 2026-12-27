# Squirrel

Budget and savings-goal tracker fed by short typed messages. See `SPEC.md`; server setup in `infra/README.md`.

    pnpm install
    cp .env.example .env     # fill in
    pnpm db:migrate
    pnpm dev
    pnpm enroll              # one-time link to create a passkey
    pnpm eval:parser         # example messages against the real API (billed)

Load your budgets once: `psql "$DATABASE_URL" -f scripts/seed-2026.local.sql`

The app calls a budget what the database and API call a *bucket*.

## Logging entries

Home (`/`) has two views, switched by a media query in `main.css`: the logging view below 1024px (phones either way up,
iPads held upright) and in the installed app at any width, and the Overview elsewhere. Its figures load only when it shows.
The other pages open at any width, but the logging view does not link to them.

Each box takes one item: a message becomes at most one entry. The `+` button adds boxes, up to five, which are sent
together, each as its own message (and its own call against the daily cap). Recorded boxes clear; one that fails or
gets a question stays. On desktop, Enter sends them all. Leaving the page with something unrecorded asks first.

## Artwork

- Favicon and home screen icons (`public/favicon.png`, `apple-touch-icon.png`, `icon-*.png`) are the acorn. The favicon is transparent; home screen icons have a `#E8F2DF` background.
- In-app art is the squirrel without its circle, `public/mascot.png`. `public/acorn.png` sits beside the app name.
- Browsers cache fonts and images for 30 days (`infra/nginx.conf`), so give a replaced font, `mascot.png` or `acorn.png` a new file name.
- When replacing an icon, bump its `?v=` in `nuxt.config.ts`, `public/site.webmanifest` and `public/sw.js` (and the manifest's own `?v=` in `nuxt.config.ts`).
