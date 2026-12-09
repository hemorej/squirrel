# infra: squirrel.jerome-arfouche.ca

Runs on the shared droplet described in `~/Code/util/infra/`, set up like Sprocket.
Port 8100, supervisor program `squirrel`, database `squirreldb`, site root `/home/forge/squirrel/`.

## One-time setup (not done yet)

1. DNS: A record for `squirrel.jerome-arfouche.ca` pointing at the droplet.
2. Check port 8100 is free: `ss -ltn | grep :8100`.
3. Database: `postgres.sql`.
4. DO secret: `doctl secrets create squirrel --region tor1 --value KEY=value ...` for each name in `secrets.list`
   (`PORT=8100`). Values must not contain a single quote.
5. GitHub repo with a `production` Environment (restricted to main): `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`,
   `DO_SECRETS_TOKEN`, variable `DEPLOY_HOST`. See `util/infra/deploy/README.md` for the forced-command key.
6. `/etc/deploy/apps/squirrel.conf` from `deploy.conf`.
7. TLS: certbot (webroot `/home/forge/.letsencrypt`). The vhost's HTTPS block needs the certificate to exist,
   so enable the port 80 block first, or use a temporary certificate.
8. `nginx.conf` and `supervisord.conf` to their paths in `manifest`.
9. Push to main.
10. First passkey, on the droplet:
    `cd /home/forge/squirrel/current && (set -a; . ./.env; set +a; node enroll.cjs)`, then open the printed link.

Lost access: the same command with `--revoke-all` removes all passkeys and sessions, and prints a new link.

Backups: the existing daily Postgres job dumps all databases. Confirm `squirreldb` appears in the first dump.
