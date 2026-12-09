// Prints a one-time link for creating a passkey. This is also the recovery path.
//   local:    pnpm enroll
//   droplet:  cd /home/forge/squirrel/current && (set -a; . ./.env; set +a; node enroll.cjs)
// --revoke-all first removes every passkey, which also ends every session.
import { createHash, randomBytes } from 'node:crypto'
import pg from 'pg'

async function main() {
  const url = process.env.NUXT_DATABASE_URL || process.env.DATABASE_URL
  if (!url) throw new Error('NUXT_DATABASE_URL or DATABASE_URL is not set')
  const appUrl = process.env.APP_URL
    || (process.env.NUXT_DATABASE_URL ? 'https://squirrel.jerome-arfouche.ca' : 'http://localhost:3000')

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    if (process.argv.includes('--revoke-all')) {
      await client.query('delete from passkeys')
      console.log('All passkeys removed.')
    }
    const token = randomBytes(32).toString('base64url')
    await client.query('delete from enrollment_tokens')
    await client.query(
      "insert into enrollment_tokens (token_hash, expires_at) values ($1, now() + interval '15 minutes')",
      [createHash('sha256').update(token).digest('hex')],
    )
    console.log(`Open within 15 minutes (works once):\n${appUrl}/login#token=${token}`)
  }
  finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})
