/**
 * Utility for local timezone-aware date strings (YYYY-MM-DD).
 * Avoids UTC boundary drift when users review late in the evening or early morning.
 */
export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
