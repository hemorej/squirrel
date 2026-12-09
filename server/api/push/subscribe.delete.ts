import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../db'
import { pushSubscriptions } from '../../db/schema'

const Body = z.object({ endpoint: z.string().min(1).max(1000) })

export default defineEventHandler(async (event) => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'Bad request' })
  await useDB().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, body.data.endpoint))
  return { ok: true }
})
