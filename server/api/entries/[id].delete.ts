import { and, eq, isNull } from 'drizzle-orm'
import { useDB } from '../../db'
import { entries } from '../../db/schema'

/** Undo: marks the entry deleted. Safe to repeat. */
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'Bad entry id' })
  await useDB().update(entries).set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(entries.id, id), isNull(entries.deletedAt)))
  getLogger('entries').info('entries.undone', { requestId: event.context.requestId, entryId: id })
  return { ok: true }
})
