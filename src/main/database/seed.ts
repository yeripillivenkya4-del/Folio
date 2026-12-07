import { getDb } from './connection'

/**
 * Ensures any legacy pre-seeded static pack entries (`is_custom = 0`) are removed
 * so the vocabulary library remains 100% user-defined and real-time,
 * while preserving every word, chapter, folder, and progress record created by the user.
 */
export function seedIfEmpty(): void {
  const db = getDb()

  db.prepare(`
    DELETE FROM words
    WHERE COALESCE(is_custom, 0) = 0
  `).run()

  db.prepare(`
    DELETE FROM chapters
    WHERE name IN ('Sessions 1–3: Personality Types', 'Sessions 4–6: Doctors & Specialists')
      AND NOT EXISTS (SELECT 1 FROM words w WHERE TRIM(w.chapter) = chapters.name)
  `).run()
}
