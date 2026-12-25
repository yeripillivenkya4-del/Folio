import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import JSZip from 'jszip'
import Database from 'better-sqlite3'
import { writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

export function exportAllData(): string {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const words = db.prepare('SELECT * FROM words WHERE account_id = ? AND language = ?').all(accountId, language)
  const progress = db.prepare(`
    SELECT p.* FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
  `).all(accountId, language)
  const reviewLogs = db.prepare(`
    SELECT r.* FROM review_log r
    JOIN words w ON w.id = r.word_id
    WHERE w.account_id = ? AND w.language = ?
  `).all(accountId, language)
  const dailyStats = db
    .prepare('SELECT * FROM daily_stats WHERE account_id = ? AND language = ?')
    .all(accountId, language)
  const settings = db.prepare('SELECT key, value FROM account_settings WHERE account_id = ?').all(accountId)

  const exportPayload = {
    version: 2,
    accountId,
    language,
    exportedAt: new Date().toISOString(),
    words,
    progress,
    reviewLogs,
    dailyStats,
    settings
  }

  return JSON.stringify(exportPayload, null, 2)
}

export function importAllData(jsonString: string): { success: boolean; message: string; wordsCount?: number } {
  try {
    const data = JSON.parse(jsonString)
    if (!data.words || !Array.isArray(data.words)) {
      return { success: false, message: 'Invalid data format: missing words array.' }
    }

    const db = getDb()
    const { accountId, language } = getActiveScope()
    const insertWord = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, roots, related_words, is_custom, created_at)
      VALUES (@account_id, @language, @word, @phonetic, @part_of_speech, @meaning, @translation, @example, @level, @pack, @chapter, @roots, @related_words, @is_custom, @created_at)
      ON CONFLICT(account_id, language, word) DO UPDATE SET
        phonetic = excluded.phonetic,
        part_of_speech = excluded.part_of_speech,
        meaning = excluded.meaning,
        translation = excluded.translation,
        example = excluded.example,
        level = excluded.level
    `)

    const insertProgress = db.prepare(`
      INSERT INTO progress (word_id, status, repetitions, ease_factor, interval_days, due_date, lapses, first_seen, last_reviewed)
      VALUES (@word_id, @status, @repetitions, @ease_factor, @interval_days, @due_date, @lapses, @first_seen, @last_reviewed)
      ON CONFLICT(word_id) DO UPDATE SET
        status = excluded.status,
        repetitions = excluded.repetitions,
        ease_factor = excluded.ease_factor,
        interval_days = excluded.interval_days,
        due_date = excluded.due_date,
        lapses = excluded.lapses,
        last_reviewed = excluded.last_reviewed
    `)

    const findWordByName = db.prepare('SELECT id FROM words WHERE account_id = ? AND language = ? AND LOWER(word) = LOWER(?)')

    const tx = db.transaction(() => {
      const idRemap = new Map<number, number>()
      for (const w of data.words) {
        const cleanWord = language === 'en' ? String(w.word || '').trim().toLowerCase() : String(w.word || '').trim()
        if (!cleanWord) continue
        insertWord.run({
          account_id: accountId,
          language,
          word: cleanWord,
          phonetic: w.phonetic ?? '',
          part_of_speech: w.part_of_speech ?? 'noun',
          meaning: w.meaning ?? '',
          translation: w.translation ?? '',
          example: w.example ?? '',
          level: w.level ?? 'A1',
          pack: w.pack ?? 'Imported',
          chapter: w.chapter ?? '',
          roots: w.roots ?? '',
          related_words: w.related_words ?? '',
          is_custom: w.is_custom ?? 1,
          created_at: w.created_at ?? new Date().toISOString()
        })
        const row = findWordByName.get(accountId, language, cleanWord) as { id: number } | undefined
        if (row && w.id != null) {
          idRemap.set(Number(w.id), row.id)
        }
      }

      if (Array.isArray(data.progress)) {
        for (const p of data.progress) {
          try {
            const targetId = idRemap.get(Number(p.word_id))
            if (!targetId) continue
            insertProgress.run({ ...p, word_id: targetId })
          } catch {
            // Ignore non-matching word IDs
          }
        }
      }
    })

    tx()
    return { success: true, message: `Successfully imported ${data.words.length} words.`, wordsCount: data.words.length }
  } catch (err: any) {
    return { success: false, message: `Import error: ${err.message}` }
  }
}

export function importCsvData(csvText: string): { success: boolean; message: string; count?: number } {
  try {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0)
    if (lines.length === 0) return { success: false, message: 'CSV file is empty.' }

    const db = getDb()
    const { accountId, language } = getActiveScope()
    const insertWord = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, roots, related_words, is_custom)
      VALUES (@account_id, @language, @word, @phonetic, @part_of_speech, @meaning, @translation, @example, @level, @pack, @chapter, @roots, @related_words, 1)
      ON CONFLICT(account_id, language, word) DO UPDATE SET
        is_custom = 1,
        phonetic = CASE WHEN excluded.phonetic != '' THEN excluded.phonetic ELSE words.phonetic END,
        part_of_speech = CASE WHEN excluded.part_of_speech != '' THEN excluded.part_of_speech ELSE words.part_of_speech END,
        meaning = excluded.meaning,
        translation = CASE WHEN excluded.translation != '' THEN excluded.translation ELSE words.translation END,
        example = CASE WHEN excluded.example != '' THEN excluded.example ELSE words.example END,
        chapter = CASE WHEN excluded.chapter != '' THEN excluded.chapter ELSE words.chapter END,
        roots = CASE WHEN excluded.roots != '' THEN excluded.roots ELSE words.roots END,
        related_words = CASE WHEN excluded.related_words != '' THEN excluded.related_words ELSE words.related_words END
    `)

    let importedCount = 0
    const tx = db.transaction(() => {
      const firstParts = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase())
      const hasHeader = firstParts.includes('word') || firstParts.includes('meaning')
      const headerMap = new Map<string, number>()
      if (hasHeader) {
        firstParts.forEach((name, idx) => headerMap.set(name, idx))
      }

      const startIndex = hasHeader ? 1 : 0
      const pick = (parts: string[], name: string, fallbackIdx?: number) => {
        const idx = headerMap.has(name) ? headerMap.get(name)! : fallbackIdx
        return idx !== undefined ? (parts[idx] || '').trim() : ''
      }

      for (let i = startIndex; i < lines.length; i++) {
        const rawLine = lines[i]
        const parts = parseCsvLine(rawLine)
        if (parts.length < 2) continue

        const rawWord = pick(parts, 'word', 0)
        const word = language === 'en' ? rawWord.toLowerCase() : rawWord
        const meaning = pick(parts, 'meaning', 1)
        if (!word || !meaning) continue

        const example = pick(parts, 'example', hasHeader ? undefined : 2)
        const levelRaw = pick(parts, 'level', hasHeader ? undefined : 3).toUpperCase()
        const translation = pick(parts, 'translation', hasHeader ? undefined : 4)
        const phonetic = pick(parts, 'phonetic')
        const pos = pick(parts, 'part_of_speech') || 'noun'
        const roots = pick(parts, 'roots')
        const relatedWords = pick(parts, 'related_words')
        const chapter = pick(parts, 'chapter')
        const pack = pick(parts, 'pack') || 'CSV-Import'

        if (chapter) {
          db.prepare(
            'INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order) VALUES (?, ?, ?, \'\', \'\', 0)'
          ).run(accountId, language, chapter)
        }

        insertWord.run({
          account_id: accountId,
          language,
          word,
          phonetic,
          part_of_speech: pos,
          meaning,
          translation,
          example,
          level: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(levelRaw) ? levelRaw : 'A1',
          pack,
          chapter,
          roots,
          related_words: relatedWords
        })
        importedCount++
      }
    })

    tx()
    return { success: true, message: `Successfully imported ${importedCount} words from CSV.`, count: importedCount }
  } catch (err: any) {
    return { success: false, message: `CSV import error: ${err.message}` }
  }
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let cur = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === ',' && !inQuotes) {
      result.push(cur)
      cur = ''
    } else {
      cur += char
    }
  }
  result.push(cur)
  return result
}

function cleanTsvField(raw: string): string {
  return (raw || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function importTsvData(
  tsvString: string,
  options?: { chapter?: string; level?: string; pack?: string }
): { success: boolean; message: string; count?: number } {
  try {
    const db = getDb()
    const { accountId, language } = getActiveScope()
    const rawLines = tsvString
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0 && !l.trim().startsWith('#'))

    if (rawLines.length === 0) {
      return { success: false, message: 'No importable rows found in Anki/Quizlet file.' }
    }

    const chapterName = (options?.chapter || '').trim()
    const defaultLevel = (options?.level || 'B1').trim().toUpperCase()
    const packName = (options?.pack || 'Anki Import').trim()

    if (chapterName) {
      db.prepare(`
        INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
        VALUES (?, ?, ?, '', '', 0)
      `).run(accountId, language, chapterName)
    }

    const insertWord = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, is_custom)
      VALUES (@account_id, @language, @word, '', 'noun', @meaning, @translation, @example, @level, @pack, @chapter, 1)
      ON CONFLICT(account_id, language, word) DO UPDATE SET
        is_custom = 1,
        meaning = CASE WHEN excluded.meaning != '' THEN excluded.meaning ELSE words.meaning END,
        example = CASE WHEN excluded.example != '' THEN excluded.example ELSE words.example END,
        translation = CASE WHEN excluded.translation != '' THEN excluded.translation ELSE words.translation END,
        chapter = CASE WHEN excluded.chapter != '' THEN excluded.chapter ELSE words.chapter END
    `)

    let importedCount = 0
    const tx = db.transaction(() => {
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i]
        const delimiter = line.includes('\t') ? '\t' : ';'
        const cols = line.split(delimiter).map(cleanTsvField)
        if (cols.length < 2) continue

        if (i === 0 && /^(word|front|term)$/i.test(cols[0])) continue

        const rawWord = cols[0]
        const word = language === 'en' ? rawWord.toLowerCase() : rawWord
        const meaning = cols[1]
        if (!word || !meaning) continue

        const example = cols[2] || ''
        const candidateLevel = (cols[3] || '').toUpperCase()
        const level = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(candidateLevel) ? candidateLevel : defaultLevel
        const translation = cols[4] || ''

        insertWord.run({
          account_id: accountId,
          language,
          word,
          meaning,
          translation,
          example,
          level,
          pack: packName,
          chapter: chapterName
        })
        importedCount++
      }
    })

    tx()
    return {
      success: true,
      message: `Imported ${importedCount} flashcards cleanly${chapterName ? ` into "${chapterName}"` : ''}.`,
      count: importedCount
    }
  } catch (err: any) {
    return { success: false, message: `Anki/TSV import error: ${err.message}` }
  }
}

export async function importApkgData(
  base64Data: string,
  options?: { chapter?: string; level?: string; pack?: string }
): Promise<{ success: boolean; message: string; count?: number }> {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const defaultLevel = (options?.level || 'B1').toUpperCase()
  const chapterName = (options?.chapter || '').trim()
  const packName = (options?.pack || chapterName || 'Anki Import').trim()

  const tmpDbPath = join(tmpdir(), `lexilearn_apkg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.sqlite`)
  let ankiDb: Database.Database | null = null

  try {
    const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data
    const zip = await JSZip.loadAsync(Buffer.from(cleanB64, 'base64'))
    const sqliteEntry =
      zip.file('collection.anki21') ||
      zip.file('collection.anki2') ||
      Object.values(zip.files).find((f) => !f.dir && f.name.endsWith('.anki2'))

    if (!sqliteEntry) {
      return { success: false, message: 'No Anki collection database found inside .apkg archive.' }
    }

    const sqliteBytes = await sqliteEntry.async('nodebuffer')
    writeFileSync(tmpDbPath, sqliteBytes)
    ankiDb = new Database(tmpDbPath, { readonly: true })

    const notes = ankiDb.prepare('SELECT flds FROM notes').all() as Array<{ flds: string }>
    if (!notes || notes.length === 0) {
      return { success: false, message: 'The .apkg deck contains no flashcards.' }
    }

    if (chapterName) {
      db.prepare(`
        INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
        VALUES (?, ?, ?, '', ?, 0)
      `).run(accountId, language, chapterName, packName)
    }

    const insertWord = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, is_custom)
      VALUES (@account_id, @language, @word, '', 'noun', @meaning, @translation, @example, @level, @pack, @chapter, 1)
      ON CONFLICT(account_id, language, word) DO UPDATE SET
        meaning = CASE WHEN excluded.meaning != '' THEN excluded.meaning ELSE words.meaning END,
        example = CASE WHEN excluded.example != '' THEN excluded.example ELSE words.example END,
        translation = CASE WHEN excluded.translation != '' THEN excluded.translation ELSE words.translation END,
        chapter = CASE WHEN excluded.chapter != '' THEN excluded.chapter ELSE words.chapter END
    `)

    let importedCount = 0
    const tx = db.transaction(() => {
      for (const note of notes) {
        const fields = String(note.flds || '').split('\x1f').map(cleanTsvField)
        if (fields.length < 2) continue
        const rawWord = fields[0].slice(0, 120)
        const word = language === 'en' ? rawWord.toLowerCase() : rawWord
        const meaning = fields[1].slice(0, 500)
        if (!word || !meaning) continue

        insertWord.run({
          account_id: accountId,
          language,
          word,
          meaning,
          example: (fields[2] || '').slice(0, 500),
          translation: (fields[3] || '').slice(0, 200),
          level: defaultLevel,
          pack: packName,
          chapter: chapterName
        })
        importedCount++
      }
    })
    tx()

    return {
      success: true,
      message: `Imported ${importedCount} Anki flashcards from .apkg${chapterName ? ` into "${chapterName}"` : ''}.`,
      count: importedCount
    }
  } catch (err: any) {
    return { success: false, message: `Anki .apkg import failed: ${err?.message || 'Invalid archive'}` }
  } finally {
    try {
      ankiDb?.close()
    } catch {
      // Ignore close errors
    }
    try {
      unlinkSync(tmpDbPath)
    } catch {
      // Ignore temp cleanup
    }
  }
}

export function clearAllUserData(): { success: boolean; message: string } {
  const db = getDb()
  try {
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM tutor_messages').run()
      db.prepare('DELETE FROM tutor_sessions').run()
      db.prepare('DELETE FROM word_collections').run()
      db.prepare('DELETE FROM collections').run()
      db.prepare('DELETE FROM review_log').run()
      db.prepare('DELETE FROM progress').run()
      db.prepare('DELETE FROM words').run()
      db.prepare('DELETE FROM chapters').run()
      db.prepare('DELETE FROM daily_stats').run()
      db.prepare('DELETE FROM speed_match_scores').run()
      db.prepare('DELETE FROM user_stories').run()
      db.prepare('DELETE FROM rss_feeds').run()
      db.prepare('DELETE FROM study_plans').run()
      db.prepare('DELETE FROM custom_milestones').run()
      db.prepare('DELETE FROM etymology_roots').run()
      db.prepare('DELETE FROM visual_thoughts').run()
      db.prepare('DELETE FROM podcast_episodes').run()
    })
    tx()

    try {
      db.pragma('wal_checkpoint(TRUNCATE)')
    } catch {
      // Ignore checkpoint error
    }

    return {
      success: true,
      message: 'All vocabulary, chapters, roots, progress, and history cleared cleanly.'
    }
  } catch (err: any) {
    return { success: false, message: `Failed to clear data: ${err?.message || 'Unknown error'}` }
  }
}
