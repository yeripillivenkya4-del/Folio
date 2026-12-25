import { getDb } from './connection'
import { DEFAULT_SETTINGS } from '../../shared/constants'
import { getDefaultSpeechLangForTarget } from '../../shared/languages'

function tableHasColumn(db: ReturnType<typeof getDb>, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  return cols.some((c) => c.name === column)
}

export function runMigrations(): void {
  const db = getDb()

  // Core account & preference tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      username        TEXT NOT NULL UNIQUE,
      display_name    TEXT NOT NULL,
      avatar_color    TEXT DEFAULT '#18181b',
      native_language TEXT DEFAULT 'English',
      target_language TEXT DEFAULT 'en',
      created_at      TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS account_settings (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      key        TEXT NOT NULL,
      value      TEXT,
      PRIMARY KEY (account_id, key)
    );
  `)

  // Ensure initial tables exist for brand-new databases
  db.exec(`
    CREATE TABLE IF NOT EXISTS words (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id     INTEGER NOT NULL DEFAULT 1,
      language       TEXT NOT NULL DEFAULT 'en',
      word           TEXT NOT NULL,
      phonetic       TEXT,
      part_of_speech TEXT,
      meaning        TEXT NOT NULL,
      translation    TEXT,
      example        TEXT,
      level          TEXT DEFAULT 'A1',
      pack           TEXT,
      is_custom      INTEGER DEFAULT 0,
      is_favorite    INTEGER DEFAULT 0,
      notes          TEXT,
      chapter        TEXT DEFAULT '',
      roots          TEXT DEFAULT '',
      related_words  TEXT DEFAULT '',
      created_at     TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, language, word)
    );

    CREATE TABLE IF NOT EXISTS progress (
      word_id        INTEGER PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
      status         TEXT DEFAULT 'new',
      repetitions    INTEGER DEFAULT 0,
      ease_factor    REAL DEFAULT 2.5,
      interval_days  INTEGER DEFAULT 0,
      due_date       TEXT,
      lapses         INTEGER DEFAULT 0,
      first_seen     TEXT,
      last_reviewed  TEXT
    );

    CREATE TABLE IF NOT EXISTS review_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      word_id     INTEGER REFERENCES words(id) ON DELETE CASCADE,
      quality     INTEGER,
      mode        TEXT,
      reviewed_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS daily_stats (
      account_id INTEGER NOT NULL DEFAULT 1,
      language   TEXT NOT NULL DEFAULT 'en',
      date       TEXT NOT NULL,
      new_words  INTEGER DEFAULT 0,
      reviews    INTEGER DEFAULT 0,
      correct    INTEGER DEFAULT 0,
      minutes    INTEGER DEFAULT 0,
      PRIMARY KEY (account_id, language, date)
    );

    CREATE TABLE IF NOT EXISTS speed_match_scores (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id    INTEGER NOT NULL DEFAULT 1,
      language      TEXT NOT NULL DEFAULT 'en',
      score         INTEGER NOT NULL,
      pairs_matched INTEGER NOT NULL,
      time_seconds  INTEGER NOT NULL,
      created_at    TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS collections (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id  INTEGER NOT NULL DEFAULT 1,
      language    TEXT NOT NULL DEFAULT 'en',
      name        TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at  TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, language, name)
    );

    CREATE TABLE IF NOT EXISTS word_collections (
      collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      word_id       INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
      added_at      TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (collection_id, word_id)
    );

    CREATE TABLE IF NOT EXISTS user_stories (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language   TEXT NOT NULL DEFAULT 'en',
      title      TEXT NOT NULL,
      theme      TEXT DEFAULT 'Custom',
      level      TEXT DEFAULT 'Mixed',
      content    TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language   TEXT NOT NULL DEFAULT 'en',
      name       TEXT NOT NULL,
      subtitle   TEXT DEFAULT '',
      book_name  TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, language, name)
    );

    CREATE TABLE IF NOT EXISTS rss_feeds (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language   TEXT NOT NULL DEFAULT 'en',
      name       TEXT NOT NULL,
      url        TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, language, url)
    );

    CREATE TABLE IF NOT EXISTS study_plans (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id   INTEGER NOT NULL DEFAULT 1,
      language     TEXT NOT NULL DEFAULT 'en',
      title        TEXT NOT NULL,
      target_date  TEXT NOT NULL,
      target_words INTEGER NOT NULL,
      book_name    TEXT DEFAULT '',
      created_at   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS custom_milestones (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id   INTEGER NOT NULL DEFAULT 1,
      language     TEXT NOT NULL DEFAULT 'en',
      title        TEXT NOT NULL,
      metric_type  TEXT NOT NULL,
      target_value INTEGER NOT NULL,
      created_at   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tutor_sessions (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id     INTEGER NOT NULL DEFAULT 1,
      language       TEXT NOT NULL DEFAULT 'en',
      title          TEXT NOT NULL,
      scenario       TEXT NOT NULL,
      level          TEXT DEFAULT 'B1',
      use_deck_words INTEGER DEFAULT 1,
      created_at     TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at     TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tutor_messages (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id         INTEGER NOT NULL REFERENCES tutor_sessions(id) ON DELETE CASCADE,
      role               TEXT NOT NULL,
      content            TEXT NOT NULL,
      native_translation TEXT DEFAULT '',
      grammar_feedback   TEXT DEFAULT '',
      vocabulary_json    TEXT DEFAULT '[]',
      suggestions_json   TEXT DEFAULT '[]',
      created_at         TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `)

  // Safe column additions for intermediate schemas
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql)
    } catch {
      // Column already exists
    }
  }

  safeAlter(`ALTER TABLE words ADD COLUMN is_favorite INTEGER DEFAULT 0;`)
  safeAlter(`ALTER TABLE words ADD COLUMN notes TEXT;`)
  safeAlter(`ALTER TABLE words ADD COLUMN chapter TEXT DEFAULT '';`)
  safeAlter(`ALTER TABLE words ADD COLUMN roots TEXT DEFAULT '';`)
  safeAlter(`ALTER TABLE words ADD COLUMN related_words TEXT DEFAULT '';`)

  safeAlter(`ALTER TABLE speed_match_scores ADD COLUMN account_id INTEGER NOT NULL DEFAULT 1;`)
  safeAlter(`ALTER TABLE speed_match_scores ADD COLUMN language TEXT NOT NULL DEFAULT 'en';`)
  safeAlter(`ALTER TABLE user_stories ADD COLUMN account_id INTEGER NOT NULL DEFAULT 1;`)
  safeAlter(`ALTER TABLE user_stories ADD COLUMN language TEXT NOT NULL DEFAULT 'en';`)
  safeAlter(`ALTER TABLE study_plans ADD COLUMN account_id INTEGER NOT NULL DEFAULT 1;`)
  safeAlter(`ALTER TABLE study_plans ADD COLUMN language TEXT NOT NULL DEFAULT 'en';`)
  safeAlter(`ALTER TABLE custom_milestones ADD COLUMN account_id INTEGER NOT NULL DEFAULT 1;`)
  safeAlter(`ALTER TABLE custom_milestones ADD COLUMN language TEXT NOT NULL DEFAULT 'en';`)

  // Upgrade legacy single-user / single-language tables preserving all existing IDs and progress links
  const needsWordsRebuild = !tableHasColumn(db, 'words', 'account_id') || !tableHasColumn(db, 'words', 'language')
  const needsDailyRebuild = !tableHasColumn(db, 'daily_stats', 'account_id') || !tableHasColumn(db, 'daily_stats', 'language')
  const needsCollectionsRebuild = !tableHasColumn(db, 'collections', 'account_id') || !tableHasColumn(db, 'collections', 'language')
  const needsChaptersRebuild = !tableHasColumn(db, 'chapters', 'account_id') || !tableHasColumn(db, 'chapters', 'language')
  const needsRssRebuild = !tableHasColumn(db, 'rss_feeds', 'account_id') || !tableHasColumn(db, 'rss_feeds', 'language')

  if (needsWordsRebuild || needsDailyRebuild || needsCollectionsRebuild || needsChaptersRebuild || needsRssRebuild) {
    // PRAGMA foreign_keys must be modified outside a transaction
    db.pragma('foreign_keys = OFF')
    try {
      const migrateTx = db.transaction(() => {
        if (needsWordsRebuild) {
          db.exec(`
            CREATE TABLE words_v2 (
              id             INTEGER PRIMARY KEY AUTOINCREMENT,
              account_id     INTEGER NOT NULL DEFAULT 1,
              language       TEXT NOT NULL DEFAULT 'en',
              word           TEXT NOT NULL,
              phonetic       TEXT,
              part_of_speech TEXT,
              meaning        TEXT NOT NULL,
              translation    TEXT,
              example        TEXT,
              level          TEXT DEFAULT 'A1',
              pack           TEXT,
              is_custom      INTEGER DEFAULT 0,
              is_favorite    INTEGER DEFAULT 0,
              notes          TEXT,
              chapter        TEXT DEFAULT '',
              roots          TEXT DEFAULT '',
              related_words  TEXT DEFAULT '',
              created_at     TEXT DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(account_id, language, word)
            );
            INSERT INTO words_v2 (
              id, account_id, language, word, phonetic, part_of_speech, meaning, translation, example,
              level, pack, is_custom, is_favorite, notes, chapter, roots, related_words, created_at
            )
            SELECT
              id, 1, 'en', word, phonetic, part_of_speech, meaning, translation, example,
              level, pack, is_custom, COALESCE(is_favorite, 0), notes, COALESCE(chapter, ''),
              COALESCE(roots, ''), COALESCE(related_words, ''), created_at
            FROM words;
            DROP TABLE words;
            ALTER TABLE words_v2 RENAME TO words;
          `)
        }

        if (needsDailyRebuild) {
          db.exec(`
            CREATE TABLE daily_stats_v2 (
              account_id INTEGER NOT NULL DEFAULT 1,
              language   TEXT NOT NULL DEFAULT 'en',
              date       TEXT NOT NULL,
              new_words  INTEGER DEFAULT 0,
              reviews    INTEGER DEFAULT 0,
              correct    INTEGER DEFAULT 0,
              minutes    INTEGER DEFAULT 0,
              PRIMARY KEY (account_id, language, date)
            );
            INSERT INTO daily_stats_v2 (account_id, language, date, new_words, reviews, correct, minutes)
            SELECT 1, 'en', date, new_words, reviews, correct, minutes FROM daily_stats;
            DROP TABLE daily_stats;
            ALTER TABLE daily_stats_v2 RENAME TO daily_stats;
          `)
        }

        if (needsCollectionsRebuild) {
          db.exec(`
            CREATE TABLE collections_v2 (
              id          INTEGER PRIMARY KEY AUTOINCREMENT,
              account_id  INTEGER NOT NULL DEFAULT 1,
              language    TEXT NOT NULL DEFAULT 'en',
              name        TEXT NOT NULL,
              description TEXT DEFAULT '',
              created_at  TEXT DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(account_id, language, name)
            );
            INSERT INTO collections_v2 (id, account_id, language, name, description, created_at)
            SELECT id, 1, 'en', name, description, created_at FROM collections;
            DROP TABLE collections;
            ALTER TABLE collections_v2 RENAME TO collections;
          `)
        }

        if (needsChaptersRebuild) {
          db.exec(`
            CREATE TABLE chapters_v2 (
              id         INTEGER PRIMARY KEY AUTOINCREMENT,
              account_id INTEGER NOT NULL DEFAULT 1,
              language   TEXT NOT NULL DEFAULT 'en',
              name       TEXT NOT NULL,
              subtitle   TEXT DEFAULT '',
              book_name  TEXT DEFAULT '',
              sort_order INTEGER DEFAULT 0,
              created_at TEXT DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(account_id, language, name)
            );
            INSERT INTO chapters_v2 (id, account_id, language, name, subtitle, book_name, sort_order, created_at)
            SELECT id, 1, 'en', name, subtitle, book_name, sort_order, created_at FROM chapters;
            DROP TABLE chapters;
            ALTER TABLE chapters_v2 RENAME TO chapters;
          `)
        }

        if (needsRssRebuild) {
          db.exec(`
            CREATE TABLE rss_feeds_v2 (
              id         INTEGER PRIMARY KEY AUTOINCREMENT,
              account_id INTEGER NOT NULL DEFAULT 1,
              language   TEXT NOT NULL DEFAULT 'en',
              name       TEXT NOT NULL,
              url        TEXT NOT NULL,
              created_at TEXT DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(account_id, language, url)
            );
            INSERT INTO rss_feeds_v2 (id, account_id, language, name, url, created_at)
            SELECT id, 1, 'en', name, url, created_at FROM rss_feeds;
            DROP TABLE rss_feeds;
            ALTER TABLE rss_feeds_v2 RENAME TO rss_feeds;
          `)
        }
      })
      migrateTx()
    } finally {
      db.pragma('foreign_keys = ON')
    }
  }

  // Ensure indexes exist after rebuild
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_progress_due ON progress(due_date);
    CREATE INDEX IF NOT EXISTS idx_progress_status ON progress(status);
    CREATE INDEX IF NOT EXISTS idx_words_level ON words(level);
    CREATE INDEX IF NOT EXISTS idx_words_word ON words(word);
    CREATE INDEX IF NOT EXISTS idx_words_scope ON words(account_id, language);
    CREATE INDEX IF NOT EXISTS idx_words_chapter ON words(account_id, language, chapter);
    CREATE INDEX IF NOT EXISTS idx_words_pack ON words(account_id, language, pack);
    CREATE INDEX IF NOT EXISTS idx_words_favorite ON words(account_id, language, is_favorite);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_words_scope_lower ON words(account_id, language, LOWER(word));
    CREATE INDEX IF NOT EXISTS idx_review_log_word ON review_log(word_id);
    CREATE INDEX IF NOT EXISTS idx_review_log_date ON review_log(reviewed_at);
    CREATE INDEX IF NOT EXISTS idx_daily_stats_scope ON daily_stats(account_id, language, date);
  `)

  // Ensure advanced columns exist on words table
  if (!tableHasColumn(db, 'words', 'mnemonic')) {
    db.exec(`ALTER TABLE words ADD COLUMN mnemonic TEXT DEFAULT ''`)
  }
  if (!tableHasColumn(db, 'words', 'morphemes')) {
    db.exec(`ALTER TABLE words ADD COLUMN morphemes TEXT DEFAULT ''`)
  }

  // Ensure default account #1 exists and preserve legacy settings cleanly
  const accountCountRow = db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number }
  if ((accountCountRow?.cnt || 0) === 0) {
    const legacyNativeRow = db
      .prepare(`SELECT value FROM settings WHERE key = 'nativeLanguage'`)
      .get() as { value: string } | undefined
    const nativeLang = legacyNativeRow?.value || DEFAULT_SETTINGS.nativeLanguage
    const targetLang = DEFAULT_SETTINGS.targetLanguage || 'en'

    db.prepare(`
      INSERT INTO accounts (id, username, display_name, avatar_color, native_language, target_language)
      VALUES (1, 'learner', 'Learner', '#18181b', ?, ?)
    `).run(nativeLang, targetLang)

    // Migrate legacy settings keys (excluding global meta keys) into account_settings for account #1
    const legacyRows = db
      .prepare(`SELECT key, value FROM settings WHERE key NOT IN ('activeAccountId', 'onboardingCompleted')`)
      .all() as Array<{ key: string; value: string }>
    const upsertAccSet = db.prepare(`
      INSERT OR IGNORE INTO account_settings (account_id, key, value) VALUES (1, ?, ?)
    `)
    for (const r of legacyRows) {
      upsertAccSet.run(r.key, r.value)
    }
    upsertAccSet.run('targetLanguage', targetLang)
    upsertAccSet.run('speechLang', getDefaultSpeechLangForTarget(targetLang))
  }

  // Ensure global activeAccountId points to a valid account
  const activeRow = db.prepare(`SELECT value FROM settings WHERE key = 'activeAccountId'`).get() as
    | { value: string }
    | undefined
  const activeId = activeRow ? parseInt(activeRow.value, 10) : NaN
  const activeExists = !Number.isNaN(activeId)
    ? db.prepare('SELECT id FROM accounts WHERE id = ?').get(activeId)
    : undefined

  if (!activeExists) {
    const firstAcc = db.prepare('SELECT id FROM accounts ORDER BY id ASC LIMIT 1').get() as { id: number }
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('activeAccountId', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(firstAcc.id))
  }

  // Only show mandatory first-run onboarding if no onboarding flag exists AND user has no existing custom vocabulary yet
  const onboardingRow = db.prepare(`SELECT value FROM settings WHERE key = 'onboardingCompleted'`).get() as
    | { value: string }
    | undefined
  if (!onboardingRow) {
    const customWordsRow = db.prepare(`SELECT COUNT(*) as cnt FROM words WHERE is_custom = 1`).get() as { cnt: number }
    const multiAccountRow = db.prepare(`SELECT COUNT(*) as cnt FROM accounts`).get() as { cnt: number }
    const alreadyUsed = (customWordsRow?.cnt || 0) > 0 || (multiAccountRow?.cnt || 0) > 1
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('onboardingCompleted', ?)
    `).run(alreadyUsed ? 'true' : 'false')
  }

  // Align words saved in a chapter (e.g. Personality Types) whose pack defaulted to Custom/General
  // or chapter book_name with the chapter's dominant sibling pack (e.g. Roots)
  try {
    db.exec(`
      UPDATE words
      SET pack = (
        SELECT TRIM(w2.pack)
        FROM words w2
        WHERE w2.account_id = words.account_id
          AND w2.language = words.language
          AND TRIM(w2.chapter) = TRIM(words.chapter)
          AND COALESCE(TRIM(w2.pack), '') NOT IN ('', 'Custom', 'General')
        GROUP BY TRIM(w2.pack)
        ORDER BY COUNT(*) DESC
        LIMIT 1
      )
      WHERE COALESCE(TRIM(chapter), '') != ''
        AND (
          COALESCE(TRIM(pack), '') IN ('', 'Custom', 'General')
          OR TRIM(pack) = COALESCE((
            SELECT TRIM(c.book_name)
            FROM chapters c
            WHERE c.account_id = words.account_id
              AND c.language = words.language
              AND c.name = TRIM(words.chapter)
            LIMIT 1
          ), '')
        )
        AND EXISTS (
          SELECT 1
          FROM words w3
          WHERE w3.account_id = words.account_id
            AND w3.language = words.language
            AND TRIM(w3.chapter) = TRIM(words.chapter)
            AND COALESCE(TRIM(w3.pack), '') NOT IN ('', 'Custom', 'General')
            AND TRIM(w3.pack) != COALESCE(TRIM(words.pack), '')
        );

      UPDATE words
      SET pack = (
        SELECT TRIM(c.book_name)
        FROM chapters c
        WHERE c.account_id = words.account_id
          AND c.language = words.language
          AND c.name = TRIM(words.chapter)
          AND TRIM(c.book_name) NOT IN ('', 'Custom', 'General')
        LIMIT 1
      )
      WHERE COALESCE(TRIM(chapter), '') != ''
        AND COALESCE(TRIM(pack), '') IN ('', 'Custom', 'General')
        AND EXISTS (
          SELECT 1
          FROM chapters c
          WHERE c.account_id = words.account_id
            AND c.language = words.language
            AND c.name = TRIM(words.chapter)
            AND TRIM(c.book_name) NOT IN ('', 'Custom', 'General')
        );
    `)
  } catch {
    // Ignore if schema doesn't support
  }

  // Remove malformed empty/colon-prefixed root tokens (e.g. ':af') from words.roots
  try {
    const rowsWithRoots = db
      .prepare(`SELECT id, roots FROM words WHERE roots IS NOT NULL AND TRIM(roots) != ''`)
      .all() as Array<{ id: number; roots: string }>
    const updRoots = db.prepare(`UPDATE words SET roots = ? WHERE id = ?`)
    for (const row of rowsWithRoots) {
      const cleaned = row.roots
        .split(/[;,](?![^(]*\))/)
        .map((t) => t.trim())
        .filter((t) => {
          if (!t) return false
          const bare = t.replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim()
          return bare.length > 0 && !/^[:=\d\W]+$/.test(bare)
        })
        .join(', ')
      if (cleaned !== row.roots) {
        updRoots.run(cleaned, row.id)
      }
    }
  } catch {
    // Ignore cleanup errors
  }

  // Migrate retired NVIDIA Llama 3.1 models to active google/gemma-3-12b-it
  try {
    db.prepare(`
      UPDATE account_settings
      SET value = 'google/gemma-3-12b-it'
      WHERE key = 'aiModel'
        AND value IN ('meta/llama-3.1-8b-instruct', 'meta/llama-3.1-70b-instruct')
    `).run()
  } catch {
    // Ignore
  }

  // Visual Thought Studio table + query planner optimization
  db.exec(`
    CREATE TABLE IF NOT EXISTS visual_thoughts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language TEXT NOT NULL DEFAULT 'en',
      title TEXT NOT NULL DEFAULT '',
      prompt TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'ai',
      image_url TEXT NOT NULL,
      image_style TEXT NOT NULL DEFAULT 'cinematic',
      thoughts TEXT NOT NULL DEFAULT '',
      used_words_json TEXT NOT NULL DEFAULT '[]',
      ai_feedback_json TEXT DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_visual_thoughts_scope ON visual_thoughts(account_id, language, updated_at DESC);
    CREATE TABLE IF NOT EXISTS podcast_episodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language TEXT NOT NULL DEFAULT 'en',
      title TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT 'B2',
      duration_label TEXT NOT NULL DEFAULT '~2 min',
      lines_json TEXT NOT NULL DEFAULT '[]',
      target_words_json TEXT NOT NULL DEFAULT '[]',
      questions_json TEXT NOT NULL DEFAULT '[]',
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_podcast_scope ON podcast_episodes(account_id, language, id DESC);
    CREATE TABLE IF NOT EXISTS etymology_roots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL DEFAULT 1,
      language TEXT NOT NULL DEFAULT 'en',
      root_name TEXT NOT NULL,
      root_meaning TEXT NOT NULL DEFAULT '',
      origin TEXT NOT NULL DEFAULT 'Greek',
      chapter TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, language, root_name, chapter)
    );
    CREATE INDEX IF NOT EXISTS idx_etymology_roots_scope ON etymology_roots(account_id, language, chapter);
    CREATE INDEX IF NOT EXISTS idx_progress_word_due ON progress(word_id, due_date);
    CREATE INDEX IF NOT EXISTS idx_review_log_word_date ON review_log(word_id, reviewed_at);
  `)
  try {
    db.pragma('optimize')
  } catch {
    // Ignore
  }
}
