import { eq } from 'drizzle-orm'
import { useDB } from '../db'
import { entries, messages } from '../db/schema'

/** The reply for an entry that is already committed; a failure here must not tell the phone nothing was recorded. */
export async function safeReport(entryId: number) {
  try {
    return await entryReport(entryId)
  }
  catch (err) {
    getLogger('messages').error('messages.report_failed', { entryId, reason: String((err as Error)?.message ?? err).slice(0, 300) })
    return null
  }
}

/** What to say again for a message that was already recorded. */
export async function recordedReply(done: typeof messages.$inferSelect) {
  const [entry] = await useDB().select().from(entries).where(eq(entries.messageId, done.id))
  const live = entry && !entry.deletedAt ? entry.id : null
  // the reply may be missing if the first attempt failed right after recording
  const report = live && !done.reply ? await safeReport(live) : null
  return { status: 'recorded' as const, reply: done.reply ?? report?.reply ?? 'Recorded.', entryId: live, summary: report?.summary ?? null }
}

export const proposalQuestion = (category: string) =>
  `Looks like we don't have a budget for this. Would you like to create a ${category} category?`
