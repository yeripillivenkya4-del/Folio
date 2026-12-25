/**
 * Splits a semicolon/comma-separated root string into individual root tokens
 * while preserving commas/semicolons inside parentheses (e.g. "logos (word, reason)").
 */
export function splitRootTokens(raw?: string | null): string[] {
  if (!raw) return []
  return String(raw)
    .split(/[;,](?![^(]*\))/)
    .map((t) => t.trim())
    .filter(Boolean)
}
