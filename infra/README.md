# infra: squirrel.jerome-arfouche.ca

Runs on the shared droplet described in `~/Code/util/infra/`, set up like Sprocket.
Port 8100, supervisor program `squirrel`, database `squirreldb`, site root `/home/forge/squirrel/`.

## One-time setup

Do these in order. Nothing here touches other apps on the droplet.

1. **DNS:** an A record for `squirrel.jerome-arfouche.ca` pointing at the droplet.
2. **Port:** check 8100 is free: `ss -ltn | grep :8100`.
3. **Database:** as `postgres`, run `postgres.sql`, then set the role's password (`\password squirreluser`).
   The connection string is `postgres://squirreluser:<password>@localhost:5432/squirreldb`
   (URL-encode special characters in the password).
4. **Keys for alerts:** on your Mac, `pnpm vapid` prints `NUXT_VAPID_PUBLIC_KEY` and `NUXT_VAPID_PRIVATE_KEY`.
   Keep the output out of chat and out of git. Generating new keys later makes every phone enable alerts again.
5. **DO secret:** `doctl secrets create squirrel --region tor1 --value KEY=value ...` for every name in `secrets.list`
   (`PORT=8100`; `NUXT_APP_SECRET` from `openssl rand -base64 32`). Values must not contain a single quote.
   Optional, not in `secrets.list`: `NUXT_VAPID_SUBJECT` if the site URL changes, and `LOG_LEVEL` (default `info`).
6. **GitHub:** a `production` Environment restricted to `main`, holding `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`,
   `DO_SECRETS_TOKEN`, and the variable `DEPLOY_HOST`. See `util/infra/deploy/README.md` for the forced-command key.
   Turn on secret scanning and push protection, and protect `main`.
7. **Deploy config:** `/etc/deploy/apps/squirrel.conf` from `deploy.conf`.
8. **TLS:** certbot (webroot `/home/forge/.letsencrypt`). The vhost's HTTPS block needs the certificate to exist,
   so enable the port 80 block first, or use a temporary certificate.
9. **nginx and supervisord:** copy `nginx.conf` and `supervisord.conf` to the paths in `manifest`, then
   `nginx -t && systemctl reload nginx` and `supervisorctl reread && supervisorctl update`.
10. **Deploy:** push to `main`. The deploy checks `/api/health`, which needs the database, and rolls back if it fails.
11. **First passkey,** on the droplet:
    `cd /home/forge/squirrel/current && (set -a; . ./.env; set +a; node enroll.cjs)`, then open the printed link.
12. **Budgets:** run `scripts/seed-2026.local.sql` once with `psql` (it is kept out of git because it holds
    your real amounts), or add them on the Budgets page.
13. **Alerts on your iPhone:** open the site in Safari, Share, Add to Home Screen, open it from the Home Screen,
    then tap Enable alerts.

## What runs on its own

The server process checks alerts when an entry is saved or edited, again at 09:00 Toronto time each day (pace and
"behind" depend on the calendar), and sends the weekly summary on Sunday at 18:00 (or Monday from 09:00 if that was missed): one notification per budget, with what the week added and its pace so far. An alert counts as sent only once
a phone accepted it, so one that fires while alerts are off arrives when you turn them on.

Lost access: the same command with `--revoke-all` removes all passkeys and sessions, and prints a new link.

Backups: the existing daily Postgres job dumps all databases. Confirm `squirreldb` appears in the first dump.
