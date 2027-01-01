import { contextBridge, ipcRenderer, shell } from 'electron'
import { CH } from '../shared/channels'
import { Word, UserSettings, TsvImportOptions, MilestoneMetricType, UpdateStatus, SyncSnapshot } from '../shared/types'

const api = {
  // Words
  getTodayWords: (limit = 10, level?: string, chapter?: string, pack?: string) =>
    ipcRenderer.invoke(CH.WORDS_TODAY, limit, level, chapter, pack),
  getDueReviews: () => ipcRenderer.invoke(CH.WORDS_DUE),
  searchWords: (q = '', level?: string, status?: string, pack?: string, chapter?: string) =>
    ipcRenderer.invoke(CH.WORDS_SEARCH, q, level, status, pack, chapter),
  addWord: (wordData: Partial<Word>) => ipcRenderer.invoke(CH.WORDS_ADD, wordData),
  updateWord: (wordData: Partial<Word> & { id: number }) => ipcRenderer.invoke(CH.WORDS_UPDATE, wordData),
  deleteWord: (id: number) => ipcRenderer.invoke(CH.WORDS_DELETE, id),
  lookupWord: (word: string, targetLanguage?: string) => ipcRenderer.invoke(CH.WORDS_LOOKUP, word, targetLanguage),
  translateWord: (text: string) => ipcRenderer.invoke(CH.WORDS_TRANSLATE, text),
  getWordById: (id: number) => ipcRenderer.invoke(CH.WORDS_GET_BY_ID, id),
  toggleFavorite: (id: number) => ipcRenderer.invoke(CH.WORDS_TOGGLE_FAVORITE, id),
  saveWordNotes: (id: number, notes: string) => ipcRenderer.invoke(CH.WORDS_SAVE_NOTES, id, notes),
  bulkActionWords: (
    wordIds: number[],
    action: { type: 'star' | 'unstar' | 'assign-chapter' | 'add-folder' | 'delete'; value?: string | number }
  ) => ipcRenderer.invoke(CH.WORDS_BULK_ACTION, wordIds, action),

  // Reviews
  submitReview: (id: number, quality: number, mode = 'flashcard') =>
    ipcRenderer.invoke(CH.REVIEW_SUBMIT, id, quality, mode),
  getReviewHistory: (limit = 20) => ipcRenderer.invoke(CH.REVIEW_HISTORY, limit),
  getCustomDrillWords: (options?: {
    level?: string
    chapter?: string
    pack?: string
    status?: string
    limit?: number
  }) => ipcRenderer.invoke(CH.REVIEW_CUSTOM_DRILL, options),

  // Quiz, Speed Match & Stories
  generateQuiz: (options: {
    mode: 'mcq' | 'typing' | 'listening' | 'context' | 'synonym' | 'mixed'
    count: number
    level?: string
    chapter?: string
    pack?: string
    source?: 'active' | 'chapters' | 'leeches' | 'starred' | 'mastered' | 'all'
  }) => ipcRenderer.invoke(CH.QUIZ_GENERATE, options),
  generateStory: (options?: {
    level?: string
    count?: number
    source?: 'learning' | 'starred' | 'random'
    chapter?: string
    mode?: 'auto' | 'ai' | 'examples'
    topicHint?: string
  }) => ipcRenderer.invoke(CH.STORY_GENERATE, options),
  fetchOnlineArticle: (topic?: string) => ipcRenderer.invoke(CH.STORY_FETCH_ONLINE, topic),
  fetchArticleFromUrl: (url: string) => ipcRenderer.invoke(CH.STORY_FETCH_URL, url),
  getRssFeeds: () => ipcRenderer.invoke(CH.RSS_LIST),
  addRssFeed: (name: string, url: string) => ipcRenderer.invoke(CH.RSS_ADD, name, url),
  deleteRssFeed: (id: number) => ipcRenderer.invoke(CH.RSS_DELETE, id),
  fetchRssFeedItems: (url: string, feedName?: string) => ipcRenderer.invoke(CH.RSS_FETCH_ITEMS, url, feedName),
  getWordConstellation: (word: string) => ipcRenderer.invoke(CH.WORD_GRAPH_GET, word),
  getLeechWords: (minLapses?: number, maxEase?: number) => ipcRenderer.invoke(CH.LEECH_WORDS_GET, minLapses, maxEase),
  rescueWord: (wordId: number) => ipcRenderer.invoke(CH.LEECH_RESCUE_WORD, wordId),
  getUserStories: () => ipcRenderer.invoke(CH.STORY_LIST_CUSTOM),
  saveUserStory: (title: string, theme: string, level: string, content: string) =>
    ipcRenderer.invoke(CH.STORY_SAVE_CUSTOM, title, theme, level, content),
  deleteUserStory: (id: number) => ipcRenderer.invoke(CH.STORY_DELETE_CUSTOM, id),
  getSpeedMatchCards: (count = 6, level?: string, chapter?: string) =>
    ipcRenderer.invoke(CH.SPEED_MATCH_CARDS, count, level, chapter),
  saveSpeedMatchScore: (score: number, pairsMatched: number, timeSeconds: number) =>
    ipcRenderer.invoke(CH.SPEED_MATCH_SAVE, score, pairsMatched, timeSeconds),
  getTopSpeedMatchScores: (limit = 5) =>
    ipcRenderer.invoke(CH.SPEED_MATCH_TOP, limit),

  // Stats
  getStats: () => ipcRenderer.invoke(CH.STATS_OVERVIEW),
  getStreak: () => ipcRenderer.invoke(CH.STATS_STREAK),
  getDailyActivity: (days = 14) => ipcRenderer.invoke(CH.STATS_ACTIVITY, days),
  getStatusDistribution: () => ipcRenderer.invoke(CH.STATS_DISTRIBUTION),
  logStudyMinutes: (minutes: number) => ipcRenderer.invoke(CH.STATS_LOG_MINUTES, minutes),
  getReviewForecast: () => ipcRenderer.invoke(CH.STATS_FORECAST),
  getModeStats: () => ipcRenderer.invoke(CH.STATS_MODE_BREAKDOWN),
  getDimensionStats: () => ipcRenderer.invoke(CH.STATS_DIMENSIONS),
  getAchievements: () => ipcRenderer.invoke(CH.ACHIEVEMENTS_GET),

  // Word Packs & Custom Folders
  getPacksSummary: () => ipcRenderer.invoke(CH.PACKS_GET),
  getWordsByPack: (pack: string) => ipcRenderer.invoke(CH.PACK_WORDS, pack),
  generateLiveTopicPack: (options: {
    topic: string
    packName?: string
    level?: string
    chapter?: string
    count?: number
    language?: string
  }) => ipcRenderer.invoke(CH.PACK_GENERATE_LIVE, options),
  getFolders: () => ipcRenderer.invoke(CH.FOLDERS_GET),
  createFolder: (name: string, description?: string) => ipcRenderer.invoke(CH.FOLDER_CREATE, name, description),
  renameFolder: (folderId: number, name: string, description?: string) =>
    ipcRenderer.invoke(CH.FOLDER_RENAME, folderId, name, description),
  deleteFolder: (folderId: number) => ipcRenderer.invoke(CH.FOLDER_DELETE, folderId),
  addWordToFolder: (folderId: number, wordId: number) => ipcRenderer.invoke(CH.FOLDER_ADD_WORD, folderId, wordId),
  removeWordFromFolder: (folderId: number, wordId: number) => ipcRenderer.invoke(CH.FOLDER_REMOVE_WORD, folderId, wordId),
  getFolderWords: (folderId: number) => ipcRenderer.invoke(CH.FOLDER_WORDS, folderId),
  getWordFolders: (wordId: number) => ipcRenderer.invoke(CH.WORD_FOLDERS, wordId),

  // Book Chapters & Etymology Roots
  getChapters: () => ipcRenderer.invoke(CH.CHAPTERS_GET),
  createChapter: (name: string, subtitle?: string, bookName?: string) =>
    ipcRenderer.invoke(CH.CHAPTER_CREATE, name, subtitle, bookName),
  updateChapter: (id: number, name: string, subtitle?: string, bookName?: string) =>
    ipcRenderer.invoke(CH.CHAPTER_UPDATE, id, name, subtitle, bookName),
  deleteChapter: (chapterId: number) => ipcRenderer.invoke(CH.CHAPTER_DELETE, chapterId),
  getWordsByChapter: (chapterName: string) => ipcRenderer.invoke(CH.CHAPTER_WORDS, chapterName),
  bulkAddWordsToChapter: (
    chapterName: string,
    rawText: string,
    options?: { defaultLevel?: string; defaultPos?: string }
  ) => ipcRenderer.invoke(CH.CHAPTER_BULK_ADD, chapterName, rawText, options),
  getEtymologyRoots: (chapterFilter?: string) => ipcRenderer.invoke(CH.ROOTS_GET, chapterFilter),
  addRootToChapter: (input: {
    chapterName: string
    rootName: string
    rootMeaning: string
    origin?: string
    words?: string[]
  }) => ipcRenderer.invoke(CH.ROOTS_ADD_TO_CHAPTER, input),
  autoDetectRoots: (chapterName?: string) => ipcRenderer.invoke(CH.ROOTS_AUTO_DETECT, chapterName),
  decomposeWordRoots: (word: string) => ipcRenderer.invoke(CH.ROOTS_DECOMPOSE, word),
  deleteRoot: (rootName: string, mode: 'unlink' | 'delete_words' = 'unlink', chapterFilter?: string) =>
    ipcRenderer.invoke(CH.ROOTS_DELETE, rootName, mode, chapterFilter),
  unlinkWordFromRoot: (wordId: number, rootName: string) =>
    ipcRenderer.invoke(CH.ROOTS_UNLINK_WORD, wordId, rootName),

  // Settings
  getSetting: (k: string) => ipcRenderer.invoke(CH.SETTINGS_GET, k),
  getAllSettings: () => ipcRenderer.invoke(CH.SETTINGS_GET_ALL),
  setSetting: (k: string, v: string) => ipcRenderer.invoke(CH.SETTINGS_SET, k, v),
  testConnectivity: () => ipcRenderer.invoke(CH.SETTINGS_TEST_CONNECTIVITY),

  // Accounts, Onboarding & Language Switching
  listAccounts: () => ipcRenderer.invoke(CH.ACCOUNTS_LIST),
  getActiveAccount: () => ipcRenderer.invoke(CH.ACCOUNTS_GET_ACTIVE),
  createAccount: (input: {
    username?: string
    displayName: string
    avatarColor?: string
    nativeLanguage?: string
    targetLanguage?: string
    dailyNewWordsGoal?: number
    selectedLevel?: string
    reuseDefaultIfFresh?: boolean
  }) => ipcRenderer.invoke(CH.ACCOUNTS_CREATE, input),
  updateAccount: (
    accountId: number,
    patch: Partial<{ displayName: string; avatarColor: string; nativeLanguage: string; targetLanguage: string }>
  ) => ipcRenderer.invoke(CH.ACCOUNTS_UPDATE, accountId, patch),
  switchAccount: (accountId: number) => ipcRenderer.invoke(CH.ACCOUNTS_SWITCH, accountId),
  deleteAccount: (accountId: number) => ipcRenderer.invoke(CH.ACCOUNTS_DELETE, accountId),
  completeOnboarding: () => ipcRenderer.invoke(CH.ACCOUNTS_COMPLETE_ONBOARDING),
  switchTargetLanguage: (languageInput: string) => ipcRenderer.invoke(CH.LANGUAGE_SWITCH, languageInput),
  getLanguageTracks: (accountId?: number) => ipcRenderer.invoke(CH.LANGUAGE_TRACKS, accountId),

  // Import / Export & Reset
  exportData: () => ipcRenderer.invoke(CH.DATA_EXPORT),
  importData: (jsonStr: string) => ipcRenderer.invoke(CH.DATA_IMPORT, jsonStr),
  importCsv: (csvStr: string) => ipcRenderer.invoke(CH.CSV_IMPORT, csvStr),
  importTsv: (tsvStr: string, options?: TsvImportOptions) => ipcRenderer.invoke(CH.TSV_IMPORT, tsvStr, options),
  importApkg: (base64Data: string, options?: TsvImportOptions) => ipcRenderer.invoke(CH.APKG_IMPORT, base64Data, options),
  clearAllData: () => ipcRenderer.invoke(CH.DATA_CLEAR_ALL),
  uninstallAppCompletely: () => ipcRenderer.invoke(CH.APP_UNINSTALL_ALL),

  // Local Wi-Fi / Offline Sync (No Cloud)
  startLocalSyncServer: (port?: number) => ipcRenderer.invoke(CH.SYNC_SERVER_START, port),
  stopLocalSyncServer: () => ipcRenderer.invoke(CH.SYNC_SERVER_STOP),
  getLocalSyncServerStatus: () => ipcRenderer.invoke(CH.SYNC_SERVER_STATUS),
  exportSyncSnapshot: () => ipcRenderer.invoke(CH.SYNC_EXPORT_SNAPSHOT),
  mergeSyncSnapshot: (snapshot: SyncSnapshot) => ipcRenderer.invoke(CH.SYNC_MERGE_SNAPSHOT, snapshot),
  syncWithDesktopLan: async (_url: string, _pin: string) => {
    throw new Error('Use Mobile Sync client from Android to connect to Desktop LAN server.')
  },
  sendTestNotification: () => ipcRenderer.invoke(CH.NOTIF_SEND_TEST),
  synthesizeSpeech: (text: string, lang?: string, rate?: number, voiceId?: string) =>
    ipcRenderer.invoke(CH.TTS_SYNTHESIZE, text, lang, rate, voiceId),

  // Window Controls & Mini Widget
  minimizeWindow: () => ipcRenderer.invoke(CH.WINDOW_MINIMIZE),
  maximizeWindow: () => ipcRenderer.invoke(CH.WINDOW_MAXIMIZE),
  closeWindow: () => ipcRenderer.invoke(CH.WINDOW_CLOSE),
  isMaximized: () => ipcRenderer.invoke(CH.WINDOW_IS_MAXIMIZED),
  toggleFloatingWidget: () => ipcRenderer.invoke(CH.WIDGET_TOGGLE),
  closeFloatingWidget: () => ipcRenderer.invoke(CH.WIDGET_CLOSE),

  // Global Quick Capture Window
  openQuickCapture: (initialWord?: string) => ipcRenderer.invoke(CH.CAPTURE_OPEN, initialWord),
  closeQuickCapture: () => ipcRenderer.invoke(CH.CAPTURE_CLOSE),
  getCaptureCandidate: () => ipcRenderer.invoke(CH.CAPTURE_GET_CLIPBOARD),
  onCaptureWordEvent: (cb: (word: string) => void) => {
    const handler = (_event: any, word: string) => cb(word)
    ipcRenderer.on(CH.CAPTURE_EVENT_WORD, handler)
    return () => ipcRenderer.removeListener(CH.CAPTURE_EVENT_WORD, handler)
  },

  // Study Roadmap Plans & Custom Milestones
  getStudyPlans: () => ipcRenderer.invoke(CH.PLANS_LIST),
  createStudyPlan: (title: string, targetDate: string, targetWords: number, bookName?: string) =>
    ipcRenderer.invoke(CH.PLAN_CREATE, title, targetDate, targetWords, bookName),
  deleteStudyPlan: (id: number) => ipcRenderer.invoke(CH.PLAN_DELETE, id),
  getCustomMilestones: () => ipcRenderer.invoke(CH.MILESTONES_LIST),
  createCustomMilestone: (title: string, metricType: MilestoneMetricType, targetValue: number) =>
    ipcRenderer.invoke(CH.MILESTONE_CREATE, title, metricType, targetValue),
  deleteCustomMilestone: (id: number) => ipcRenderer.invoke(CH.MILESTONE_DELETE, id),

  // Collocation Lab & Book / PDF Scanner
  mineCollocations: (word: string) => ipcRenderer.invoke(CH.COLLOCATIONS_MINE, word),
  scanBookText: (text: string, title?: string, options?: { minLength?: number; maxResults?: number }) =>
    ipcRenderer.invoke(CH.BOOK_SCAN_TEXT, text, title, options),
  scanPdfBase64: (base64Data: string, title?: string, options?: { minLength?: number; maxResults?: number }) =>
    ipcRenderer.invoke(CH.BOOK_SCAN_PDF_BASE64, base64Data, title, options),
  pickAndScanBookFile: (options?: { minLength?: number; maxResults?: number }) =>
    ipcRenderer.invoke(CH.BOOK_PICK_AND_SCAN, options),

  // Grammar & Inflection Explorer
  analyzeWordGrammar: (word: string, options?: { language?: string; includeAi?: boolean }) =>
    ipcRenderer.invoke(CH.GRAMMAR_ANALYZE, word, options),
  generateTopicPractice: (options: { topic: string; mode: 'write' | 'cloze'; language?: string }) =>
    ipcRenderer.invoke(CH.GRAMMAR_TOPIC_GENERATE, options),
  checkTopicSentence: (options: {
    topic: string
    prompt?: string
    userSentence: string
    language?: string
  }) => ipcRenderer.invoke(CH.GRAMMAR_TOPIC_CHECK, options),

  // AI Conversation & Roleplay Tutor
  listTutorSessions: () => ipcRenderer.invoke(CH.TUTOR_SESSIONS_LIST),
  createTutorSession: (input: { title?: string; scenario: string; level?: string; useDeckWords?: boolean }) =>
    ipcRenderer.invoke(CH.TUTOR_SESSION_CREATE, input),
  getTutorSession: (sessionId: number) => ipcRenderer.invoke(CH.TUTOR_SESSION_GET, sessionId),
  deleteTutorSession: (sessionId: number) => ipcRenderer.invoke(CH.TUTOR_SESSION_DELETE, sessionId),
  sendTutorMessage: (sessionId: number, text: string) => ipcRenderer.invoke(CH.TUTOR_SEND_MESSAGE, sessionId, text),

  // Advanced Morpheme Engine, Visual Root Tree, Mnemonics & Anki Exporter
  dissectMorphemes: (word: string, roots?: string, meaning?: string) =>
    ipcRenderer.invoke(CH.MORPHEME_DISSECT, word, roots, meaning),
  generateMnemonic: (word: string, meaning: string, roots?: string, notes?: string) =>
    ipcRenderer.invoke(CH.MORPHEME_MNEMONIC, word, meaning, roots, notes),
  getRootFamilyTree: (rootName: string, rootMeaning: string, words: Word[]) =>
    ipcRenderer.invoke(CH.MORPHEME_TREE, rootName, rootMeaning, words),
  getMorphemePuzzles: (count?: number, chapterFilter?: string) =>
    ipcRenderer.invoke(CH.MORPHEME_PUZZLES, count, chapterFilter),
  exportAnkiDeck: (options?: { chapter?: string; pack?: string }) =>
    ipcRenderer.invoke(CH.ANKI_EXPORT, options),

  // Advanced Suite: Semantic Orbit, Context Writer & Smart Reader
  getSemanticOrbit: (word: string, meaning?: string, pos?: string) =>
    ipcRenderer.invoke(CH.SEMANTIC_ORBIT_GET, word, meaning, pos),
  evaluateContextSentence: (targetWord: string, userSentence: string, targetPos?: string, targetMeaning?: string) =>
    ipcRenderer.invoke(CH.CONTEXT_EVALUATE, targetWord, userSentence, targetPos, targetMeaning),
  analyzeReadingPassage: (text: string, userWords?: any[]) =>
    ipcRenderer.invoke(CH.READER_ANALYZE, text, userWords),

  // Software Updates & Releases (GitHub Actions Update Receiver)
  checkForUpdates: (): Promise<UpdateStatus> => ipcRenderer.invoke(CH.UPDATER_CHECK),
  getUpdateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke(CH.UPDATER_GET_STATUS),
  quitAndInstall: (): Promise<void> => ipcRenderer.invoke(CH.UPDATER_QUIT_AND_INSTALL),
  onUpdaterStatus: (callback: (status: UpdateStatus) => void) => {
    const handler = (_event: any, status: UpdateStatus) => callback(status)
    ipcRenderer.on(CH.UPDATER_STATUS_EVENT, handler)
    return () => ipcRenderer.removeListener(CH.UPDATER_STATUS_EVENT, handler)
  },
  openExternal: (url: string) => shell.openExternal(url),

  // Visual Thought Studio
  generateVisualImage: (payload: { prompt: string; style?: string }) =>
    ipcRenderer.invoke(CH.VISUAL_GENERATE_IMAGE, payload),
  searchWebImages: (query: string) => ipcRenderer.invoke(CH.VISUAL_SEARCH_IMAGES, query),
  analyzeVisualThoughts: (payload: {
    imageTitle: string
    prompt?: string
    thoughts: string
    targetWords?: string[]
  }) => ipcRenderer.invoke(CH.VISUAL_ANALYZE_THOUGHTS, payload),
  listVisualEntries: () => ipcRenderer.invoke(CH.VISUAL_LIST_ENTRIES),
  saveVisualEntry: (payload: any) => ipcRenderer.invoke(CH.VISUAL_SAVE_ENTRY, payload),
  deleteVisualEntry: (id: number) => ipcRenderer.invoke(CH.VISUAL_DELETE_ENTRY, id),

  // Adaptive AI Micro-Podcast & Listening Lab
  generatePodcastEpisode: (payload: { topic?: string; level?: string; useDueWords?: boolean }) =>
    ipcRenderer.invoke(CH.PODCAST_GENERATE, payload),
  listPodcastEpisodes: () => ipcRenderer.invoke(CH.PODCAST_LIST),
  deletePodcastEpisode: (id: number) => ipcRenderer.invoke(CH.PODCAST_DELETE, id)
}

// Doodle-Desk compatible electronAPI interface
const electronAPI = {
  checkForUpdates: () => ipcRenderer.invoke(CH.UPDATER_CHECK),
  getUpdateStatus: () => ipcRenderer.invoke(CH.UPDATER_GET_STATUS),
  quitAndInstall: () => ipcRenderer.invoke(CH.UPDATER_QUIT_AND_INSTALL),
  openExternal: (url: string) => shell.openExternal(url),
  on: (channel: string, callback: (...args: any[]) => void) => {
    const validChannels = [CH.UPDATER_STATUS_EVENT, 'updater:status']
    if (validChannels.includes(channel)) {
      const sub = (_event: any, ...args: any[]) => callback(...args)
      ipcRenderer.on(channel, sub)
      return () => ipcRenderer.removeListener(channel, sub)
    }
    return () => {}
  }
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('electronAPI', electronAPI)

export type Api = typeof api
export type ElectronAPI = typeof electronAPI
