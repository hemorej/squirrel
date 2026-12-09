import { clockIn } from '../../shared/utils/alerts'
import { TIME_ZONE } from '../utils/ledger'
import { evaluateAlerts, weeklySummary } from '../utils/alerts'
import { sendPush } from '../utils/push'

// One server process runs everything (supervisord numprocs=1), so a timer replaces cron.
// Pace and "behind" alerts depend on the calendar, not only on entries, so they are checked each morning.
export default defineNitroPlugin(() => {
  if (import.meta.dev || import.meta.prerender) return
  const log = getLogger('scheduler')
  let lastDaily = ''
  let lastWeekly = ''

  const tick = async () => {
    const now = clockIn(TIME_ZONE)
    try {
      if (now.hour === 9 && lastDaily !== now.date) {
        lastDaily = now.date
        await evaluateAlerts()
      }
      if (now.sunday && now.hour === 18 && lastWeekly !== now.date) {
        lastWeekly = now.date
        await sendPush(await weeklySummary())
      }
    }
    catch (err) {
      log.error('scheduler.failed', { reason: String((err as Error)?.message ?? err).slice(0, 300) })
    }
  }
  setInterval(tick, 60_000).unref()
})
