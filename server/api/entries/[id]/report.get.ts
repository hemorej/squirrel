import { and, eq, isNull } from 'drizzle-orm'
import { useDB } from '../../../db'
import { entries } from '../../../db/schema'

/** The figures for an entry's "Stashed" card, read again after others were recorded or removed. */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'Bad entry id' })
  const [live] = await useDB().select({ id: entries.id }).from(entries).where(and(eq(entries.id, id), isNull(entries.deletedAt)))
  if (!live) throw createError({ statusCode: 404, statusMessage: 'That entry was not found.' })
  return (await entryReport(id)).summary
})
