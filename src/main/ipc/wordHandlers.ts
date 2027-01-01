import { ipcMain } from 'electron'
import { CH } from '../../shared/channels'
import { getTodayNewWords, getDueReviews } from '../services/dailyWordService'
import { generateLiveTopicPack } from '../services/topicPackService'
import * as wordRepo from '../database/repositories/wordRepo'
import { lookupWord, translateToNativeLanguage } from '../services/dictionaryService'
import { decomposeEtymologyRoots, estimateCefrLevel } from '../services/rootDecomposerService'
import { generateQuiz } from '../services/quizService'
import {
  generateContextStory,
  fetchOnlineArticle,
  getUserStories,
  saveUserStory,
  deleteUserStory
} from '../services/storyService'
import { fetchWordConstellation } from '../services/wordGraphService'
import {
  fetchArticleFromUrl,
  getRssFeeds,
  addRssFeed,
  deleteRssFeed,
  fetchRssFeedItems
} from '../services/webReaderService'
import { mineCollocationsAndExamples } from '../services/collocationService'
import {
  scanTextForVocabulary,
  scanPdfBufferForVocabulary,
  pickAndScanBookFile
} from '../services/bookScannerService'
import { analyzeWordGrammar, generateTopicPractice, checkTopicSentence } from '../services/grammarService'
import {
  listTutorSessions,
  createTutorSession,
  getTutorSession,
  deleteTutorSession,
  sendTutorMessage
} from '../services/tutorService'
import {
  dissectWordMorphemes,
  generateWordMnemonic,
  buildRootFamilyTree,
  generateMorphemePuzzles,
  exportAnkiDeck
} from '../services/morphemeService'
import { getSemanticOrbit } from '../services/semanticService'
import { evaluateSentence } from '../services/contextEvaluatorService'
import { analyzeReadingPassage } from '../services/readerAnalysisService'
import { BrowserWindow } from 'electron'
import { Word } from '../../shared/types'

export function registerWordHandlers(): void {
  ipcMain.handle(CH.WORDS_TODAY, (_event, limit?: number, level?: string, chapter?: string, pack?: string) => {
    return getTodayNewWords(limit || 10, level, chapter, pack)
  })

  ipcMain.handle(CH.WORDS_DUE, () => {
    return getDueReviews()
  })

  ipcMain.handle(CH.WORDS_SEARCH, (_event, query = '', level?: string, status?: string, pack?: string, chapter?: string) => {
    return wordRepo.searchWords(query, level, status, pack, chapter)
  })

  ipcMain.handle(CH.WORDS_ADD, async (_event, wordData: Partial<Word>) => {
    let payload = { ...wordData }
    const cleanWord = payload.word?.trim() || ''
    if (cleanWord) {
      if (!payload.translation?.trim()) {
        const autoTranslation = await translateToNativeLanguage(cleanWord).catch(() => '')
        if (autoTranslation) payload.translation = autoTranslation
      }
      if (!payload.roots?.trim()) {
        const rootData = await decomposeEtymologyRoots(cleanWord).catch(() => null)
        if (rootData?.rootsString) payload.roots = rootData.rootsString
      }
      if (!payload.level?.trim()) {
        payload.level = estimateCefrLevel(cleanWord)
      }
    }
    return wordRepo.addWord(payload)
  })

  ipcMain.handle(CH.WORDS_UPDATE, async (_event, wordData: Partial<Word> & { id: number }) => {
    let payload = { ...wordData }
    const cleanWord = payload.word?.trim() || ''
    if (cleanWord) {
      if (payload.translation !== undefined && !payload.translation.trim()) {
        const autoTranslation = await translateToNativeLanguage(cleanWord).catch(() => '')
        if (autoTranslation) payload.translation = autoTranslation
      }
      if (payload.roots !== undefined && !payload.roots.trim()) {
        const rootData = await decomposeEtymologyRoots(cleanWord).catch(() => null)
        if (rootData?.rootsString) payload.roots = rootData.rootsString
      }
      if (payload.level !== undefined && !payload.level.trim()) {
        payload.level = estimateCefrLevel(cleanWord)
      }
    }
    return wordRepo.updateWord(payload)
  })

  ipcMain.handle(CH.WORDS_DELETE, (_event, id: number) => {
    return wordRepo.deleteWord(id)
  })

  ipcMain.handle(CH.WORDS_LOOKUP, async (_event, word: string, targetLanguage?: string) => {
    return await lookupWord(word, targetLanguage)
  })

  ipcMain.handle(CH.WORDS_TRANSLATE, async (_event, text: string) => {
    return await translateToNativeLanguage(text)
  })

  ipcMain.handle(CH.WORDS_GET_BY_ID, (_event, id: number) => {
    return wordRepo.getWordById(id)
  })

  ipcMain.handle(CH.WORDS_TOGGLE_FAVORITE, (_event, id: number) => {
    return wordRepo.toggleFavorite(id)
  })

  ipcMain.handle(CH.WORDS_SAVE_NOTES, (_event, id: number, notes: string) => {
    return wordRepo.saveWordNotes(id, notes)
  })

  ipcMain.handle(
    CH.WORDS_BULK_ACTION,
    (
      _event,
      wordIds: number[],
      action: { type: 'star' | 'unstar' | 'assign-chapter' | 'add-folder' | 'delete'; value?: string | number }
    ) => {
      return wordRepo.bulkActionWords(wordIds, action)
    }
  )

  ipcMain.handle(CH.SPEED_MATCH_CARDS, (_event, count?: number, level?: string, chapter?: string) => {
    return wordRepo.getSpeedMatchPairs(count || 6, level, chapter)
  })

  ipcMain.handle(CH.SPEED_MATCH_SAVE, (_event, score: number, pairsMatched: number, timeSeconds: number) => {
    wordRepo.saveSpeedMatchScore(score, pairsMatched, timeSeconds)
    return true
  })

  ipcMain.handle(CH.SPEED_MATCH_TOP, (_event, limit?: number) => {
    return wordRepo.getTopSpeedMatchScores(limit || 5)
  })

  ipcMain.handle(CH.QUIZ_GENERATE, (_event, options: any) => {
    return generateQuiz(options || {})
  })

  ipcMain.handle(
    CH.STORY_GENERATE,
    async (
      _event,
      options?: {
        level?: string
        count?: number
        source?: 'learning' | 'starred' | 'random'
        chapter?: string
        mode?: 'auto' | 'ai' | 'examples'
        topicHint?: string
      }
    ) => {
      return generateContextStory(options)
    }
  )

  ipcMain.handle(CH.STORY_FETCH_ONLINE, async (_event, topic?: string) => {
    return fetchOnlineArticle(topic)
  })

  ipcMain.handle(CH.STORY_FETCH_URL, async (_event, url: string) => {
    return fetchArticleFromUrl(url)
  })

  ipcMain.handle(CH.RSS_LIST, () => {
    return getRssFeeds()
  })

  ipcMain.handle(CH.RSS_ADD, (_event, name: string, url: string) => {
    return addRssFeed(name, url)
  })

  ipcMain.handle(CH.RSS_DELETE, (_event, id: number) => {
    return deleteRssFeed(id)
  })

  ipcMain.handle(CH.RSS_FETCH_ITEMS, async (_event, url: string, feedName?: string) => {
    return fetchRssFeedItems(url, feedName)
  })

  ipcMain.handle(CH.WORD_GRAPH_GET, async (_event, word: string) => {
    return fetchWordConstellation(word)
  })

  ipcMain.handle(CH.LEECH_WORDS_GET, (_event, minLapses?: number, maxEase?: number) => {
    return wordRepo.getLeechWords(minLapses, maxEase)
  })

  ipcMain.handle(CH.LEECH_RESCUE_WORD, (_event, wordId: number) => {
    return wordRepo.rescueWord(wordId)
  })

  // Collocation Lab & Book / PDF Scanner
  ipcMain.handle(CH.COLLOCATIONS_MINE, async (_event, word: string) => {
    return mineCollocationsAndExamples(word)
  })

  ipcMain.handle(
    CH.BOOK_SCAN_TEXT,
    (_event, text: string, title?: string, options?: { minLength?: number; maxResults?: number }) => {
      return scanTextForVocabulary(text, title, options)
    }
  )

  ipcMain.handle(
    CH.BOOK_SCAN_PDF_BASE64,
    async (_event, base64Data: string, title?: string, options?: { minLength?: number; maxResults?: number }) => {
      const buffer = Buffer.from(base64Data, 'base64')
      return scanPdfBufferForVocabulary(buffer, title, options)
    }
  )

  ipcMain.handle(
    CH.BOOK_PICK_AND_SCAN,
    async (event, options?: { minLength?: number; maxResults?: number }) => {
      const win = BrowserWindow.fromWebContents(event.sender) || undefined
      return pickAndScanBookFile(win, options)
    }
  )

  ipcMain.handle(CH.STORY_LIST_CUSTOM, () => {
    return getUserStories()
  })

  ipcMain.handle(
    CH.STORY_SAVE_CUSTOM,
    (_event, title: string, theme: string, level: string, content: string) => {
      return saveUserStory(title, theme, level, content)
    }
  )

  ipcMain.handle(CH.STORY_DELETE_CUSTOM, (_event, id: number) => {
    return deleteUserStory(id)
  })

  // Packs & Custom Folders
  ipcMain.handle(CH.PACKS_GET, () => {
    return wordRepo.getPacksSummary()
  })

  ipcMain.handle(CH.PACK_WORDS, (_event, pack: string) => {
    return wordRepo.getWordsByPack(pack)
  })

  ipcMain.handle(
    CH.PACK_GENERATE_LIVE,
    async (
      _event,
      options: { topic: string; packName?: string; level?: string; chapter?: string; count?: number; language?: string }
    ) => {
      return generateLiveTopicPack(options)
    }
  )

  ipcMain.handle(CH.FOLDERS_GET, () => {
    return wordRepo.getFolders()
  })

  ipcMain.handle(CH.FOLDER_CREATE, (_event, name: string, description?: string) => {
    return wordRepo.createFolder(name, description || '')
  })

  ipcMain.handle(CH.FOLDER_RENAME, (_event, folderId: number, name: string, description?: string) => {
    return wordRepo.renameFolder(folderId, name, description || '')
  })

  ipcMain.handle(CH.FOLDER_DELETE, (_event, folderId: number) => {
    return wordRepo.deleteFolder(folderId)
  })

  ipcMain.handle(CH.FOLDER_ADD_WORD, (_event, folderId: number, wordId: number) => {
    return wordRepo.addWordToFolder(folderId, wordId)
  })

  ipcMain.handle(CH.FOLDER_REMOVE_WORD, (_event, folderId: number, wordId: number) => {
    return wordRepo.removeWordFromFolder(folderId, wordId)
  })

  ipcMain.handle(CH.FOLDER_WORDS, (_event, folderId: number) => {
    return wordRepo.getFolderWords(folderId)
  })

  ipcMain.handle(CH.WORD_FOLDERS, (_event, wordId: number) => {
    return wordRepo.getWordFolders(wordId)
  })

  // Book Chapters & Etymology Roots
  ipcMain.handle(CH.CHAPTERS_GET, () => {
    return wordRepo.getChapters()
  })

  ipcMain.handle(CH.CHAPTER_CREATE, (_event, name: string, subtitle?: string, bookName?: string) => {
    return wordRepo.createChapter(name, subtitle || '', bookName || '')
  })

  ipcMain.handle(
    CH.CHAPTER_UPDATE,
    (_event, id: number, name: string, subtitle?: string, bookName?: string) => {
      return wordRepo.updateChapter(id, name, subtitle || '', bookName || '')
    }
  )

  ipcMain.handle(CH.CHAPTER_DELETE, (_event, chapterId: number) => {
    return wordRepo.deleteChapter(chapterId)
  })

  ipcMain.handle(CH.CHAPTER_WORDS, (_event, chapterName: string) => {
    return wordRepo.getWordsByChapter(chapterName)
  })

  ipcMain.handle(
    CH.CHAPTER_BULK_ADD,
    async (
      _event,
      chapterName: string,
      rawText: string,
      options?: { defaultLevel?: string; defaultPos?: string }
    ) => {
      const res = wordRepo.bulkAddWordsToChapter(chapterName, rawText, options)
      const chapterWords = wordRepo.getWordsByChapter(chapterName)
      const missingTrans = chapterWords.filter((w) => !w.translation?.trim()).slice(0, 20)
      if (missingTrans.length > 0) {
        await Promise.all(
          missingTrans.map(async (w) => {
            const tr = await translateToNativeLanguage(w.word).catch(() => '')
            if (tr) {
              wordRepo.updateWord({ id: w.id, translation: tr })
            }
          })
        )
      }
      return res
    }
  )

  ipcMain.handle(CH.ROOTS_GET, (_event, chapterFilter?: string) => {
    return wordRepo.getEtymologyRoots(chapterFilter)
  })

  ipcMain.handle(
    CH.ROOTS_ADD_TO_CHAPTER,
    async (
      _event,
      input: {
        chapterName: string
        rootName: string
        rootMeaning: string
        origin?: string
        words?: string[]
      }
    ) => {
      const res = wordRepo.addRootToChapter(
        input.chapterName,
        input.rootName,
        input.rootMeaning,
        input.origin,
        input.words
      )

      // Background auto-enrichment of newly added words
      if (Array.isArray(input.words) && input.words.length > 0) {
        Promise.resolve().then(async () => {
          for (const w of input.words!) {
            try {
              const looked = await lookupWord(w)
              if (looked) {
                const target = wordRepo.getWordByText(w)
                if (target) {
                  wordRepo.updateWord({
                    id: target.id,
                    phonetic: target.phonetic || looked.phonetic,
                    part_of_speech: looked.part_of_speech || target.part_of_speech,
                    meaning: target.meaning.startsWith('Word derived from root') && looked.meaning ? looked.meaning : target.meaning,
                    translation: target.translation || looked.translation,
                    example: target.example || looked.example,
                    level: looked.level || target.level,
                    related_words: target.related_words || looked.synonyms
                  })
                }
              }
            } catch {
              // Ignore background enrichment error
            }
          }
        }).catch(() => {})
      }

      return res
    }
  )

  ipcMain.handle(CH.ROOTS_AUTO_DETECT, async (_event, chapterName?: string) => {
    return await wordRepo.autoDetectRootsForChapter(chapterName)
  })

  ipcMain.handle(CH.ROOTS_DECOMPOSE, async (_event, word: string) => {
    return await decomposeEtymologyRoots(word)
  })

  // Grammar & Inflection Explorer
  ipcMain.handle(
    CH.GRAMMAR_ANALYZE,
    async (_event, word: string, options?: { language?: string; includeAi?: boolean }) => {
      return analyzeWordGrammar(word, options)
    }
  )

  ipcMain.handle(
    CH.GRAMMAR_TOPIC_GENERATE,
    async (_event, options: { topic: string; mode: 'write' | 'cloze'; language?: string }) => {
      return generateTopicPractice(options)
    }
  )

  ipcMain.handle(
    CH.GRAMMAR_TOPIC_CHECK,
    async (
      _event,
      options: { topic: string; prompt?: string; userSentence: string; language?: string }
    ) => {
      return checkTopicSentence(options)
    }
  )

  // AI Conversation & Roleplay Tutor
  ipcMain.handle(CH.TUTOR_SESSIONS_LIST, () => {
    return listTutorSessions()
  })

  ipcMain.handle(
    CH.TUTOR_SESSION_CREATE,
    async (_event, input: { title?: string; scenario: string; level?: string; useDeckWords?: boolean }) => {
      return createTutorSession(input)
    }
  )

  ipcMain.handle(CH.TUTOR_SESSION_GET, (_event, sessionId: number) => {
    return getTutorSession(sessionId)
  })

  ipcMain.handle(CH.TUTOR_SESSION_DELETE, (_event, sessionId: number) => {
    return deleteTutorSession(sessionId)
  })

  ipcMain.handle(CH.TUTOR_SEND_MESSAGE, async (_event, sessionId: number, text: string) => {
    return sendTutorMessage(sessionId, text)
  })

  // Advanced Morpheme Dissection, Visual Root Tree, Mnemonics & Anki Export
  ipcMain.handle(
    CH.MORPHEME_DISSECT,
    (_event, word: string, roots?: string, meaning?: string) => {
      return dissectWordMorphemes(word, roots, meaning)
    }
  )

  ipcMain.handle(
    CH.MORPHEME_MNEMONIC,
    async (_event, word: string, meaning: string, roots?: string, notes?: string) => {
      return await generateWordMnemonic(word, meaning, roots, notes)
    }
  )

  ipcMain.handle(
    CH.MORPHEME_TREE,
    (_event, rootName: string, rootMeaning: string, words: any[]) => {
      return buildRootFamilyTree(rootName, rootMeaning, words)
    }
  )

  ipcMain.handle(
    CH.MORPHEME_PUZZLES,
    async (_event, count?: number, chapterFilter?: string) => {
      return await generateMorphemePuzzles(count, chapterFilter)
    }
  )

  ipcMain.handle(CH.ANKI_EXPORT, async (_event, options?: { chapter?: string; pack?: string }) => {
    return await exportAnkiDeck(options)
  })

  ipcMain.handle(
    CH.ROOTS_DELETE,
    (_event, rootName: string, mode: 'unlink' | 'delete_words' = 'unlink', chapterFilter?: string) => {
      return wordRepo.deleteRoot(rootName, mode, chapterFilter)
    }
  )

  ipcMain.handle(CH.ROOTS_UNLINK_WORD, (_event, wordId: number, rootName: string) => {
    return wordRepo.unlinkWordFromRoot(wordId, rootName)
  })

  // Advanced Suite: Semantic Orbit, Context Writer & Smart Reader
  ipcMain.handle(
    CH.SEMANTIC_ORBIT_GET,
    async (_event, word: string, meaning?: string, pos?: string) => {
      return await getSemanticOrbit(word, meaning, pos)
    }
  )

  ipcMain.handle(
    CH.CONTEXT_EVALUATE,
    async (_event, targetWord: string, userSentence: string, targetPos?: string, targetMeaning?: string) => {
      return await evaluateSentence(targetWord, userSentence, targetPos, targetMeaning)
    }
  )

  ipcMain.handle(
    CH.READER_ANALYZE,
    (_event, text: string, userWords?: any[]) => {
      return analyzeReadingPassage(text, userWords)
    }
  )
}
