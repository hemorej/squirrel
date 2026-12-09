import { sql } from 'drizzle-orm'
import { useDB } from '../db'

/** The deploy's health check: up only if the database answers. */
export default defineEventHandler(async () => {
  try {
    await useDB().execute(sql`select 1`)
  }
  catch {
    throw createError({ statusCode: 503, statusMessage: 'Database unavailable' })
  }
  return { ok: true }
})
