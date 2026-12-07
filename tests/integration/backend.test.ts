import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import Database from 'better-sqlite3'
import { join } from 'path'
import { unlinkSync, existsSync } from 'fs'

import { runMigrations } from '../../src/main/database/migrations'
import { seedIfEmpty } from '../../src/main/database/seed'
import { initDatabase, closeDatabase, getDb } from '../../src/main/database/connection'
import * as wordRepo from '../../src/main/database/repositories/wordRepo'
import * as statsRepo from '../../src/main/database/repositories/statsRepo'
import * as settingsRepo from '../../src/main/database/repositories/settingsRepo'
import * as accountRepo from '../../src/main/database/repositories/accountRepo'
import { getTodayNewWords, getDueReviews, getCustomDrillWords } from '../../src/main/services/dailyWordService'
import { generateLiveTopicPack } from '../../src/main/services/topicPackService'
import { calculateNext, statusFor } from '../../src/main/services/srsService'
import { generateQuiz } from '../../src/main/services/quizService'
import {
  generateContextStory,
  fetchOnlineArticle,
  saveUserStory,
  getUserStories,
  deleteUserStory
} from '../../src/main/services/storyService'
import { lookupWord, resolveLanguageCode, translateToNativeLanguage } from '../../src/main/services/dictionaryService'
import { exportAllData, importAllData, importCsvData, importTsvData, clearAllUserData } from '../../src/main/services/importExportService'
import { fetchWordConstellation } from '../../src/main/services/wordGraphService'
import {
  fetchArticleFromUrl,
  addRssFeed,
  getRssFeeds,
  deleteRssFeed,
  fetchRssFeedItems
} from '../../src/main/services/webReaderService'
import { mineCollocationsAndExamples } from '../../src/main/services/collocationService'
import { scanTextForVocabulary } from '../../src/main/services/bookScannerService'
import { extractClipboardCaptureCandidate } from '../../src/main/shortcuts'
import { analyzeWordGrammar } from '../../src/main/services/grammarService'
import {
  listTutorSessions,
  createTutorSession,
  sendTutorMessage,
  deleteTutorSession
} from '../../src/main/services/tutorService'

describe('LexiLearn Full Backend & Database Integration', () => {
  const fixtureWordIds: number[] = []

  beforeAll(() => {
    initDatabase()
    runMigrations()
    seedIfEmpty()

    const db = getDb()
    const preSeededStatic = db.prepare('SELECT COUNT(*) as cnt FROM words WHERE COALESCE(is_custom, 0) = 0').get() as { cnt: number }
    expect(preSeededStatic.cnt).toBe(0)

    const fixtures = [
      { word: 'apple', meaning: 'A crisp round fruit.', example: 'I eat an apple every morning.', level: 'A1', pack: 'fixture-basic' },
      { word: 'morning', meaning: 'The early part of the day.', example: 'Morning study builds strong memory.', level: 'A1', pack: 'fixture-basic' },
      { word: 'happy', meaning: 'Feeling pleasure and contentment.', example: 'She felt happy after solving it.', level: 'A1', pack: 'fixture-basic' },
      { word: 'book', meaning: 'A written or printed work.', example: 'He read a book before sleep.', level: 'A1', pack: 'fixture-basic' },
      { word: 'resilient', meaning: 'Able to recover quickly from difficulties.', example: 'A resilient mindset helps learners persist.', level: 'B1', pack: 'fixture-basic' },
      { word: 'family', meaning: 'A group of parents and children.', example: 'Family meals bring everyone together.', level: 'A1', pack: 'fixture-basic' },
      { word: 'smile', meaning: 'A pleased or welcoming expression.', example: 'Her warm smile reassured the team.', level: 'A1', pack: 'fixture-basic' },
      { word: 'latency', meaning: 'Delay before a transfer of data begins.', example: 'Low latency makes live audio feel instant.', level: 'B2', pack: 'tech-vocabulary' },
      { word: 'delegate', meaning: 'To entrust a task to another person.', example: 'Managers delegate routine steps clearly.', level: 'B2', pack: 'business-english' },
      { word: 'leverage', meaning: 'To use something to maximum advantage.', example: 'Teams leverage metrics during planning.', level: 'B2', pack: 'business-english' },
      { word: 'misanthrope', meaning: 'A person who dislikes humankind.', example: 'The hermit behaved like a misanthrope.', level: 'B2', pack: 'fixture-roots', chapter: 'Fixture Root Chapter', roots: 'misein (hate), anthropos (mankind)' },
      { word: 'misogynist', meaning: 'A person prejudiced against women.', example: 'Critics condemned the misogynist tone.', level: 'B2', pack: 'fixture-roots', chapter: 'Fixture Root Chapter', roots: 'misein (hate), gyne (woman)' },
      { word: 'misogamist', meaning: 'A person who dislikes marriage.', example: 'The character declared himself a misogamist.', level: 'B2', pack: 'fixture-roots', chapter: 'Fixture Root Chapter', roots: 'misein (hate), gamos (marriage)' }
    ]

    for (const f of fixtures) {
      const inserted = wordRepo.addWord(f)
      fixtureWordIds.push(inserted.id)
    }
  })

  afterAll(() => {
    const db = getDb()
    for (const id of fixtureWordIds) {
      wordRepo.deleteWord(id)
    }
    db.prepare(`DELETE FROM chapters WHERE name = 'Fixture Root Chapter'`).run()
    closeDatabase()
  })

  it('1. App starts with zero hardcoded static packs and loads dynamic user vocabulary', () => {
    const db = getDb()
    const staticCount = db.prepare('SELECT COUNT(*) as cnt FROM words WHERE COALESCE(is_custom, 0) = 0').get() as { cnt: number }
    expect(staticCount.cnt).toBe(0)
    const count = db.prepare('SELECT COUNT(*) as cnt FROM words').get() as { cnt: number }
    expect(count.cnt).toBeGreaterThanOrEqual(10)
  })

  it('2. Word repository supports search, add, update, and delete', () => {
    // Add custom word
    const newWord = wordRepo.addWord({
      word: 'quintessential',
      phonetic: '/ˌkwɪn.tɪˈsen.ʃəl/',
      part_of_speech: 'adjective',
      meaning: 'Representing the most perfect or typical example of a quality.',
      translation: 'ఉత్తమ ఉదాహరణ',
      example: 'It was the quintessential summer morning.',
      level: 'B2'
    })
    expect(newWord).toBeDefined()
    expect(newWord.word).toBe('quintessential')

    // Search
    const searchRes = wordRepo.searchWords('quintessential')
    expect(searchRes.length).toBeGreaterThan(0)
    expect(searchRes[0].word).toBe('quintessential')

    // Update
    const updated = wordRepo.updateWord({
      id: newWord.id,
      translation: 'పరమోత్కృష్టమైన'
    })
    expect(updated?.translation).toBe('పరమోత్కృష్టమైన')

    // Delete
    const deleted = wordRepo.deleteWord(newWord.id)
    expect(deleted).toBe(true)
  })

  it('3. Daily words service selects today batch and registers progress', () => {
    const todayWords = getTodayNewWords(5)
    expect(todayWords.length).toBe(5)
    expect(todayWords[0].status).toBe('learning')
    expect(todayWords[0].due_date).toBeDefined()
  })

  it('4. Spaced repetition calculates intervals and updates stats', () => {
    const db = getDb()
    const firstWord = db.prepare('SELECT id FROM words LIMIT 1').get() as { id: number }
    
    // Simulate reviewing word with quality 4 (Good)
    const next = calculateNext(
      { repetitions: 0, easeFactor: 2.5, intervalDays: 0 },
      4
    )
    expect(next.repetitions).toBe(1)
    expect(next.intervalDays).toBe(1)

    // Repeat review with quality 5 (Easy)
    const secondNext = calculateNext(
      { repetitions: next.repetitions, easeFactor: next.easeFactor, intervalDays: next.intervalDays },
      5
    )
    expect(secondNext.repetitions).toBe(2)
    expect(secondNext.intervalDays).toBe(3)
  })

  it('5. Quiz generator builds MCQ, Typing, and Listening questions', () => {
    // MCQ
    const mcqQuestions = generateQuiz({ mode: 'mcq', count: 3 })
    expect(mcqQuestions.length).toBe(3)
    expect(mcqQuestions[0].type).toBe('mcq')
    expect(mcqQuestions[0].options?.length).toBe(4)

    // Typing
    const typingQuestions = generateQuiz({ mode: 'typing', count: 2 })
    expect(typingQuestions.length).toBe(2)
    expect(typingQuestions[0].type).toBe('typing')
    expect(typingQuestions[0].correctWord).toBeDefined()

    // Listening
    const listeningQuestions = generateQuiz({ mode: 'listening', count: 2 })
    expect(listeningQuestions.length).toBe(2)
    expect(listeningQuestions[0].type).toBe('listening')
  })

  it('6. Live Free Dictionary API lookup fetches real online definition', async () => {
    const result = await lookupWord('resilient')
    expect(result).toBeDefined()
    if (result) {
      expect(result.word.toLowerCase()).toBe('resilient')
      expect(result.meaning).toBeDefined()
      expect(result.meaning.length).toBeGreaterThan(0)
    }
  })

  it('7. JSON Export and Import restores dataset successfully', () => {
    const exportedJson = exportAllData()
    expect(exportedJson).toContain('"words"')
    expect(exportedJson).toContain('"progress"')

    const importRes = importAllData(exportedJson)
    expect(importRes.success).toBe(true)
    expect(importRes.wordsCount).toBeGreaterThan(0)
  })

  it('8. Stats overview and streak tracking computes accurately', () => {
    const overview = statsRepo.getOverview()
    expect(overview.totalWords).toBeGreaterThan(0)
    expect(overview.streakDays).toBeGreaterThanOrEqual(0)

    const dist = statsRepo.getStatusDistribution()
    expect(dist.length).toBe(4)
  })

  it('9. Word favorite starring and filtering works in database', () => {
    const db = getDb()
    const word = db.prepare('SELECT id FROM words LIMIT 1').get() as { id: number }
    const isFav = wordRepo.toggleFavorite(word.id)
    expect(typeof isFav).toBe('boolean')

    const starred = wordRepo.searchWords('', 'ALL', 'starred')
    expect(starred.some(w => w.id === word.id)).toBe(isFav)
  })

  it('10. CSV bulk vocabulary import parses and inserts records', () => {
    const sampleCsv = `word,meaning,example,level,translation
serendipity,Finding valuable things unexpectedly,It was pure serendipity.,B2,ఆకస్మిక అదృష్టం
ephemeral,Lasting for a very short time,Fame in social media is ephemeral.,B2,క్షణికమైన`

    const res = importCsvData(sampleCsv)
    expect(res.success).toBe(true)
    expect(res.count).toBe(2)

    const searchRes = wordRepo.searchWords('serendipity')
    expect(searchRes.length).toBeGreaterThan(0)
    expect(searchRes[0].word).toBe('serendipity')
  })

  it('11. Gamification XP, levels, and achievements compute dynamically', () => {
    const overview = statsRepo.getOverview()
    expect(overview.xp).toBeGreaterThanOrEqual(0)
    expect(overview.level).toBeGreaterThanOrEqual(1)
    expect(overview.levelTitle).toBeDefined()

    const achievements = statsRepo.getAchievements()
    expect(achievements.length).toBeGreaterThanOrEqual(8)
    expect(achievements[0].title).toBe('First Step')
  })

  it('12. Personal mnemonic notes save and persist per word', () => {
    const db = getDb()
    const word = db.prepare('SELECT id FROM words LIMIT 1').get() as { id: number }
    const success = wordRepo.saveWordNotes(word.id, 'Remember teacher story')
    expect(success).toBe(true)

    const updated = wordRepo.getWordById(word.id)
    expect(updated?.notes).toBe('Remember teacher story')
  })

  it('13. Speed match game generates pairs and persists high scores', () => {
    const pairs = wordRepo.getSpeedMatchPairs(4)
    expect(pairs.length).toBeGreaterThanOrEqual(2)

    wordRepo.saveSpeedMatchScore(450, 4, 30)
    const top = wordRepo.getTopSpeedMatchScores(5)
    expect(top.length).toBeGreaterThan(0)
    expect(top[0].score).toBeGreaterThanOrEqual(450)
  })

  it('14. Context stories build clean deck passages with zero hardcoded narrative templates', async () => {
    const story = await generateContextStory({ level: 'ALL', count: 5, mode: 'examples' })
    expect(story.title.length).toBeGreaterThan(3)
    expect(story.sourceType).toBe('examples')
    expect(story.paragraphs.length).toBeGreaterThanOrEqual(1)
    expect(story.targetWords.length).toBeGreaterThanOrEqual(3)
    const fullText = story.paragraphs.join(' ')
    expect(fullText).not.toContain('Good conversation depends less on speaking quickly')
  })

  it('15. Focus sprint timer logs study minutes to daily_stats', () => {
    const totalMins = statsRepo.logStudyMinutes(2)
    expect(totalMins).toBeGreaterThanOrEqual(2)
    const activity = statsRepo.getDailyActivity(1)
    expect(activity[0].minutes).toBeGreaterThanOrEqual(2)
  })

  it('16. Dynamic vocabulary packs group words by pack name and query cleanly', () => {
    const packs = wordRepo.getPacksSummary()
    const packIds = packs.map((p) => p.pack)
    expect(packIds).toContain('business-english')
    expect(packIds).toContain('tech-vocabulary')

    const bizWords = wordRepo.getWordsByPack('business-english')
    expect(bizWords.length).toBeGreaterThanOrEqual(2)
  })

  it('17. Custom folders allow creating, adding/removing words, and deleting', () => {
    const folder = wordRepo.createFolder('Interview Prep', 'Key words for interviews')
    expect(folder.name).toBe('Interview Prep')

    const db = getDb()
    const word = db.prepare('SELECT id FROM words LIMIT 1').get() as { id: number }
    wordRepo.addWordToFolder(folder.id, word.id)

    const folderIds = wordRepo.getWordFolders(word.id)
    expect(folderIds).toContain(folder.id)

    const wordsInFolder = wordRepo.getFolderWords(folder.id)
    expect(wordsInFolder.length).toBe(1)

    wordRepo.removeWordFromFolder(folder.id, word.id)
    expect(wordRepo.getFolderWords(folder.id).length).toBe(0)

    expect(wordRepo.deleteFolder(folder.id)).toBe(true)
  })

  it('18. 7-day review forecast and retention curve return structured predictions', () => {
    const forecastData = statsRepo.getReviewForecast()
    expect(forecastData.forecast.length).toBe(7)
    expect(forecastData.forecast[0].label).toBe('Today')
    expect(forecastData.retentionHealth.retentionCurve.length).toBe(6)
    expect(forecastData.retentionHealth.avgEaseFactor).toBeGreaterThan(0)
  })

  it('19. User-defined custom stories save, match deck words automatically, and delete', () => {
    const saved = saveUserStory(
      'My Morning Walk',
      'Personal',
      'B1',
      'I felt happy eating an apple while reading a book about resilient latency.'
    )
    expect(saved.isCustom).toBe(true)
    expect(saved.targetWords.some((w) => w.word === 'apple' || w.word === 'happy' || w.word === 'latency')).toBe(true)

    const allSaved = getUserStories()
    expect(allSaved.some((s) => s.dbId === saved.dbId)).toBe(true)

    expect(deleteUserStory(saved.dbId!)).toBe(true)
  })

  it('20. User-defined settings (reminderTime, speechRate, focusMinutes) persist in SQLite', () => {
    settingsRepo.setSetting('reminderTime', '21:15')
    settingsRepo.setSetting('speechLang', 'en-GB')
    settingsRepo.setSetting('speechRate', '1.05')
    settingsRepo.setSetting('focusMinutes', '40')

    const all = settingsRepo.getAllSettings()
    expect(all.reminderTime).toBe('21:15')
    expect(all.speechLang).toBe('en-GB')
    expect(all.speechRate).toBe(1.05)
    expect(all.focusMinutes).toBe(40)
  })

  it('21. User-defined book chapters support creation, bulk word import, and querying', () => {
    const chapters = wordRepo.getChapters()
    expect(chapters.some((c) => c.name === 'Fixture Root Chapter')).toBe(true)

    const chName = `Test Chapter ${Date.now()}`
    const customCh = wordRepo.createChapter(chName, 'Medical specialists', 'Custom Book')
    expect(customCh.name).toBe(chName)

    const res = wordRepo.bulkAddWordsToChapter(
      customCh.name,
      `cardiologist | kardia (heart), logos (study) | Specialist in heart disorders | The cardiologist checked his pulse. | cardiology\ndermatologist | derma (skin) | Specialist in skin conditions`,
      { defaultLevel: 'B2', defaultPos: 'noun' }
    )
    expect(res.added + res.updated).toBe(2)

    const chWords = wordRepo.getWordsByChapter(customCh.name)
    expect(chWords.length).toBe(2)
    expect(chWords.some((w) => (w.roots || '').includes('kardia'))).toBe(true)

    for (const w of chWords) {
      wordRepo.deleteWord(w.id)
    }
    expect(wordRepo.deleteChapter(customCh.id)).toBe(true)
  })

  it('22. Etymology root parser groups words dynamically by shared Latin/Greek roots', () => {
    const roots = wordRepo.getEtymologyRoots()
    const misein = roots.find((r) => r.root.toLowerCase() === 'misein')
    expect(misein).toBeDefined()
    expect(misein?.meaning).toBe('hate')
    expect(misein?.words.length).toBeGreaterThanOrEqual(3)
  })

  it('22b. Adding multiple words sequentially to an existing root aggregates them into the root family', () => {
    const ch = `chapter-seq-${Date.now()}`
    const rName = `root_${Date.now()}`
    // 1. Add first word to root
    const res1 = wordRepo.addRootToChapter(ch, rName, 'testmeaning', 'Greek', ['firstword'])
    expect(res1.added + res1.updated).toBe(1)

    let roots = wordRepo.getEtymologyRoots(ch)
    let rootEntry = roots.find((r) => r.root.toLowerCase() === rName.toLowerCase())
    expect(rootEntry).toBeDefined()
    expect(rootEntry?.words.length).toBe(1)
    expect(rootEntry?.words.some((w) => w.word.toLowerCase() === 'firstword')).toBe(true)

    // 2. Add second word to the same root in the same chapter
    const res2 = wordRepo.addRootToChapter(ch, rName, 'testmeaning', 'Greek', ['secondword'])
    expect(res2.added + res2.updated).toBe(1)

    roots = wordRepo.getEtymologyRoots(ch)
    rootEntry = roots.find((r) => r.root.toLowerCase() === rName.toLowerCase())
    expect(rootEntry).toBeDefined()
    expect(rootEntry?.words.length).toBe(2)
    expect(rootEntry?.words.some((w) => w.word.toLowerCase() === 'firstword')).toBe(true)
    expect(rootEntry?.words.some((w) => w.word.toLowerCase() === 'secondword')).toBe(true)
  })

  it('23. Live online article fetcher parses Wikipedia articles and matches library words', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('list=search')) {
        return new Response(
          JSON.stringify({ query: { search: [{ title: 'Morning ritual' }] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response(
        JSON.stringify({
          query: {
            pages: {
              '123': {
                title: 'Morning ritual',
                extract:
                  'A morning walk with an apple helps people stay resilient and curious throughout the day.\n\nSharing breakfast with family creates a calm smile before work begins.'
              }
            }
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })

    try {
      const article = await fetchOnlineArticle('morning')
      expect(article.sourceType).toBe('wikipedia')
      expect(article.title).toBe('Morning ritual')
      expect(article.paragraphs.length).toBe(2)
      expect(article.targetWords.length).toBeGreaterThan(0)
    } finally {
      fetchSpy.mockRestore()
    }

    // Verify 429 rate-limit degrades cleanly without throwing unhandled errors
    const rateLimitSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('Too Many Requests', { status: 429 }))
    try {
      const fallback = await fetchOnlineArticle('astronomy')
      expect(fallback.sourceType).toBe('examples')
      expect(fallback.errorNote).toContain('429')
    } finally {
      rateLimitSpy.mockRestore()
    }
  })

  it('24. AI story mode calls user-configured provider endpoint and preserves deck words', async () => {
    const prevKey = settingsRepo.getSetting('aiApiKey') ?? ''
    const prevModel = settingsRepo.getSetting('aiModel') ?? ''
    settingsRepo.setSetting('aiApiKey', 'test-key-123')
    settingsRepo.setSetting('aiModel', 'gpt-4o-mini')

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: 'A Resilient Beginning',
                  theme: 'Growth Mindset',
                  paragraphs: [
                    'Every morning brings an apple and a chance to stay curious.',
                    'Her smile reminded the family why discipline matters.',
                    'Careful reflection turns fleeting latency into clarity.'
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    try {
      const story = await generateContextStory({ level: 'ALL', count: 4, mode: 'ai', topicHint: 'Focus' })
      expect(story.sourceType).toBe('ai')
      expect(story.title).toBe('A Resilient Beginning')
      expect(story.paragraphs.length).toBe(3)
      expect(story.targetWords.length).toBeGreaterThanOrEqual(4)
    } finally {
      fetchSpy.mockRestore()
      settingsRepo.setSetting('aiApiKey', prevKey)
      settingsRepo.setSetting('aiModel', prevModel)
    }
  })

  it('25. Chapter filters scope quizzes and speed match pairs dynamically with no hardcoded book defaults', () => {
    const chName = `Quiz Chapter ${Date.now()}`
    const ch = wordRepo.createChapter(chName, 'Dynamic quiz test')
    expect(ch.book_name).toBe('')

    wordRepo.bulkAddWordsToChapter(
      ch.name,
      `chwordone | rootone | First dynamic meaning | Example one | | B2 | noun | /one/\nchwordtwo | roottwo | Second dynamic meaning | Example two | | B2 | verb | /two/`,
      { defaultLevel: 'B2', defaultPos: 'noun' }
    )

    const quiz = generateQuiz({ mode: 'mcq', count: 5, chapter: ch.name })
    expect(quiz.length).toBe(2)
    expect(quiz.every((q) => q.word === 'chwordone' || q.word === 'chwordtwo')).toBe(true)

    const matchPairs = wordRepo.getSpeedMatchPairs(4, 'ALL', ch.name)
    expect(matchPairs.length).toBe(2)

    const addedWords = wordRepo.getWordsByChapter(ch.name)
    for (const w of addedWords) {
      wordRepo.deleteWord(w.id)
    }
    expect(wordRepo.deleteChapter(ch.id)).toBe(true)
  })

  it('26. Dictionary lookup resolves user nativeLanguage dynamically and fetches real-time translations', async () => {
    expect(resolveLanguageCode('Telugu')).toBe('te')
    expect(resolveLanguageCode('Spanish')).toBe('es')
    expect(resolveLanguageCode('Ukrainian')).toBe('uk')
    expect(resolveLanguageCode('English')).toBeNull()

    const prevLang = settingsRepo.getSetting('nativeLanguage') ?? 'Telugu'
    settingsRepo.setSetting('nativeLanguage', 'Spanish')

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('mymemory.translated.net')) {
        return new Response(
          JSON.stringify({ responseData: { translatedText: 'curioso' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response(
        JSON.stringify([
          {
            word: 'curious',
            phonetic: '/ˈkjʊə.ri.əs/',
            meanings: [
              {
                partOfSpeech: 'adjective',
                synonyms: ['inquisitive', 'eager'],
                definitions: [{ definition: 'Eager to know or learn something.', example: 'She felt curious.' }]
              }
            ]
          }
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })

    try {
      const result = await lookupWord('curious')
      expect(result).not.toBeNull()
      expect(result?.meaning).toContain('Eager to know')
      expect(result?.translation).toBe('curioso')
      expect(result?.synonyms).toBe('inquisitive, eager')
    } finally {
      fetchSpy.mockRestore()
      settingsRepo.setSetting('nativeLanguage', prevLang)
    }
  })

  it('27. Word Constellation combines shared SQLite roots and live Datamuse links', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('rel_syn=')) {
        return new Response(JSON.stringify([{ word: 'hater' }, { word: 'apple' }]), { status: 200 })
      }
      if (url.includes('rel_ant=')) {
        return new Response(JSON.stringify([{ word: 'humanitarian' }]), { status: 200 })
      }
      return new Response(JSON.stringify([]), { status: 200 })
    })

    try {
      const data = await fetchWordConstellation('misanthrope')
      expect(data.centerWord).toBe('misanthrope')
      expect(data.inLibrary).toBe(true)
      expect(data.nodes.some((n) => n.relation === 'root' && n.inLibrary)).toBe(true)
      expect(data.nodes.some((n) => n.word === 'apple' && n.inLibrary)).toBe(true)
      expect(data.nodes.some((n) => n.relation === 'antonym' && n.word === 'humanitarian')).toBe(true)
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('28. Leech detector flags struggling words by lapse/ease and rescues cleanly', () => {
    const db = getDb()
    const created = wordRepo.addWord({
      word: `leechtest_${Date.now()}`,
      meaning: 'Temporary test leech word',
      level: 'B2'
    })

    db.prepare(`
      INSERT INTO progress (word_id, status, repetitions, ease_factor, interval_days, due_date, lapses)
      VALUES (?, 'learning', 2, 1.7, 1, '2026-11-10', 3)
    `).run(created.id)

    const leeches = wordRepo.getLeechWords(2, 2.1)
    expect(leeches.some((w) => w.id === created.id)).toBe(true)

    expect(wordRepo.rescueWord(created.id)).toBe(true)
    const afterLeeches = wordRepo.getLeechWords(2, 2.1)
    expect(afterLeeches.some((w) => w.id === created.id)).toBe(false)

    wordRepo.deleteWord(created.id)
  })

  it('29. Web URL reader and RSS feed manager parse live articles and XML headlines', async () => {
    const feedUrl = `https://example.com/rss-${Date.now()}.xml`
    const savedFeed = addRssFeed('Test Science Feed', feedUrl)
    expect(savedFeed.name).toBe('Test Science Feed')
    expect(getRssFeeds().some((f) => f.id === savedFeed.id)).toBe(true)

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('rss-')) {
        return new Response(
          `<?xml version="1.0"?><rss><channel><title>Science Feed</title><item><title>Morning Habits</title><link>https://example.com/article-1</link><description><![CDATA[<p>Eating an apple and staying curious every morning.</p>]]></description></item></channel></rss>`,
          { status: 200 }
        )
      }
      return new Response(
        `<html><head><title>Morning Habits | Journal</title></head><body><nav>Menu</nav><article><p>Eating an apple every morning while staying curious helps build steady habits with family.</p><p>Another thoughtful sentence examining resilient learning routines over time.</p></article></body></html>`,
        { status: 200 }
      )
    })

    try {
      const items = await fetchRssFeedItems(savedFeed.url, savedFeed.name)
      expect(items.length).toBe(1)
      expect(items[0].title).toBe('Morning Habits')

      const webStory = await fetchArticleFromUrl(items[0].link)
      expect(webStory.sourceType).toBe('web')
      expect(webStory.title).toBe('Morning Habits')
      expect(webStory.paragraphs.length).toBe(2)
      expect(webStory.targetWords.some((w) => w.word === 'apple' || w.word === 'morning')).toBe(true)
    } finally {
      fetchSpy.mockRestore()
      expect(deleteRssFeed(savedFeed.id)).toBe(true)
    }
  })

  it('30. Anki/Quizlet TSV importer strips HTML tags and assigns optional chapter', () => {
    const uniqueWord = `ankitest_${Date.now()}`
    const chName = `Anki Chapter ${Date.now()}`
    const sampleTsv = [
      '#separator:tab',
      '#html:true',
      `${uniqueWord}\t<b>Clear</b> and calm reasoning\tShe gave a lucid answer.\tB2\tస్పష్టమైన`
    ].join('\n')

    const res = importTsvData(sampleTsv, { chapter: chName, level: 'B2' })
    expect(res.success).toBe(true)
    expect(res.count).toBe(1)

    const found = wordRepo.getWordsByChapter(chName)
    expect(found.length).toBe(1)
    expect(found[0].meaning).toBe('Clear and calm reasoning')

    for (const w of found) wordRepo.deleteWord(w.id)
    const ch = wordRepo.getChapters().find((c) => c.name === chName)
    if (ch) wordRepo.deleteChapter(ch.id)
  })

  it('31. Study Roadmap plans calculate dynamic daily pace and custom milestones evaluate live', () => {
    const future = new Date()
    future.setDate(future.getDate() + 10)
    const targetDate = future.toISOString().slice(0, 10)

    const plan = statsRepo.createStudyPlan('GRE Sprint', targetDate, 200)
    expect(plan.title).toBe('GRE Sprint')
    expect(plan.daysRemaining).toBeGreaterThanOrEqual(9)
    expect(plan.requiredPerDay).toBeGreaterThanOrEqual(0)

    const plans = statsRepo.getStudyPlans()
    expect(plans.some((p) => p.id === plan.id)).toBe(true)
    expect(statsRepo.deleteStudyPlan(plan.id)).toBe(true)

    const db = getDb()
    db.prepare(`DELETE FROM custom_milestones WHERE title = 'Review Goal'`).run()
    const overview = statsRepo.getOverview()
    const ms = statsRepo.createCustomMilestone('Review Goal', 'total_reviews', 1)
    try {
      expect(ms.title).toBe('Review Goal')
      expect(ms.currentValue).toBe(overview.totalReviews)
      expect(ms.unlocked).toBe(overview.totalReviews >= 1)
    } finally {
      expect(statsRepo.deleteCustomMilestone(ms.id)).toBe(true)
    }
  })

  it('32. Quick capture helper normalizes copied words and handles non-string values safely', () => {
    expect(extractClipboardCaptureCandidate('  "Resilient." ')).toBe('resilient')
    expect(extractClipboardCaptureCandidate('take care')).toBe('take care')
    expect(extractClipboardCaptureCandidate('An entire long sentence copied by accident')).toBe('an')
    expect(extractClipboardCaptureCandidate(null)).toBe('')
    expect(extractClipboardCaptureCandidate({ bad: true })).toBe('')
  })

  it('33. Collocation and usage example miner fetches partner phrases and real sentences', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('rel_jjb=')) {
        return new Response(JSON.stringify([{ word: 'arduous' }]), { status: 200 })
      }
      if (url.includes('rel_bgb=')) {
        return new Response(JSON.stringify([{ word: 'embark' }]), { status: 200 })
      }
      if (url.includes('dictionaryapi.dev')) {
        return new Response(
          JSON.stringify([
            {
              meanings: [
                {
                  definitions: [{ example: 'Their long journey across the mountains lasted three weeks.' }]
                }
              ]
            }
          ]),
          { status: 200 }
        )
      }
      return new Response(JSON.stringify([]), { status: 200 })
    })

    try {
      const mined = await mineCollocationsAndExamples('journey')
      expect(mined.word).toBe('journey')
      expect(mined.collocations.some((c) => c.phrase === 'arduous journey')).toBe(true)
      expect(mined.collocations.some((c) => c.phrase === 'embark journey')).toBe(true)
      expect(mined.examples.some((e) => e.sentence.includes('long journey'))).toBe(true)
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('34. Book/Text scanner extracts ranked unfamiliar words excluding library words and stopwords', () => {
    const sampleBook = `
      The protagonist demonstrated extraordinary perspicacity during every interrogation.
      Such rare perspicacity astonished even his adversaries across the city.
      Meanwhile, eating an apple every morning felt ordinary compared to their philosophical disputes.
    `
    const res = scanTextForVocabulary(sampleBook, 'Chapter 1 Test', { minLength: 6, maxResults: 30 })
    expect(res.title).toBe('Chapter 1 Test')
    expect(res.totalWordsScanned).toBeGreaterThan(10)
    // "perspicacity" appears twice and is not in seeded words
    expect(res.candidates[0].word).toBe('perspicacity')
    expect(res.candidates[0].frequency).toBe(2)
    expect(res.candidates[0].sampleSentence).toContain('perspicacity')
    // "morning" is already in the database so it must not be suggested as unknown
    expect(res.candidates.some((c) => c.word === 'morning')).toBe(false)
  })

  it('35. Chapter-scoped Daily Words, Source/Pack Quiz filtering, and Per-Mode Accuracy stats work end-to-end', () => {
    const db = getDb()
    const chA = wordRepo.addWord({
      word: 'int_chapter_alpha',
      phonetic: '',
      part_of_speech: 'noun',
      level: 'B2',
      meaning: 'Alpha test word',
      example: 'Alpha example',
      roots: '',
      related_words: '',
      translation: '',
      chapter: 'Integration Chapter A',
      pack: 'academic'
    })
    const chB = wordRepo.addWord({
      word: 'int_chapter_beta',
      phonetic: '',
      part_of_speech: 'noun',
      level: 'B2',
      meaning: 'Beta test word',
      example: 'Beta example',
      roots: '',
      related_words: '',
      translation: '',
      chapter: 'Integration Chapter B',
      pack: 'business'
    })

    wordRepo.toggleFavorite(chA.id)

    try {
      const scoped = getTodayNewWords(10, undefined, 'Integration Chapter A')
      expect(scoped.some((w) => w.id === chA.id)).toBe(true)
      expect(scoped.some((w) => w.id === chB.id)).toBe(false)

      const starredQuiz = generateQuiz({ mode: 'mcq', count: 5, source: 'starred' })
      expect(starredQuiz.length).toBeGreaterThanOrEqual(1)
      expect(starredQuiz.every((q) => Boolean(wordRepo.getWordById(q.wordId)?.is_favorite))).toBe(true)

      const packQuiz = generateQuiz({ mode: 'mcq', count: 5, pack: 'business', source: 'all' })
      expect(packQuiz.length).toBeGreaterThanOrEqual(1)
      expect(packQuiz.every((q) => wordRepo.getWordById(q.wordId)?.pack === 'business')).toBe(true)

      db.prepare('INSERT INTO review_log (word_id, quality, mode) VALUES (?, ?, ?)').run(chA.id, 5, 'quiz')
      db.prepare('INSERT INTO review_log (word_id, quality, mode) VALUES (?, ?, ?)').run(chB.id, 1, 'quiz')
      const modes = statsRepo.getModeStats()
      const quizStat = modes.find((m) => m.mode === 'quiz')
      expect(quizStat).toBeDefined()
      expect(quizStat!.total).toBeGreaterThanOrEqual(2)
      expect(quizStat!.accuracyPercent).toBeGreaterThanOrEqual(0)
      expect(quizStat!.accuracyPercent).toBeLessThanOrEqual(100)
    } finally {
      db.prepare('DELETE FROM review_log WHERE word_id IN (?, ?)').run(chA.id, chB.id)
      wordRepo.deleteWord(chA.id)
      wordRepo.deleteWord(chB.id)
      db.prepare('DELETE FROM chapters WHERE name IN (?, ?)').run('Integration Chapter A', 'Integration Chapter B')
    }
  })

  it('36. Folder rename and Word Library bulk actions (star, unstar, assign-chapter, add-folder, delete)', () => {
    const db = getDb()
    const folder = wordRepo.createFolder('Temp Rename Folder', 'Original description')
    const w1 = wordRepo.addWord({
      word: 'int_bulk_one',
      phonetic: '',
      part_of_speech: 'verb',
      level: 'B1',
      meaning: 'Bulk one',
      example: '',
      roots: '',
      related_words: '',
      translation: ''
    })
    const w2 = wordRepo.addWord({
      word: 'int_bulk_two',
      phonetic: '',
      part_of_speech: 'verb',
      level: 'B1',
      meaning: 'Bulk two',
      example: '',
      roots: '',
      related_words: '',
      translation: ''
    })

    try {
      wordRepo.renameFolder(folder.id, 'Renamed Study Folder', 'Updated description')
      const renamed = wordRepo.getFolders().find((f) => f.id === folder.id)
      expect(renamed?.name).toBe('Renamed Study Folder')
      expect(renamed?.description).toBe('Updated description')

      wordRepo.bulkActionWords([w1.id, w2.id], { type: 'star' })
      expect(wordRepo.getWordById(w1.id)?.is_favorite).toBe(1)
      expect(wordRepo.getWordById(w2.id)?.is_favorite).toBe(1)

      wordRepo.bulkActionWords([w1.id, w2.id], { type: 'unstar' })
      expect(wordRepo.getWordById(w1.id)?.is_favorite).toBe(0)

      wordRepo.bulkActionWords([w1.id, w2.id], { type: 'assign-chapter', value: 'Bulk Chapter Z' })
      expect(wordRepo.getWordById(w1.id)?.chapter).toBe('Bulk Chapter Z')
      expect(wordRepo.getWordById(w2.id)?.chapter).toBe('Bulk Chapter Z')

      wordRepo.bulkActionWords([w1.id, w2.id], { type: 'add-folder', value: folder.id })
      expect(wordRepo.getFolderWords(folder.id).length).toBe(2)

      const deletedCount = wordRepo.bulkActionWords([w1.id, w2.id], { type: 'delete' })
      expect(deletedCount).toBe(2)
      expect(wordRepo.getWordById(w1.id)).toBeUndefined()
      expect(wordRepo.getWordById(w2.id)).toBeUndefined()
    } finally {
      wordRepo.deleteWord(w1.id)
      wordRepo.deleteWord(w2.id)
      wordRepo.deleteFolder(folder.id)
      db.prepare('DELETE FROM chapters WHERE name = ?').run('Bulk Chapter Z')
    }
  })

  it('37. Extra starter packs stay removed and Book Chapter words immediately appear in Word Library, Daily Words, Quiz Arena, and Analytics', () => {
    const db = getDb()
    const packs = wordRepo.getPacksSummary().map((p) => p.pack)
    expect(packs).not.toContain('c1-advanced')
    expect(packs).not.toContain('c2-mastery')
    expect(packs).not.toContain('phrasal-verbs')
    expect(packs).not.toContain('wpme-sessions-4-6')

    // Pre-fill today's batch with starter words first (simulating Dashboard load earlier in the day)
    getTodayNewWords(5)

    // User now adds words inside a Book Chapter
    const chWord = wordRepo.addWord({
      word: 'int_book_chapter_visible',
      phonetic: '/test/',
      part_of_speech: 'noun',
      level: 'B2',
      meaning: 'Custom word added inside a book chapter',
      example: 'Adding int_book_chapter_visible makes it visible everywhere.',
      roots: 'vis (see)',
      related_words: 'visible, visibility',
      translation: '',
      chapter: 'My Reading Session 9'
    })

    try {
      // 1. Word Library finds it globally and by chapter filter
      const libAll = wordRepo.searchWords('int_book_chapter_visible', 'ALL', 'ALL', 'ALL', 'ALL')
      expect(libAll.some((w) => w.id === chWord.id)).toBe(true)

      // 2. Daily Words prioritizes it immediately even though starter words filled today's quota earlier
      const todayBatch = getTodayNewWords(5)
      expect(todayBatch.some((w) => w.id === chWord.id)).toBe(true)

      // 3. Quiz Arena prioritizes Book Chapter words in default 'active' and 'chapters' sources & new modes
      const activeQuiz = generateQuiz({ mode: 'context', count: 5, source: 'active' })
      expect(activeQuiz.some((q) => q.wordId === chWord.id)).toBe(true)

      const chapterSourceQuiz = generateQuiz({ mode: 'synonym', count: 3, source: 'chapters' })
      expect(chapterSourceQuiz.some((q) => q.wordId === chWord.id)).toBe(true)

      const customDeck = getCustomDrillWords({ chapter: 'My Reading Session 9', limit: 6 })
      expect(customDeck.some((w) => w.id === chWord.id)).toBe(true)

      const dims = statsRepo.getDimensionStats()
      expect(dims.byLevel.length).toBeGreaterThanOrEqual(1)
      expect(dims.byPack.length).toBeGreaterThanOrEqual(1)
      expect(dims.byPos.length).toBeGreaterThanOrEqual(1)
    } finally {
      wordRepo.deleteWord(chWord.id)
      db.prepare('DELETE FROM chapters WHERE name = ?').run('My Reading Session 9')
    }
  })

  it('38. Live Topic Pack Generator and Custom Scanner Stopwords work dynamically without hardcoded lists', async () => {
    const prevStopwords = settingsRepo.getSetting('customStopwords') || ''
    settingsRepo.setSetting('customStopwords', 'perspicacity')

    try {
      const scanRes = scanTextForVocabulary(
        'Remarkable perspicacity and remarkable equanimity appeared throughout every passage.',
        'Stopword Override Test',
        { minLength: 5, maxResults: 10 }
      )
      // 'perspicacity' excluded by user customStopwords setting
      expect(scanRes.candidates.some((c) => c.word === 'perspicacity')).toBe(false)
    } finally {
      settingsRepo.setSetting('customStopwords', prevStopwords)
    }

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('api.datamuse.com')) {
        return new Response(
          JSON.stringify([
            { word: 'supernova_mock', score: 10 },
            { word: 'quasarx', score: 99 }
          ]),
          { status: 200 }
        )
      }
      if (url.includes('api.dictionaryapi.dev')) {
        return new Response(
          JSON.stringify([
            {
              word: 'quasarx',
              phonetic: '/ˈkweɪ.zɑːr/',
              meanings: [
                {
                  partOfSpeech: 'noun',
                  synonyms: ['blazar'],
                  definitions: [
                    { definition: 'Distant active galactic core.', example: 'Astronomers tracked the quasarx.' }
                  ]
                }
              ]
            }
          ]),
          { status: 200 }
        )
      }
      return new Response(JSON.stringify({ responseData: { translatedText: '' } }), { status: 200 })
    })

    try {
      const gen = await generateLiveTopicPack({
        topic: 'astrophysics',
        packName: 'Astro Test Pack',
        level: 'C1',
        count: 3
      })
      expect(gen.pack).toBe('astro-test-pack')
      expect(gen.addedWords.length).toBe(1)
      expect(gen.addedWords[0].word).toBe('quasarx')
      expect(wordRepo.getWordsByPack('astro-test-pack').length).toBe(1)
    } finally {
      fetchSpy.mockRestore()
      const created = wordRepo.getWordsByPack('astro-test-pack')
      for (const w of created) {
        wordRepo.deleteWord(w.id)
      }
    }
  })

  it('39. Automatic real-time translation converts new words into configured native language (Telugu) with secondary fallback', async () => {
    const prevLang = settingsRepo.getSetting('nativeLanguage')
    settingsRepo.setSetting('nativeLanguage', 'Telugu')

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('mymemory.translated.net')) {
        // Simulate MyMemory returning empty so secondary Google Translate fallback is exercised too
        return new Response(JSON.stringify({ responseData: { translatedText: '' } }), { status: 200 })
      }
      if (url.includes('translate.googleapis.com')) {
        return new Response(JSON.stringify([[['ధైర్యం', 'courage', null, null]]]), { status: 200 })
      }
      return new Response('', { status: 404 })
    })

    try {
      const teResult = await translateToNativeLanguage('courage')
      expect(teResult).toBe('ధైర్యం')
    } finally {
      fetchSpy.mockRestore()
      if (prevLang !== null) settingsRepo.setSetting('nativeLanguage', prevLang)
    }
  })

  it('40. User accounts and target language switching isolate vocabulary, chapters, and stats completely', () => {
    const originalAcc = accountRepo.getActiveAccount()
    const newAcc = accountRepo.createAccount({
      displayName: 'Hans Tester',
      nativeLanguage: 'English',
      targetLanguage: 'Germany',
      dailyNewWordsGoal: 12
    })

    try {
      expect(newAcc.targetLanguage).toBe('de')
      expect(settingsRepo.getAllSettings().speechLang).toBe('de-DE')

      // English fixture words from Account 1 should NOT appear in Hans's German workspace
      expect(wordRepo.searchWords('', 'ALL', 'ALL', 'ALL', 'ALL').length).toBe(0)
      expect(statsRepo.getOverview().totalWords).toBe(0)

      // Add a German word + chapter in Hans's German workspace
      const deWord = wordRepo.addWord({
        word: 'Haus',
        meaning: 'House or building',
        example: 'Das Haus ist groß.',
        level: 'A1',
        chapter: 'Kapitel 1'
      })
      expect(deWord.language).toBe('de')
      expect(deWord.account_id).toBe(newAcc.id)
      expect(wordRepo.searchWords('Haus', 'ALL', 'ALL', 'ALL', 'ALL').some((w) => w.id === deWord.id)).toBe(true)

      // Switch Hans from German to Spanish -> German words must stay isolated to German track
      const sw = accountRepo.switchTargetLanguage('Spanish')
      expect(sw.targetLanguage).toBe('es')
      expect(sw.speechLang).toBe('es-ES')
      expect(wordRepo.searchWords('Haus', 'ALL', 'ALL', 'ALL', 'ALL').length).toBe(0)

      // Switch back to German -> German word & chapter return intact
      const backDe = accountRepo.switchTargetLanguage('de')
      expect(backDe.targetLanguage).toBe('de')
      expect(wordRepo.searchWords('Haus', 'ALL', 'ALL', 'ALL', 'ALL').some((w) => w.id === deWord.id)).toBe(true)
      expect(accountRepo.getLanguageTracks(newAcc.id).some((t) => t.language === 'de' && t.totalWords === 1)).toBe(true)

      // Switch back to original account -> German word is completely isolated from original account
      accountRepo.switchAccount(originalAcc.id)
      expect(accountRepo.getActiveAccount().id).toBe(originalAcc.id)
      expect(wordRepo.searchWords('Haus', 'ALL', 'ALL', 'ALL', 'ALL').length).toBe(0)
      expect(wordRepo.searchWords('apple', 'ALL', 'ALL', 'ALL', 'ALL').some((w) => w.word === 'apple')).toBe(true)
    } finally {
      accountRepo.switchAccount(originalAcc.id)
      accountRepo.deleteAccount(newAcc.id)
    }
  })

  it('41. Live German dictionary lookup & real-time German topic pack generation use Wiktionary and translation without hardcoded words', async () => {
    const originalAcc = accountRepo.getActiveAccount()
    const acc = accountRepo.createAccount({
      displayName: 'Greta',
      nativeLanguage: 'English',
      targetLanguage: 'de'
    })

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('translate.googleapis.com') && url.includes('sl=de&tl=en')) {
        return new Response(JSON.stringify([[['train', 'Zug', null, null]]]), { status: 200 })
      }
      if (url.includes('translate.googleapis.com') && url.includes('sl=en&tl=de')) {
        return new Response(JSON.stringify([[['Zug', 'train', null, null]]]), { status: 200 })
      }
      if (url.includes('mymemory.translated.net')) {
        if (url.includes('langpair=de|en')) {
          return new Response(JSON.stringify({ responseData: { translatedText: 'train' } }), { status: 200 })
        }
        return new Response(JSON.stringify({ responseData: { translatedText: 'travel' } }), { status: 200 })
      }
      if (url.includes('api.datamuse.com')) {
        return new Response(JSON.stringify([{ word: 'train', tags: ['f:45.0'] }]), { status: 200 })
      }
      if (url.includes('en.wiktionary.org/api/rest_v1/page/definition/Zug')) {
        return new Response(
          JSON.stringify({
            de: [
              {
                partOfSpeech: 'Noun',
                definitions: [{ definition: 'A railway train.', examples: ['Der Zug fährt ab.'] }]
              }
            ]
          }),
          { status: 200 }
        )
      }
      return new Response('', { status: 404 })
    })

    try {
      const single = await lookupWord('Zug', 'de')
      expect(single).not.toBeNull()
      expect(single?.meaning).toContain('railway train')
      expect(single?.translation).toBe('train')

      const packRes = await generateLiveTopicPack({
        topic: 'travel',
        packName: 'Reisen',
        level: 'B1',
        count: 3,
        language: 'de'
      })
      expect(packRes.language).toBe('de')
      expect(packRes.addedWords.length).toBe(1)
      expect(packRes.addedWords[0].word).toBe('Zug')
      expect(packRes.addedWords[0].language).toBe('de')
    } finally {
      fetchSpy.mockRestore()
      accountRepo.switchAccount(originalAcc.id)
      accountRepo.deleteAccount(acc.id)
    }
  })

  it('42. Grammar & Inflection Explorer parses Wiktionary German gender, principal parts, case tables & generates drills', async () => {
    const sampleGermanHtml = `
      <p><strong class="Latn headword" lang="de">Haus</strong> <span class="gender"><abbr title="neuter gender">n</abbr></span> (strong, genitive <b>Hauses</b>, plural <b>Häuser</b>)</p>
      <h3>Declension</h3>
      <table class="inflection-table">
        <tr><th></th><th>singular</th><th>plural</th></tr>
        <tr><th>nominative</th><td>das Haus</td><td>die Häuser</td></tr>
        <tr><th>genitive</th><td>des Hauses</td><td>der Häuser</td></tr>
        <tr><th>dative</th><td>dem Haus</td><td>den Häusern</td></tr>
        <tr><th>accusative</th><td>das Haus</td><td>die Häuser</td></tr>
      </table>
    `

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('action=parse') && url.includes('prop=sections')) {
        return new Response(
          JSON.stringify({ parse: { title: 'Haus', sections: [{ level: '2', line: 'German', index: '18' }] } }),
          { status: 200 }
        )
      }
      if (url.includes('action=parse') && url.includes('prop=text')) {
        return new Response(JSON.stringify({ parse: { title: 'Haus', text: { '*': sampleGermanHtml } } }), {
          status: 200
        })
      }
      if (url.includes('page/definition/Haus')) {
        return new Response(
          JSON.stringify({
            de: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'house, building' }] }]
          }),
          { status: 200 }
        )
      }
      if (url.includes('mymemory.translated.net')) {
        return new Response(JSON.stringify({ responseData: { translatedText: 'house' } }), { status: 200 })
      }
      return new Response('', { status: 404 })
    })

    try {
      const res = await analyzeWordGrammar('Haus', { language: 'de' })
      expect(res.language).toBe('de')
      expect(res.articleOrGender).toBe('das (Neuter)')
      expect(res.principalParts.some((p) => p.label.toLowerCase() === 'plural' && p.value === 'Häuser')).toBe(true)
      expect(res.tables.length).toBe(1)
      expect(res.tables[0].rows.some((r) => r[0]?.text === 'dative' && r[1]?.text === 'dem Haus')).toBe(true)
      expect(res.drills.length).toBeGreaterThanOrEqual(2)
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('43. AI Conversation & Roleplay Tutor isolates sessions per language and supports AI + live translation fallback', async () => {
    const originalAcc = accountRepo.getActiveAccount()
    const acc = accountRepo.createAccount({
      displayName: 'Clara',
      nativeLanguage: 'English',
      targetLanguage: 'de'
    })

    settingsRepo.setSetting('aiApiKey', 'test-key')
    settingsRepo.setSetting('aiBaseUrl', 'https://mock-ai.local/v1')
    settingsRepo.setSetting('aiModel', 'gpt-4o-mini')

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input)
      if (url.includes('mock-ai.local')) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reply: 'Guten Tag! Möchten Sie einen Kaffee bestellen?',
                    nativeTranslation: 'Good day! Would you like to order a coffee?',
                    grammarFeedback: 'Great opening! Remember "Kaffee" is masculine (der Kaffee / einen Kaffee).',
                    vocabularyUsed: [{ word: 'bestellen', meaning: 'to order', partOfSpeech: 'verb' }],
                    suggestedReplies: ['Ja, einen Kaffee bitte!', 'Ich hätte gern einen Tee.']
                  })
                }
              }
            ]
          }),
          { status: 200 }
        )
      }
      return new Response('', { status: 404 })
    })

    try {
      const session = await createTutorSession({
        title: 'Berlin Café',
        scenario: 'Ordering coffee in Berlin',
        level: 'A2',
        useDeckWords: true
      })
      expect(session.language).toBe('de')
      expect(session.messages?.length).toBe(1)
      expect(session.messages?.[0].content).toContain('Kaffee')

      const turn = await sendTutorMessage(session.id, 'Hallo! Ich möchte einen Kaffee.')
      expect(turn.assistantMessage.vocabularyUsed?.some((v) => v.word === 'bestellen')).toBe(true)
      expect(listTutorSessions().length).toBe(1)

      // Switching to Spanish hides German tutor sessions cleanly
      accountRepo.switchTargetLanguage('es')
      expect(listTutorSessions().length).toBe(0)

      accountRepo.switchTargetLanguage('de')
      expect(listTutorSessions().length).toBe(1)
      expect(deleteTutorSession(session.id)).toBe(true)
    } finally {
      fetchSpy.mockRestore()
      accountRepo.switchAccount(originalAcc.id)
      accountRepo.deleteAccount(acc.id)
    }
  })

  it('45. Root deletion unlinks or deletes connected words cleanly', () => {
    const w1 = wordRepo.addWord({
      word: 'misogamist_test',
      meaning: 'One who hates marriage',
      chapter: 'RootTestCh',
      roots: 'misein (hate); gamos (marriage)'
    })
    const w2 = wordRepo.addWord({
      word: 'misanthrope_test',
      meaning: 'One who hates humanity',
      chapter: 'RootTestCh',
      roots: 'misein (hate)'
    })

    // Unlink single root from w1 while preserving gamos
    const unlinked = wordRepo.unlinkWordFromRoot(w1.id, 'misein')
    expect(unlinked).toBe(true)
    const w1After = wordRepo.getWordById(w1.id)
    expect(w1After?.roots).toBe('gamos (marriage)')

    // Delete root 'gamos' with mode 'unlink' -> keeps w1 in DB with empty roots
    const unlinkRes = wordRepo.deleteRoot('gamos', 'unlink', 'RootTestCh')
    expect(unlinkRes.affectedWords).toBe(1)
    expect(unlinkRes.deletedWords).toBe(0)
    expect(wordRepo.getWordById(w1.id)?.roots).toBe('')

    // Delete root 'misein' with mode 'delete_words' -> permanently deletes w2
    const delRes = wordRepo.deleteRoot('misein', 'delete_words', 'RootTestCh')
    expect(delRes.deletedWords).toBe(1)
    expect(wordRepo.getWordById(w2.id)).toBeUndefined()

    // Cleanup w1
    wordRepo.deleteWord(w1.id)
  })

  it('46. clearAllUserData wipes all user tables cleanly for starting fresh', () => {
    wordRepo.addWord({
      word: 'ephemeral_reset_test',
      meaning: 'Lasting for a very short time',
      chapter: 'ResetTestCh',
      roots: 'hemera (day)'
    })
    expect(wordRepo.searchWords('', 'ALL', 'ALL').length).toBeGreaterThan(0)

    const cleared = clearAllUserData()
    expect(cleared.success).toBe(true)
    expect(wordRepo.searchWords('', 'ALL', 'ALL').length).toBe(0)
    expect(wordRepo.getChapters().length).toBe(0)
    expect(wordRepo.getEtymologyRoots().length).toBe(0)
  })
})
