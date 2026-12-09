import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../db'
import { subcategories } from '../../db/schema'

const Body = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(300).nullable().transform(v => v || null).optional(),
  archived: z.boolean().optional(),
})

export default defineEventHandler(async (event) => {
  const id = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const { archived, ...rest } = body.data
  const db = useDB()
  const [sub] = await db.select().from(subcategories).where(eq(subcategories.id, id))
  if (!sub) throw createError({ statusCode: 404, statusMessage: 'No such subcategory.' })
  if (rest.name) {
    const [taken] = await db.select({ id: subcategories.id }).from(subcategories)
      .where(and(eq(subcategories.bucketId, sub.bucketId), eq(subcategories.name, rest.name), ne(subcategories.id, id)))
    if (taken) throw createError({ statusCode: 409, statusMessage: 'That subcategory already exists.' })
  }
  await db.update(subcategories).set({ ...rest, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }) }).where(eq(subcategories.id, id))
  return { ok: true }
})
