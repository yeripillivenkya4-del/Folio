import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getRandomDistractors } from '../database/repositories/wordRepo'
import { resolveLanguageOption } from '../../shared/languages'
import { QuizQuestion, Word } from '../../shared/types'

interface QuizOptions {
  mode: 'mcq' | 'typing' | 'listening' | 'context' | 'synonym' | 'mixed'
  count: number
  level?: string
  chapter?: string
  pack?: string
  source?: 'active' | 'chapters' | 'leeches' | 'starred' | 'mastered' | 'all'
}

export function generateQuiz(options: QuizOptions): QuizQuestion[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const langName = resolveLanguageOption(language).name
  const { mode = 'mixed', count = 5, level, chapter, pack, source = 'active' } = options

  // 1. Pick candidate words scoped by active account and learning language
  let sql = `
    SELECT w.*
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
  `
  const params: any[] = [accountId, language]

  if (level && level !== 'ALL') {
    sql += ` AND w.level = ?`
    params.push(level)
  }
  if (chapter && chapter !== 'ALL') {
    sql += ` AND TRIM(COALESCE(w.chapter, '')) = ?`
    params.push(chapter.trim())
  }
  if (pack && pack !== 'ALL') {
    sql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
    params.push(pack)
  }

  if (source === 'starred') {
    sql += ` AND w.is_favorite = 1`
  } else if (source === 'chapters') {
    sql += ` AND (TRIM(COALESCE(w.chapter, '')) != '' OR w.is_custom = 1)`
  } else if (source === 'leeches') {
    sql += ` AND (COALESCE(p.lapses, 0) >= 1 OR (COALESCE(p.repetitions, 0) > 0 AND COALESCE(p.ease_factor, 2.5) < 2.2))`
  } else if (source === 'mastered') {
    sql += ` AND p.status = 'mastered'`
  }

  if (source === 'leeches') {
    sql += ` ORDER BY COALESCE(p.lapses, 0) DESC, RANDOM() LIMIT ?`
  } else {
    sql += `
      ORDER BY
        CASE
          WHEN w.is_custom = 1 AND TRIM(COALESCE(w.chapter, '')) != '' THEN 0
          WHEN w.is_custom = 1 THEN 1
          WHEN p.word_id IS NOT NULL THEN 2
          ELSE 3
        END,
        CASE WHEN p.last_reviewed IS NULL THEN 0 ELSE 1 END,
        CASE WHEN p.last_reviewed IS NULL THEN w.id ELSE 0 END DESC,
        RANDOM()
      LIMIT ?
    `
  }
  params.push(count)

  const targets = db.prepare(sql).all(...params) as Word[]
  if (targets.length === 0) return []

  const questions: QuizQuestion[] = []
  const availableModes: Array<'mcq' | 'typing' | 'listening' | 'context' | 'synonym'> = [
    'mcq',
    'typing',
    'listening',
    'context',
    'synonym'
  ]

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]
    let qType: 'mcq' | 'typing' | 'listening' | 'context' | 'synonym'

    if (mode === 'mixed') {
      qType = availableModes[i % availableModes.length]
    } else {
      qType = mode
    }

    const safeWordRe = new RegExp(target.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')

    if (qType === 'mcq') {
      const distractors = getRandomDistractors(target.id, 3, level)
      const optionsList = [
        { id: target.id, text: target.meaning },
        ...distractors.map(d => ({ id: d.id, text: d.meaning }))
      ].sort(() => Math.random() - 0.5)

      questions.push({
        id: `q_${target.id}_${i}`,
        type: 'mcq',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        translation: target.translation,
        example: target.example,
        questionPrompt: `What is the meaning of "${target.word}"?`,
        options: optionsList,
        correctAnswerId: target.id,
        correctWord: target.word
      })
    } else if (qType === 'typing') {
      const maskedExample = target.example
        ? target.example.replace(safeWordRe, '_______')
        : undefined

      questions.push({
        id: `q_${target.id}_${i}`,
        type: 'typing',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        translation: target.translation,
        example: maskedExample,
        questionPrompt: `Type the ${langName} word that means: "${target.meaning}"`,
        correctWord: target.word
      })
    } else if (qType === 'listening') {
      questions.push({
        id: `q_${target.id}_${i}`,
        type: 'listening',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        translation: target.translation,
        example: target.example,
        questionPrompt: `Listen to the audio and spell the ${langName} word correctly:`,
        correctWord: target.word
      })
    } else if (qType === 'context') {
      const distractors = getRandomDistractors(target.id, 3, level)
      const optionsList = [
        { id: target.id, text: target.word },
        ...distractors.map((d) => ({ id: d.id, text: d.word }))
      ].sort(() => Math.random() - 0.5)
      const maskedExample = target.example
        ? target.example.replace(safeWordRe, '________')
        : target.meaning

      questions.push({
        id: `q_${target.id}_${i}`,
        type: 'context',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        translation: target.translation,
        example: maskedExample,
        questionPrompt: `Choose the word that completes the sentence: "${maskedExample}"`,
        options: optionsList,
        correctAnswerId: target.id,
        correctWord: target.word
      })
    } else if (qType === 'synonym') {
      const distractors = getRandomDistractors(target.id, 3, level)
      const optionsList = [
        { id: target.id, text: target.word },
        ...distractors.map((d) => ({ id: d.id, text: d.word }))
      ].sort(() => Math.random() - 0.5)
      const cue = target.related_words?.trim()
        ? `Definition: "${target.meaning}" · Related forms: ${target.related_words}`
        : `Which ${langName} word matches the meaning: "${target.meaning}"?`

      questions.push({
        id: `q_${target.id}_${i}`,
        type: 'synonym',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        translation: target.translation,
        example: target.example,
        questionPrompt: cue,
        options: optionsList,
        correctAnswerId: target.id,
        correctWord: target.word
      })
    }
  }

  return questions
}
