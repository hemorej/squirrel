import { eq } from 'drizzle-orm'
import { clockIn } from '../../shared/utils/alerts'
import { useDB } from '../db'
import { jobRuns } from '../db/schema'
import { TIME_ZONE } from '../utils/ledger'
import { evaluateAlerts, weeklySummary } from '../utils/alerts'
import { sendPush } from '../utils/push'

// a failed job is tried again after this long, the same day
const RETRY_MS = 15 * 60_000

// One server process runs everything (supervisord numprocs=1), so a timer replaces cron.
// Pace and "behind" alerts depend on the calendar, not only on entries, so they are checked each morning.
// Each job runs once per day from its hour on: it catches up if the server was down at that hour,
// and the last run is kept in the database, so a restart does not repeat it.
export default defineNitroPlugin(() => {
  if (import.meta.dev || import.meta.prerender) return
  const log = getLogger('scheduler')
  const lastAttempt = new Map<string, number>()
  let running = false

  async function runOnce(name: string, today: string, job: () => Promise<unknown>) {
    if (Date.now() - (lastAttempt.get(name) ?? 0) < RETRY_MS) return
    const db = useDB()
    const [row] = await db.select().from(jobRuns).where(eq(jobRuns.name, name))
    if (row && row.lastRunOn >= today) return
    lastAttempt.set(name, Date.now())
    try {
      await job()
      await db.insert(jobRuns).values({ name, lastRunOn: today })
        .onConflictDoUpdate({ target: jobRuns.name, set: { lastRunOn: today } })
      log.info('scheduler.ran', { job: name })
    }
    catch (err) {
      log.error('scheduler.failed', { job: name, reason: String((err as Error)?.message ?? err).slice(0, 300) })
    }
  }

  const tick = async () => {
    if (running) return
    running = true
    const now = clockIn(TIME_ZONE)
    try {
      if (now.hour >= 9) await runOnce('daily-alerts', now.date, () => evaluateAlerts())
      if (now.sunday && now.hour >= 18) {
        await runOnce('weekly-summary', now.date, async () => {
          const { delivered, failed } = await sendPush(await weeklySummary())
          // having no devices is not a failure; every device refusing is
          if (!delivered && failed) throw new Error('weekly summary could not be delivered')
        })
      }
    }
    catch (err) {
      log.error('scheduler.failed', { reason: String((err as Error)?.message ?? err).slice(0, 300) })
    }
    finally {
      running = false
    }
  }
  setInterval(tick, 60_000).unref()
})
