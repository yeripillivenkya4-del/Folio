import { getDb } from '../connection'
import { getActiveScope } from './accountRepo'
import { Word, PackSummary, CustomFolder, ChapterSummary, RootEntry } from '../../../shared/types'
import { decomposeEtymologyRoots, estimateCefrLevel } from '../../services/rootDecomposerService'
import { splitRootTokens } from '../../../shared/roots'

export function searchWords(query = '', level?: string, status?: string, pack?: string, chapter?: string): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanQ = `%${query.trim().toLowerCase()}%`

  let sql = `
    SELECT 
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = @accountId AND w.language = @language
      AND (
      w.word LIKE @cleanQ
      OR w.meaning LIKE @cleanQ
      OR w.translation LIKE @cleanQ
      OR COALESCE(w.chapter, '') LIKE @cleanQ
      OR COALESCE(w.roots, '') LIKE @cleanQ
    )
  `

  const params: Record<string, any> = { accountId, language, cleanQ }

  if (level && level !== 'ALL') {
    sql += ` AND w.level = @level`
    params.level = level
  }

  if (pack && pack !== 'ALL') {
    sql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = @pack`
    params.pack = pack
  }

  if (chapter && chapter !== 'ALL') {
    sql += ` AND TRIM(COALESCE(w.chapter, '')) = @chapter`
    params.chapter = chapter.trim()
  }

  if (status && status !== 'ALL') {
    if (status === 'starred' || status === 'favorite') {
      sql += ` AND w.is_favorite = 1`
    } else if (status === 'new') {
      sql += ` AND (p.status IS NULL OR p.status = 'new')`
    } else {
      sql += ` AND p.status = @status`
      params.status = status
    }
  }

  sql += ` ORDER BY w.id ASC`

  return db.prepare(sql).all(params) as Word[]
}

export function getWordById(id: number): Word | undefined {
  const db = getDb()
  const sql = `
    SELECT 
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.id = ?
  `
  return db.prepare(sql).get(id) as Word | undefined
}

export function getWordByText(wordText: string): Word | undefined {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const clean = (wordText || '').trim()
  if (!clean) return undefined
  const sql = `
    SELECT 
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ? AND LOWER(w.word) = LOWER(?)
  `
  return db.prepare(sql).get(accountId, language, clean) as Word | undefined
}

function resolvePackForChapter(
  db: ReturnType<typeof getDb>,
  accountId: number,
  language: string,
  chapterName: string,
  explicitPack?: string
): string {
  const cleanPack = (explicitPack || '').trim()
  if (cleanPack && cleanPack !== 'Custom' && cleanPack !== 'General') {
    return cleanPack
  }
  const cleanChapter = chapterName.trim()
  if (cleanChapter) {
    // Prefer the dominant pack already used by words in this chapter (e.g. 'Roots')
    const siblingRow = db
      .prepare(
        `SELECT TRIM(pack) as pack FROM words
         WHERE account_id = ? AND language = ? AND TRIM(chapter) = ?
           AND COALESCE(TRIM(pack), '') NOT IN ('', 'Custom', 'General')
         GROUP BY TRIM(pack)
         ORDER BY COUNT(*) DESC
         LIMIT 1`
      )
      .get(accountId, language, cleanChapter) as { pack?: string } | undefined
    const siblingPack = (siblingRow?.pack || '').trim()
    if (siblingPack) {
      return siblingPack
    }

    const chRow = db
      .prepare('SELECT book_name FROM chapters WHERE account_id = ? AND language = ? AND name = ?')
      .get(accountId, language, cleanChapter) as { book_name?: string } | undefined
    const bookName = (chRow?.book_name || '').trim()
    if (bookName && bookName !== 'Custom' && bookName !== 'General') {
      return bookName
    }
  }
  return cleanPack || 'Custom'
}

export function addWord(data: Partial<Word>): Word {
  const db = getDb()
  const scope = getActiveScope()
  const accountId = data.account_id ?? scope.accountId
  const language = (data.language || scope.language || 'en').trim().toLowerCase()
  const chapterName = (data.chapter || '').trim()
  if (chapterName) {
    db.prepare(`
      INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
      VALUES (?, ?, ?, '', '', 0)
    `).run(accountId, language, chapterName)
  }

  const resolvedPack = resolvePackForChapter(db, accountId, language, chapterName, data.pack)

  const rawWord = (data.word || '').trim()
  const wordName = language === 'en' ? rawWord.toLowerCase() : rawWord
  const existing = db
    .prepare('SELECT id FROM words WHERE account_id = ? AND language = ? AND LOWER(word) = LOWER(?)')
    .get(accountId, language, wordName) as
    | { id: number }
    | undefined

  if (existing) {
    db.prepare(`
      UPDATE words
      SET is_custom = 1,
          chapter = CASE WHEN @chapter != '' THEN @chapter ELSE chapter END,
          pack = CASE
            WHEN @explicit_pack != '' THEN @explicit_pack
            WHEN @chapter != '' AND COALESCE(pack, '') IN ('', 'Custom', 'General') THEN @resolved_pack
            ELSE pack
          END,
          phonetic = CASE WHEN @phonetic != '' THEN @phonetic ELSE phonetic END,
          part_of_speech = CASE WHEN @part_of_speech != '' THEN @part_of_speech ELSE part_of_speech END,
          meaning = CASE WHEN @meaning != '' THEN @meaning ELSE meaning END,
          translation = CASE WHEN @translation != '' THEN @translation ELSE translation END,
          example = CASE WHEN @example != '' THEN @example ELSE example END,
          level = CASE WHEN @level != '' THEN @level ELSE level END,
          roots = CASE WHEN @roots != '' THEN @roots ELSE roots END,
          related_words = CASE WHEN @related_words != '' THEN @related_words ELSE related_words END,
          mnemonic = CASE WHEN @mnemonic != '' THEN @mnemonic ELSE mnemonic END,
          morphemes = CASE WHEN @morphemes != '' THEN @morphemes ELSE morphemes END
      WHERE id = @id
    `).run({
      id: existing.id,
      chapter: chapterName,
      explicit_pack: (data.pack || '').trim(),
      resolved_pack: resolvedPack,
      phonetic: (data.phonetic || '').trim(),
      part_of_speech: (data.part_of_speech || '').trim(),
      meaning: (data.meaning || '').trim(),
      translation: (data.translation || '').trim(),
      example: (data.example || '').trim(),
      level: (data.level || '').trim(),
      roots: (data.roots || '').trim(),
      related_words: (data.related_words || '').trim(),
      mnemonic: (data.mnemonic || '').trim(),
      morphemes: (data.morphemes || '').trim()
    })
    return getWordById(existing.id)!
  }

  const insert = db.prepare(`
    INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, roots, related_words, mnemonic, morphemes, is_custom)
    VALUES (@account_id, @language, @word, @phonetic, @part_of_speech, @meaning, @translation, @example, @level, @pack, @chapter, @roots, @related_words, @mnemonic, @morphemes, 1)
  `)

  const result = insert.run({
    account_id: accountId,
    language,
    word: wordName,
    phonetic: data.phonetic || '',
    part_of_speech: data.part_of_speech || 'noun',
    meaning: data.meaning || '',
    translation: data.translation || '',
    example: data.example || '',
    level: data.level?.trim() || estimateCefrLevel(wordName),
    pack: resolvedPack,
    chapter: chapterName,
    roots: (data.roots || '').trim(),
    related_words: (data.related_words || '').trim(),
    mnemonic: (data.mnemonic || '').trim(),
    morphemes: (data.morphemes || '').trim()
  })

  return getWordById(Number(result.lastInsertRowid))!
}

export function updateWord(data: Partial<Word> & { id: number }): Word | undefined {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const chapterName = data.chapter !== undefined ? data.chapter.trim() : undefined
  if (chapterName) {
    db.prepare(`
      INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
      VALUES (?, ?, ?, '', '', 0)
    `).run(accountId, language, chapterName)
  }

  db.prepare(`
    UPDATE words
    SET word = COALESCE(@word, word),
        phonetic = COALESCE(@phonetic, phonetic),
        part_of_speech = COALESCE(@part_of_speech, part_of_speech),
        meaning = COALESCE(@meaning, meaning),
        translation = COALESCE(@translation, translation),
        example = COALESCE(@example, example),
        level = COALESCE(@level, level),
        pack = COALESCE(@pack, pack),
        chapter = COALESCE(@chapter, chapter),
        roots = COALESCE(@roots, roots),
        related_words = COALESCE(@related_words, related_words),
        mnemonic = COALESCE(@mnemonic, mnemonic),
        morphemes = COALESCE(@morphemes, morphemes)
    WHERE id = @id
  `).run({
    id: data.id,
    word: data.word !== undefined ? (language === 'en' ? data.word.trim().toLowerCase() : data.word.trim()) : undefined,
    phonetic: data.phonetic,
    part_of_speech: data.part_of_speech,
    meaning: data.meaning,
    translation: data.translation,
    example: data.example,
    level: data.level,
    pack:
      data.pack !== undefined
        ? resolvePackForChapter(db, accountId, language, chapterName || '', data.pack)
        : chapterName
          ? resolvePackForChapter(db, accountId, language, chapterName, undefined)
          : undefined,
    chapter: chapterName,
    roots: data.roots !== undefined ? data.roots.trim() : undefined,
    related_words: data.related_words !== undefined ? data.related_words.trim() : undefined,
    mnemonic: data.mnemonic !== undefined ? data.mnemonic.trim() : undefined,
    morphemes: data.morphemes !== undefined ? data.morphemes.trim() : undefined
  })

  return getWordById(data.id)
}

export function deleteWord(id: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM words WHERE id = ?').run(id)
  return res.changes > 0
}

export function getRandomDistractors(excludeWordId: number, count = 3, level?: string): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  let sql = 'SELECT * FROM words WHERE account_id = ? AND language = ? AND id != ?'
  const params: any[] = [accountId, language, excludeWordId]

  if (level && level !== 'ALL') {
    sql += ' AND level = ?'
    params.push(level)
  }

  sql += ' ORDER BY RANDOM() LIMIT ?'
  params.push(count)

  let rows = db.prepare(sql).all(...params) as Word[]
  if (rows.length < count) {
    rows = db
      .prepare('SELECT * FROM words WHERE account_id = ? AND language = ? AND id != ? ORDER BY RANDOM() LIMIT ?')
      .all(accountId, language, excludeWordId, count) as Word[]
  }
  return rows
}

export function toggleFavorite(id: number): boolean {
  const db = getDb()
  const word = db.prepare('SELECT is_favorite FROM words WHERE id = ?').get(id) as { is_favorite: number } | undefined
  if (!word) return false
  const newFav = word.is_favorite ? 0 : 1
  db.prepare('UPDATE words SET is_favorite = ? WHERE id = ?').run(newFav, id)
  return newFav === 1
}

export function saveWordNotes(id: number, notes: string): boolean {
  const db = getDb()
  const res = db.prepare('UPDATE words SET notes = ? WHERE id = ?').run(notes, id)
  return res.changes > 0
}

export function getSpeedMatchPairs(count = 6, level?: string, chapter?: string): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  let sql = 'SELECT id, word, meaning, level FROM words WHERE account_id = ? AND language = ?'
  const params: any[] = [accountId, language]
  if (level && level !== 'ALL') {
    sql += ' AND level = ?'
    params.push(level)
  }
  if (chapter && chapter !== 'ALL') {
    sql += ' AND TRIM(chapter) = ?'
    params.push(chapter.trim())
  }
  sql += ' ORDER BY RANDOM() LIMIT ?'
  params.push(count)

  let rows = db.prepare(sql).all(...params) as Word[]
  if (rows.length < count && (!chapter || chapter === 'ALL') && level && level !== 'ALL') {
    rows = db
      .prepare('SELECT id, word, meaning, level FROM words WHERE account_id = ? AND language = ? ORDER BY RANDOM() LIMIT ?')
      .all(accountId, language, count) as Word[]
  }
  return rows
}

export function saveSpeedMatchScore(score: number, pairsMatched: number, timeSeconds: number): void {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  db.prepare(`
    INSERT INTO speed_match_scores (account_id, language, score, pairs_matched, time_seconds)
    VALUES (?, ?, ?, ?, ?)
  `).run(accountId, language, score, pairsMatched, timeSeconds)
}

export function getTopSpeedMatchScores(limit = 5): any[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT * FROM speed_match_scores
    WHERE account_id = ? AND language = ?
    ORDER BY score DESC, time_seconds ASC
    LIMIT ?
  `).all(accountId, language, limit)
}

export function getPacksSummary(): PackSummary[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db.prepare(`
    SELECT
      COALESCE(NULLIF(w.pack, ''), 'General') as pack,
      COUNT(w.id) as totalWords,
      SUM(CASE WHEN p.status IS NOT NULL AND p.status != 'new' THEN 1 ELSE 0 END) as learnedWords,
      SUM(CASE WHEN p.status = 'mastered' THEN 1 ELSE 0 END) as masteredWords
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
    GROUP BY COALESCE(NULLIF(w.pack, ''), 'General')
    ORDER BY totalWords DESC
  `).all(accountId, language) as Array<{ pack: string; totalWords: number; learnedWords: number; masteredWords: number }>

  return rows.map((r) => ({
    pack: r.pack,
    label: r.pack.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    totalWords: r.totalWords,
    learnedWords: r.learnedWords || 0,
    masteredWords: r.masteredWords || 0
  }))
}

export function getWordsByPack(pack: string): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT
      w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
      AND COALESCE(NULLIF(w.pack, ''), 'General') = ?
    ORDER BY w.id ASC
  `).all(accountId, language, pack) as Word[]
}

export function getFolders(): CustomFolder[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT
      c.id,
      c.name,
      COALESCE(c.description, '') as description,
      c.created_at,
      COUNT(wc.word_id) as wordCount
    FROM collections c
    LEFT JOIN word_collections wc ON wc.collection_id = c.id
    WHERE c.account_id = ? AND c.language = ?
    GROUP BY c.id
    ORDER BY c.id DESC
  `).all(accountId, language) as CustomFolder[]
}

export function createFolder(name: string, description = ''): CustomFolder {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanName = name.trim()
  const res = db.prepare(`
    INSERT INTO collections (account_id, language, name, description) VALUES (?, ?, ?, ?)
  `).run(accountId, language, cleanName, description.trim())

  return db.prepare(`
    SELECT id, name, description, created_at, 0 as wordCount
    FROM collections WHERE id = ?
  `).get(Number(res.lastInsertRowid)) as CustomFolder
}

export function deleteFolder(folderId: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM collections WHERE id = ?').run(folderId)
  return res.changes > 0
}

export function addWordToFolder(folderId: number, wordId: number): boolean {
  const db = getDb()
  db.prepare(`
    INSERT OR IGNORE INTO word_collections (collection_id, word_id)
    VALUES (?, ?)
  `).run(folderId, wordId)
  return true
}

export function removeWordFromFolder(folderId: number, wordId: number): boolean {
  const db = getDb()
  const res = db.prepare(`
    DELETE FROM word_collections WHERE collection_id = ? AND word_id = ?
  `).run(folderId, wordId)
  return res.changes > 0
}

export function getFolderWords(folderId: number): Word[] {
  const db = getDb()
  return db.prepare(`
    SELECT
      w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses
    FROM words w
    INNER JOIN word_collections wc ON wc.word_id = w.id
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE wc.collection_id = ?
    ORDER BY wc.added_at DESC
  `).all(folderId) as Word[]
}

export function getWordFolders(wordId: number): number[] {
  const db = getDb()
  const rows = db.prepare(`
    SELECT collection_id FROM word_collections WHERE word_id = ?
  `).all(wordId) as Array<{ collection_id: number }>
  return rows.map((r) => r.collection_id)
}

export function getChapters(): ChapterSummary[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  // Ensure any chapter name existing on words is reflected in chapters table
  db.prepare(`
    INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
    SELECT DISTINCT account_id, language, TRIM(chapter), '', '', 0
    FROM words
    WHERE account_id = ? AND language = ?
      AND chapter IS NOT NULL AND TRIM(chapter) != ''
  `).run(accountId, language)

  return db.prepare(`
    SELECT
      c.id,
      c.name,
      COALESCE(c.subtitle, '') as subtitle,
      COALESCE(c.book_name, '') as book_name,
      c.sort_order,
      COUNT(w.id) as totalWords,
      SUM(CASE WHEN p.status IS NOT NULL AND p.status != 'new' THEN 1 ELSE 0 END) as learnedWords,
      SUM(CASE WHEN p.status = 'mastered' THEN 1 ELSE 0 END) as masteredWords
    FROM chapters c
    LEFT JOIN words w ON TRIM(w.chapter) = c.name AND w.account_id = c.account_id AND w.language = c.language
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE c.account_id = ? AND c.language = ?
    GROUP BY c.id
    ORDER BY c.sort_order ASC, c.id ASC
  `).all(accountId, language) as ChapterSummary[]
}

export function createChapter(
  name: string,
  subtitle = '',
  bookName = ''
): ChapterSummary {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanName = name.trim()
  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrd FROM chapters WHERE account_id = ? AND language = ?')
    .get(accountId, language) as { maxOrd: number }

  const res = db.prepare(`
    INSERT INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(accountId, language, cleanName, subtitle.trim(), bookName.trim(), (maxOrderRow?.maxOrd || 0) + 1)

  const id = Number(res.lastInsertRowid)
  return {
    id,
    name: cleanName,
    subtitle: subtitle.trim(),
    book_name: bookName.trim(),
    sort_order: (maxOrderRow?.maxOrd || 0) + 1,
    totalWords: 0,
    learnedWords: 0,
    masteredWords: 0
  }
}

export function updateChapter(
  chapterId: number,
  name: string,
  subtitle = '',
  bookName = ''
): ChapterSummary | undefined {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const existing = db.prepare('SELECT * FROM chapters WHERE id = ? AND account_id = ? AND language = ?').get(chapterId, accountId, language) as
    | { id: number; name: string; subtitle: string; book_name: string; sort_order: number }
    | undefined
  if (!existing) return undefined

  const cleanName = name.trim() || existing.name
  const cleanSubtitle = subtitle.trim()
  const cleanBook = bookName.trim() || existing.book_name

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE chapters SET name = ?, subtitle = ?, book_name = ? WHERE id = ?
    `).run(cleanName, cleanSubtitle, cleanBook, chapterId)
    if (cleanName !== existing.name) {
      db.prepare(`UPDATE words SET chapter = ? WHERE account_id = ? AND language = ? AND TRIM(chapter) = ?`).run(
        cleanName,
        accountId,
        language,
        existing.name
      )
    }
  })
  tx()

  const list = getChapters()
  return list.find((c) => c.id === chapterId)
}

export function deleteChapter(chapterId: number): boolean {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const row = db
    .prepare('SELECT name FROM chapters WHERE id = ? AND account_id = ? AND language = ?')
    .get(chapterId, accountId, language) as { name: string } | undefined
  if (!row) return false

  const tx = db.transaction(() => {
    db.prepare(`UPDATE words SET chapter = '' WHERE account_id = ? AND language = ? AND TRIM(chapter) = ?`).run(
      accountId,
      language,
      row.name
    )
    db.prepare(`DELETE FROM chapters WHERE id = ?`).run(chapterId)
  })
  tx()
  return true
}

export function getWordsByChapter(chapterName: string): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT
      w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ? AND TRIM(w.chapter) = ?
    ORDER BY w.id ASC
  `).all(accountId, language, chapterName.trim()) as Word[]
}

export function bulkAddWordsToChapter(
  chapterName: string,
  rawText: string,
  options?: { defaultLevel?: string; defaultPos?: string }
): { added: number; updated: number } {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanChapter = chapterName.trim()
  if (!cleanChapter || !rawText.trim()) return { added: 0, updated: 0 }

  db.prepare(`
    INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
    VALUES (?, ?, ?, '', '', 0)
  `).run(accountId, language, cleanChapter)

  const chRow = db
    .prepare('SELECT book_name FROM chapters WHERE account_id = ? AND language = ? AND name = ?')
    .get(accountId, language, cleanChapter) as
    | { book_name: string }
    | undefined
  const packName = chRow?.book_name || 'Custom'
  const defaultLevel = options?.defaultLevel && options.defaultLevel !== 'ALL' ? options.defaultLevel : 'B1'
  const defaultPos = options?.defaultPos || 'noun'

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  let added = 0
  let updated = 0

  const findExisting = db.prepare(
    'SELECT id FROM words WHERE account_id = ? AND language = ? AND LOWER(word) = LOWER(?)'
  )
  const updateExisting = db.prepare(`
    UPDATE words
    SET is_custom = 1,
        chapter = ?,
        phonetic = CASE WHEN ? != '' THEN ? ELSE phonetic END,
        roots = CASE WHEN ? != '' THEN ? ELSE roots END,
        meaning = CASE WHEN ? != '' THEN ? ELSE meaning END,
        example = CASE WHEN ? != '' THEN ? ELSE example END,
        related_words = CASE WHEN ? != '' THEN ? ELSE related_words END,
        translation = CASE WHEN ? != '' THEN ? ELSE translation END
    WHERE id = ?
  `)
  const insertNew = db.prepare(`
    INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, roots, related_words, is_custom)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `)

  const tx = db.transaction(() => {
    for (const line of lines) {
      // Support pipe-separated (`word | roots | meaning | example | related | level | pos | phonetic | translation`) or dash (`word - meaning`)
      let word = ''
      let roots = ''
      let meaning = ''
      let example = ''
      let related = ''
      let level = defaultLevel
      let pos = defaultPos
      let phonetic = ''
      let translation = ''

      if (line.includes('|')) {
        const parts = line.split('|').map((s) => s.trim())
        word = (parts[0] || '').toLowerCase()
        if (parts.length === 2) {
          meaning = parts[1]
        } else {
          roots = parts[1] || ''
          meaning = parts[2] || ''
          example = parts[3] || ''
          related = parts[4] || ''
          if (parts[5]) level = parts[5].toUpperCase()
          if (parts[6]) pos = parts[6].toLowerCase()
          if (parts[7]) phonetic = parts[7]
          if (parts[8]) translation = parts[8]
        }
      } else if (line.includes(' - ')) {
        const idx = line.indexOf(' - ')
        word = line.slice(0, idx).trim().toLowerCase()
        meaning = line.slice(idx + 3).trim()
      } else if (line.includes(',')) {
        const parts = line.split(',').map((s) => s.trim())
        word = (parts[0] || '').toLowerCase()
        meaning = parts.slice(1).join(', ')
      }

      if (!word || !meaning) continue

      const existing = findExisting.get(accountId, language, word) as { id: number } | undefined
      if (existing) {
        updateExisting.run(
          cleanChapter,
          phonetic,
          phonetic,
          roots,
          roots,
          meaning,
          meaning,
          example,
          example,
          related,
          related,
          translation,
          translation,
          existing.id
        )
        updated++
      } else {
        insertNew.run(
          accountId,
          language,
          language === 'en' ? word.toLowerCase() : word,
          phonetic,
          pos,
          meaning,
          translation,
          example,
          level,
          packName,
          cleanChapter,
          roots,
          related
        )
        added++
      }
    }
  })

  tx()
  return { added, updated }
}

export function getEtymologyRoots(chapterFilter?: string): RootEntry[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  let sql = `
    SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
      AND w.roots IS NOT NULL AND TRIM(w.roots) != ''
  `
  const params: any[] = [accountId, language]
  if (chapterFilter && chapterFilter !== 'ALL') {
    sql += ` AND TRIM(w.chapter) = ?`
    params.push(chapterFilter.trim())
  }
  sql += ` ORDER BY w.word ASC`

  const wordsWithRoots = db.prepare(sql).all(...params) as Word[]

  const rootMap = new Map<string, { root: string; meaning: string; words: Word[] }>()
  const rootWordIds = new Map<string, Set<number>>()

  for (const w of wordsWithRoots) {
    const tokens = (w.roots || '')
      .split(/[;,](?![^(]*\))/)
      .map((t) => t.trim())
      .filter(Boolean)

    for (const token of tokens) {
      // Parse patterns like "mis (hate)" or "misein: hate" or "ego"
      let rootName = token
      let rootMeaning = ''

      const parenMatch = /^([^(]+)\(([^)]+)\)$/.exec(token)
      if (parenMatch) {
        rootName = parenMatch[1].trim()
        rootMeaning = parenMatch[2].trim()
      } else if (token.includes(':')) {
        const [r, m] = token.split(':')
        rootName = r.trim()
        rootMeaning = (m || '').trim()
      } else if (token.includes('=')) {
        const [r, m] = token.split('=')
        rootName = r.trim()
        rootMeaning = (m || '').trim()
      }

      const key = rootName.toLowerCase()
      if (!key || /^[:=\d\W]+$/.test(key)) continue
      if (!rootMap.has(key)) {
        rootMap.set(key, { root: rootName, meaning: rootMeaning, words: [] })
        rootWordIds.set(key, new Set())
      }
      const entry = rootMap.get(key)!
      const idSet = rootWordIds.get(key)!
      if (!entry.meaning && rootMeaning) {
        entry.meaning = rootMeaning
      }
      if (!idSet.has(w.id)) {
        idSet.add(w.id)
        entry.words.push(w)
      }
    }
  }

  // Also include standalone roots saved without attached words
  let standaloneSql = `
    SELECT root_name, root_meaning
    FROM etymology_roots
    WHERE account_id = ? AND language = ?
  `
  const standaloneParams: any[] = [accountId, language]
  if (chapterFilter && chapterFilter !== 'ALL') {
    standaloneSql += ` AND TRIM(chapter) = ?`
    standaloneParams.push(chapterFilter.trim())
  }
  const standaloneRows = db.prepare(standaloneSql).all(...standaloneParams) as Array<{
    root_name: string
    root_meaning: string
  }>
  for (const sr of standaloneRows) {
    const rName = (sr.root_name || '').trim()
    const key = rName.toLowerCase()
    if (!key) continue
    if (!rootMap.has(key)) {
      rootMap.set(key, { root: rName, meaning: (sr.root_meaning || '').trim(), words: [] })
    } else if (!rootMap.get(key)!.meaning && sr.root_meaning) {
      rootMap.get(key)!.meaning = sr.root_meaning.trim()
    }
  }

  return Array.from(rootMap.values()).sort((a, b) => b.words.length - a.words.length)
}

export function addRootToChapter(
  chapterName: string,
  rootName: string,
  rootMeaning: string,
  origin?: string,
  words?: string[]
): { updated: number; added: number } {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanCh = (chapterName || '').trim()
  const cleanRoot = (rootName || '').trim()
  const cleanMeaning = (rootMeaning || '').trim()
  if (!cleanRoot) return { updated: 0, added: 0 }

  if (cleanCh) {
    db.prepare(`
      INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
      VALUES (?, ?, ?, '', '', 0)
    `).run(accountId, language, cleanCh)
  }

  const rootToken = cleanMeaning ? `${cleanRoot} (${cleanMeaning})` : cleanRoot
  const wordList = Array.isArray(words) ? words.map((w) => w.trim()).filter(Boolean) : []

  // Persist standalone root record so root-only saves (0 words) are preserved
  db.prepare(`
    INSERT INTO etymology_roots (account_id, language, root_name, root_meaning, origin, chapter)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id, language, root_name, chapter) DO UPDATE SET
      root_meaning = CASE WHEN excluded.root_meaning != '' THEN excluded.root_meaning ELSE etymology_roots.root_meaning END,
      origin = excluded.origin
  `).run(accountId, language, cleanRoot, cleanMeaning, (origin || 'Greek').trim(), cleanCh || 'Vocabulary Roots')

  let updated = 0
  let added = 0

  const tx = db.transaction(() => {
    const selectWordStmt = db.prepare(
      'SELECT id, roots, chapter FROM words WHERE account_id = ? AND language = ? AND LOWER(word) = LOWER(?)'
    )
    const updateWordStmt = db.prepare(
      "UPDATE words SET roots = ?, chapter = CASE WHEN ? != '' THEN ? WHEN chapter IS NULL OR chapter = '' THEN ? ELSE chapter END WHERE id = ?"
    )
    const insertWordStmt = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, chapter, roots, is_custom)
      VALUES (?, ?, ?, '', 'noun', ?, '', '', 'B2', 'Roots', ?, ?, 1)
    `)

    for (const w of wordList) {
      const existing = selectWordStmt.get(accountId, language, w) as
        | { id: number; roots?: string; chapter?: string }
        | undefined

      if (existing) {
        const curRoots = (existing.roots || '').trim()
        let newRoots = curRoots
        if (!curRoots) {
          newRoots = rootToken
        } else if (!curRoots.toLowerCase().includes(cleanRoot.toLowerCase())) {
          newRoots = `${curRoots}; ${rootToken}`
        } else if (cleanMeaning && !curRoots.includes(`(${cleanMeaning})`)) {
          const tokens = splitRootTokens(curRoots)
          const updatedTokens = tokens.map((t) => {
            const bare = t.replace(/\s*\([^)]*\)/, '').trim().toLowerCase()
            return bare === cleanRoot.toLowerCase() ? rootToken : t
          })
          newRoots = updatedTokens.join('; ')
        }

        updateWordStmt.run(newRoots, cleanCh, cleanCh, cleanCh || 'Vocabulary Roots', existing.id)
        updated++
      } else {
        insertWordStmt.run(
          accountId,
          language,
          language === 'en' ? w.toLowerCase() : w,
          `Word derived from root ${cleanRoot}${cleanMeaning ? ' (' + cleanMeaning + ')' : ''}`,
          cleanCh || 'Vocabulary Roots',
          rootToken
        )
        added++
      }
    }
  })

  tx()
  return { updated, added }
}

export async function autoDetectRootsForChapter(
  chapterName?: string
): Promise<{ scanned: number; enriched: number; detectedRoots: string[] }> {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanCh = (chapterName || '').trim()

  let sql = 'SELECT id, word, roots FROM words WHERE account_id = ? AND language = ?'
  const params: any[] = [accountId, language]
  if (cleanCh && cleanCh !== 'ALL') {
    sql += ' AND TRIM(chapter) = ?'
    params.push(cleanCh)
  }

  const rows = db.prepare(sql).all(...params) as Array<{ id: number; word: string; roots?: string }>
  let enriched = 0
  const detectedSet = new Set<string>()

  const updates: Array<{ id: number; newRoots: string }> = []
  const BATCH_SIZE = 6

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE)
    const results = await Promise.all(
      batch.map(async (row) => ({
        row,
        decomp: await decomposeEtymologyRoots(row.word)
      }))
    )

    for (const { row, decomp } of results) {
      if (decomp.rootsString) {
        for (const c of decomp.components) {
          detectedSet.add(`${c.root}${c.meaning ? ` (${c.meaning})` : ''}`)
        }
        const curRoots = (row.roots || '').trim()
        if (!curRoots) {
          updates.push({ id: row.id, newRoots: decomp.rootsString })
          enriched++
        } else {
          const existingTokens = curRoots.toLowerCase()
          const newTokens: string[] = []
          for (const c of decomp.components) {
            if (!existingTokens.includes(c.root.toLowerCase())) {
              newTokens.push(`${c.root}${c.meaning ? ` (${c.meaning})` : ''}`)
            }
          }
          if (newTokens.length > 0) {
            updates.push({ id: row.id, newRoots: `${curRoots}; ${newTokens.join('; ')}` })
            enriched++
          }
        }
      }
    }
  }

  if (updates.length > 0) {
    const updateStmt = db.prepare('UPDATE words SET roots = ? WHERE id = ?')
    const tx = db.transaction(() => {
      for (const u of updates) {
        updateStmt.run(u.newRoots, u.id)
      }
    })
    tx()
  }

  return { scanned: rows.length, enriched, detectedRoots: Array.from(detectedSet) }
}

export function getLeechWords(minLapses = 2, maxEase = 2.1): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const lapsesThreshold = Math.max(1, Math.round(minLapses))
  const easeThreshold = Math.max(1.3, Math.min(2.5, maxEase))

  return db.prepare(`
    SELECT
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    INNER JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = @accountId AND w.language = @language
      AND (
        COALESCE(p.lapses, 0) >= @lapsesThreshold
        OR (COALESCE(p.repetitions, 0) > 0 AND COALESCE(p.ease_factor, 2.5) <= @easeThreshold)
      )
    ORDER BY COALESCE(p.lapses, 0) DESC, COALESCE(p.ease_factor, 2.5) ASC
  `).all({ accountId, language, lapsesThreshold, easeThreshold }) as Word[]
}

export function rescueWord(wordId: number): boolean {
  const db = getDb()
  const res = db.prepare(`
    UPDATE progress
    SET lapses = 0,
        ease_factor = CASE WHEN COALESCE(ease_factor, 2.5) < 2.35 THEN 2.35 ELSE ease_factor END
    WHERE word_id = ?
  `).run(wordId)
  return res.changes > 0
}

export function renameFolder(folderId: number, name: string, description = ''): CustomFolder | undefined {
  const db = getDb()
  const cleanName = name.trim()
  if (!cleanName) return undefined
  db.prepare('UPDATE collections SET name = ?, description = ? WHERE id = ?').run(
    cleanName,
    description.trim(),
    folderId
  )
  return db.prepare(`
    SELECT c.id, c.name, COALESCE(c.description, '') as description, c.created_at, COUNT(wc.word_id) as wordCount
    FROM collections c
    LEFT JOIN word_collections wc ON wc.collection_id = c.id
    WHERE c.id = ?
    GROUP BY c.id
  `).get(folderId) as CustomFolder | undefined
}

export function bulkActionWords(
  wordIds: number[],
  action: { type: 'star' | 'unstar' | 'assign-chapter' | 'add-folder' | 'delete'; value?: string | number }
): number {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanIds = Array.from(new Set(wordIds.filter((id) => Number.isInteger(id) && id > 0)))
  if (cleanIds.length === 0) return 0

  let affected = 0
  const tx = db.transaction(() => {
    if (action.type === 'assign-chapter') {
      const ch = String(action.value || '').trim()
      if (ch) {
        db.prepare(`
          INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
          VALUES (?, ?, ?, '', '', 0)
        `).run(accountId, language, ch)
      }
      const stmt = db.prepare('UPDATE words SET chapter = ? WHERE id = ? AND account_id = ? AND language = ?')
      for (const id of cleanIds) affected += stmt.run(ch, id, accountId, language).changes
    } else if (action.type === 'star' || action.type === 'unstar') {
      const flag = action.type === 'star' ? 1 : 0
      const stmt = db.prepare('UPDATE words SET is_favorite = ? WHERE id = ?')
      for (const id of cleanIds) affected += stmt.run(flag, id).changes
    } else if (action.type === 'add-folder') {
      const folderId = Number(action.value)
      if (!folderId) return
      const stmt = db.prepare('INSERT OR IGNORE INTO word_collections (collection_id, word_id) VALUES (?, ?)')
      for (const id of cleanIds) affected += stmt.run(folderId, id).changes
    } else if (action.type === 'delete') {
      const stmt = db.prepare('DELETE FROM words WHERE id = ?')
      for (const id of cleanIds) affected += stmt.run(id).changes
    }
  })
  tx()
  return affected
}

function stripRootTokenFromList(rootsStr: string, targetRootBare: string): string {
  const tokens = splitRootTokens(rootsStr)

  const remaining = tokens.filter((token) => {
    const bare = token.replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim().toLowerCase()
    if (!bare) return false
    return bare !== targetRootBare
  })

  return remaining.join('; ')
}

export function unlinkWordFromRoot(wordId: number, rootName: string): boolean {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const targetBare = (rootName || '').replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim().toLowerCase()
  if (!targetBare) return false

  const row = db
    .prepare('SELECT id, roots FROM words WHERE id = ? AND account_id = ? AND language = ?')
    .get(wordId, accountId, language) as { id: number; roots?: string } | undefined

  if (!row) return false
  const nextRoots = stripRootTokenFromList(row.roots || '', targetBare)
  const info = db
    .prepare('UPDATE words SET roots = ? WHERE id = ? AND account_id = ? AND language = ?')
    .run(nextRoots, wordId, accountId, language)

  return info.changes > 0
}

export function deleteRoot(
  rootName: string,
  mode: 'unlink' | 'delete_words' = 'unlink',
  chapterFilter?: string
): { affectedWords: number; deletedWords: number } {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const targetBare = (rootName || '').replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim().toLowerCase()

  let sql = `
    SELECT id, roots
    FROM words
    WHERE account_id = ? AND language = ?
      AND roots IS NOT NULL AND TRIM(roots) != ''
  `
  const params: any[] = [accountId, language]
  if (chapterFilter && chapterFilter !== 'ALL') {
    sql += ` AND TRIM(chapter) = ?`
    params.push(chapterFilter.trim())
  }

  const candidates = db.prepare(sql).all(...params) as Array<{ id: number; roots: string }>
  const matching = candidates.filter((row) => {
    const tokens = splitRootTokens(row.roots)
      .map((t) => t.replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim().toLowerCase())
    return tokens.includes(targetBare)
  })

  // Remove standalone root record if present
  if (chapterFilter && chapterFilter !== 'ALL') {
    db.prepare(
      `DELETE FROM etymology_roots WHERE account_id = ? AND language = ? AND LOWER(TRIM(root_name)) = ? AND TRIM(chapter) = ?`
    ).run(accountId, language, targetBare, chapterFilter.trim())
  } else {
    db.prepare(
      `DELETE FROM etymology_roots WHERE account_id = ? AND language = ? AND LOWER(TRIM(root_name)) = ?`
    ).run(accountId, language, targetBare)
  }

  if (matching.length === 0) return { affectedWords: 0, deletedWords: 0 }

  let affectedWords = 0
  let deletedWords = 0

  const tx = db.transaction(() => {
    if (mode === 'delete_words') {
      const delStmt = db.prepare('DELETE FROM words WHERE id = ? AND account_id = ? AND language = ?')
      for (const row of matching) {
        const res = delStmt.run(row.id, accountId, language)
        deletedWords += res.changes
      }
      affectedWords = deletedWords
    } else {
      const updStmt = db.prepare('UPDATE words SET roots = ? WHERE id = ? AND account_id = ? AND language = ?')
      for (const row of matching) {
        const nextRoots = stripRootTokenFromList(row.roots || '', targetBare)
        const res = updStmt.run(nextRoots, row.id, accountId, language)
        affectedWords += res.changes
      }
    }
  })

  tx()
  return { affectedWords, deletedWords }
}
