export const CH = {
  // Words
  WORDS_TODAY: 'words:today',
  WORDS_DUE: 'words:due',
  WORDS_SEARCH: 'words:search',
  WORDS_ADD: 'words:add',
  WORDS_UPDATE: 'words:update',
  WORDS_DELETE: 'words:delete',
  WORDS_LOOKUP: 'words:lookup',
  WORDS_TRANSLATE: 'words:translate',
  WORDS_GET_BY_ID: 'words:get-by-id',
  WORDS_TOGGLE_FAVORITE: 'words:toggle-favorite',
  WORDS_SAVE_NOTES: 'words:save-notes',
  WORDS_BULK_ACTION: 'words:bulk-action',

  // Reviews & SRS
  REVIEW_SUBMIT: 'review:submit',
  REVIEW_HISTORY: 'review:history',
  REVIEW_CUSTOM_DRILL: 'review:custom-drill',

  // Quiz & Speed Match
  QUIZ_GENERATE: 'quiz:generate',
  SPEED_MATCH_CARDS: 'speed-match:cards',
  SPEED_MATCH_SAVE: 'speed-match:save',
  SPEED_MATCH_TOP: 'speed-match:top',
  NOTIF_SEND_TEST: 'notif:send-test',

  // Stats & Gamification
  STATS_OVERVIEW: 'stats:overview',
  STATS_STREAK: 'stats:streak',
  STATS_ACTIVITY: 'stats:activity',
  STATS_DISTRIBUTION: 'stats:distribution',
  STATS_LOG_MINUTES: 'stats:log-minutes',
  STATS_FORECAST: 'stats:forecast',
  STATS_MODE_BREAKDOWN: 'stats:mode-breakdown',
  STATS_DIMENSIONS: 'stats:dimensions',
  ACHIEVEMENTS_GET: 'achievements:get',

  // Word Packs & Custom Folders
  PACKS_GET: 'packs:get',
  PACK_WORDS: 'packs:words',
  PACK_GENERATE_LIVE: 'packs:generate-live',
  FOLDERS_GET: 'folders:get',
  FOLDER_CREATE: 'folders:create',
  FOLDER_RENAME: 'folders:rename',
  FOLDER_DELETE: 'folders:delete',
  FOLDER_ADD_WORD: 'folders:add-word',
  FOLDER_REMOVE_WORD: 'folders:remove-word',
  FOLDER_WORDS: 'folders:words',
  WORD_FOLDERS: 'folders:by-word',

  // Book Chapters & Etymology Roots
  CHAPTERS_GET: 'chapters:get',
  CHAPTER_CREATE: 'chapters:create',
  CHAPTER_UPDATE: 'chapters:update',
  CHAPTER_DELETE: 'chapters:delete',
  CHAPTER_WORDS: 'chapters:words',
  CHAPTER_BULK_ADD: 'chapters:bulk-add',
  ROOTS_GET: 'roots:get',
  ROOTS_ADD_TO_CHAPTER: 'roots:add-to-chapter',
  ROOTS_AUTO_DETECT: 'roots:auto-detect',
  ROOTS_DECOMPOSE: 'roots:decompose',
  ROOTS_DELETE: 'roots:delete',
  ROOTS_UNLINK_WORD: 'roots:unlink-word',
  MORPHEME_DISSECT: 'morphemes:dissect',
  MORPHEME_MNEMONIC: 'morphemes:mnemonic',
  MORPHEME_TREE: 'morphemes:tree',
  MORPHEME_PUZZLES: 'morphemes:puzzles',
  ANKI_EXPORT: 'data:anki-export',

  // Advanced Suite: Semantic Orbit, Context Writer & Smart Reader
  SEMANTIC_ORBIT_GET: 'semantic:orbit-get',
  CONTEXT_EVALUATE: 'context:evaluate',
  READER_ANALYZE: 'reader:analyze',

  // Context Stories & Live Web/RSS Reader
  STORY_GENERATE: 'story:generate',
  STORY_FETCH_ONLINE: 'story:fetch-online',
  STORY_FETCH_URL: 'story:fetch-url',
  STORY_LIST_CUSTOM: 'story:list-custom',
  STORY_SAVE_CUSTOM: 'story:save-custom',
  STORY_DELETE_CUSTOM: 'story:delete-custom',
  RSS_LIST: 'rss:list',
  RSS_ADD: 'rss:add',
  RSS_DELETE: 'rss:delete',
  RSS_FETCH_ITEMS: 'rss:fetch-items',

  // Word Graph & Leech Rescue
  WORD_GRAPH_GET: 'words:constellation',
  LEECH_WORDS_GET: 'words:leeches',
  LEECH_RESCUE_WORD: 'words:rescue',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_SET: 'settings:set',
  SETTINGS_TEST_CONNECTIVITY: 'settings:test-connectivity',

  // Import / Export
  DATA_EXPORT: 'data:export',
  DATA_IMPORT: 'data:import',
  CSV_IMPORT: 'data:import-csv',
  TSV_IMPORT: 'data:import-tsv',
  APKG_IMPORT: 'data:import-apkg',
  DATA_CLEAR_ALL: 'data:clear-all',
  APP_UNINSTALL_ALL: 'app:uninstall-all',

  // Local Wi-Fi / Offline Sync (No Cloud)
  SYNC_SERVER_START: 'sync:server-start',
  SYNC_SERVER_STOP: 'sync:server-stop',
  SYNC_SERVER_STATUS: 'sync:server-status',
  SYNC_EXPORT_SNAPSHOT: 'sync:export-snapshot',
  SYNC_MERGE_SNAPSHOT: 'sync:merge-snapshot',

  // Window controls, Mini Widget & Global Quick Capture
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  WIDGET_TOGGLE: 'widget:toggle',
  WIDGET_CLOSE: 'widget:close',
  CAPTURE_OPEN: 'capture:open',
  CAPTURE_CLOSE: 'capture:close',
  CAPTURE_GET_CLIPBOARD: 'capture:get-clipboard',
  CAPTURE_EVENT_WORD: 'capture:event-word',

  // Roadmap Plans & Custom Milestones
  PLANS_LIST: 'roadmap:plans-list',
  PLAN_CREATE: 'roadmap:plan-create',
  PLAN_DELETE: 'roadmap:plan-delete',
  MILESTONES_LIST: 'roadmap:milestones-list',
  MILESTONE_CREATE: 'roadmap:milestone-create',
  MILESTONE_DELETE: 'roadmap:milestone-delete',

  // Collocation Lab & Book/PDF Scanner
  COLLOCATIONS_MINE: 'lab:collocations-mine',
  BOOK_SCAN_TEXT: 'scanner:scan-text',
  BOOK_SCAN_PDF_BASE64: 'scanner:scan-pdf-base64',
  BOOK_PICK_AND_SCAN: 'scanner:pick-and-scan',

  // Accounts, Onboarding & Language Switching
  ACCOUNTS_LIST: 'accounts:list',
  ACCOUNTS_GET_ACTIVE: 'accounts:get-active',
  ACCOUNTS_CREATE: 'accounts:create',
  ACCOUNTS_UPDATE: 'accounts:update',
  ACCOUNTS_SWITCH: 'accounts:switch',
  ACCOUNTS_DELETE: 'accounts:delete',
  ACCOUNTS_COMPLETE_ONBOARDING: 'accounts:complete-onboarding',
  LANGUAGE_SWITCH: 'language:switch',
  LANGUAGE_TRACKS: 'language:tracks',

  // Grammar & Inflection Explorer + AI Conversation Tutor
  GRAMMAR_ANALYZE: 'grammar:analyze',
  TUTOR_SESSIONS_LIST: 'tutor:sessions-list',
  TUTOR_SESSION_CREATE: 'tutor:session-create',
  TUTOR_SESSION_GET: 'tutor:session-get',
  TUTOR_SESSION_DELETE: 'tutor:session-delete',
  TUTOR_SEND_MESSAGE: 'tutor:send-message',

  // Software Updates & Releases (GitHub Actions Update Receiver)
  UPDATER_CHECK: 'updater:check',

  // Neural Human TTS
  TTS_SYNTHESIZE: 'tts:synthesize',
  UPDATER_GET_STATUS: 'updater:get-status',
  UPDATER_QUIT_AND_INSTALL: 'updater:quit-and-install',
  UPDATER_STATUS_EVENT: 'updater:status',

  // Visual Thought Studio
  VISUAL_GENERATE_IMAGE: 'visual:generate-image',
  VISUAL_SEARCH_IMAGES: 'visual:search-images',
  VISUAL_ANALYZE_THOUGHTS: 'visual:analyze-thoughts',
  VISUAL_LIST_ENTRIES: 'visual:list-entries',
  VISUAL_SAVE_ENTRY: 'visual:save-entry',
  VISUAL_DELETE_ENTRY: 'visual:delete-entry',

  // Adaptive AI Micro-Podcast & Listening Lab
  PODCAST_GENERATE: 'podcast:generate',
  PODCAST_LIST: 'podcast:list',
  PODCAST_DELETE: 'podcast:delete',

  // AI Grammar Topic Practice
  GRAMMAR_TOPIC_GENERATE: 'grammar:topic-generate',
  GRAMMAR_TOPIC_CHECK: 'grammar:topic-check'
} as const
