const DAY_MS = 24 * 60 * 60 * 1000

export function startOfCalendarMonth(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function rollingDaysAgo(days: number, date = new Date()): Date {
  return new Date(date.getTime() - days * DAY_MS)
}
