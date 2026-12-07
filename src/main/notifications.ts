import { Notification, BrowserWindow } from 'electron'
import cron, { ScheduledTask } from 'node-cron'
import { getDueReviews } from './services/dailyWordService'
import { getSetting } from './database/repositories/settingsRepo'

let activeTask: ScheduledTask | null = null
let trackedWin: BrowserWindow | null = null

function parseReminderCron(timeStr: string): string {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((timeStr || '').trim())
  if (!match) return '0 9 * * *'
  const hour = parseInt(match[1], 10)
  const minute = parseInt(match[2], 10)
  return `${minute} ${hour} * * *`
}

export function scheduleReminders(win: BrowserWindow): void {
  trackedWin = win
  rescheduleReminders()
}

export function rescheduleReminders(): void {
  if (!Notification.isSupported()) return

  if (activeTask) {
    activeTask.stop()
    activeTask = null
  }

  const reminderTime = getSetting('reminderTime') || '09:00'
  const cronExpr = parseReminderCron(reminderTime)

  activeTask = cron.schedule(cronExpr, () => {
    try {
      const dueWords = getDueReviews()
      const count = dueWords.length

      const notif = new Notification({
        title: 'Folio Daily Vocabulary',
        body:
          count > 0
            ? `You have ${count} words ready for spaced repetition review!`
            : "Ready for today's English vocabulary session?"
      })

      notif.on('click', () => {
        if (trackedWin && !trackedWin.isDestroyed()) {
          trackedWin.show()
          trackedWin.focus()
        }
      })

      notif.show()
    } catch (err) {
      console.error('Notification trigger error:', err)
    }
  })
}

export function sendTestNotification(win?: BrowserWindow): boolean {
  if (!Notification.isSupported()) return false
  try {
    const dueCount = getDueReviews().length
    const notif = new Notification({
      title: 'Folio Study Reminder',
      body:
        dueCount > 0
          ? `You currently have ${dueCount} vocabulary cards ready for review.`
          : 'Keep up the momentum! Your daily vocabulary practice is ready.'
    })
    if (win && !win.isDestroyed()) {
      notif.on('click', () => {
        win.show()
        win.focus()
      })
    }
    notif.show()
    return true
  } catch (err) {
    console.error('Test notification error:', err)
    return false
  }
}
