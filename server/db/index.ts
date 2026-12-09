import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

let pool: Pool | null = null

export function useDB() {
  if (!pool) {
    const { databaseUrl } = useRuntimeConfig()
    if (!databaseUrl) throw new Error('DATABASE_URL is not set')
    pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 5000 })
  }
  return drizzle(pool, { schema, casing: 'snake_case' })
}
