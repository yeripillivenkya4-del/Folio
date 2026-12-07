import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'

let db: Database.Database | null = null

export function initDatabase(): Database.Database {
  if (db) return db

  let dbPath: string
  try {
    if (typeof app !== 'undefined' && app?.getPath) {
      const userDataPath = app.getPath('userData')
      if (!existsSync(userDataPath)) {
        mkdirSync(userDataPath, { recursive: true })
      }
      dbPath = join(userDataPath, 'lexilearn.db')
    } else {
      dbPath = join(process.cwd(), 'lexilearn.db')
    }
  } catch {
    dbPath = join(process.cwd(), 'lexilearn.db')
  }

  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('temp_store = MEMORY')
  db.pragma('cache_size = -16000')
  db.pragma('mmap_size = 67108864')
  db.pragma('foreign_keys = ON')

  return db
}

export function getDb(): Database.Database {
  if (!db) {
    return initDatabase()
  }
  return db
}

export function closeDatabase(): void {
  if (db && db.open) {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)')
    } catch {
      // Ignore checkpoint error on close
    }
    db.close()
    db = null
  }
}
