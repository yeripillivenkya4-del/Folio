# 📚 LexiLearn: English Vocabulary Learning Desktop App (Electron)

A production-grade, offline-first desktop application designed to help learners build and retain an English vocabulary from scratch using SuperMemo SM-2 Spaced Repetition, interactive multi-modal quizzes, Web Speech Text-to-Speech pronunciation, and live Free Dictionary API lookups.

---

## 🌟 Key Features

1. **Daily Vocabulary Acquisition**:
   - Configurable daily goal (5, 10, 15, or 20 words per day).
   - Tracks introduction date and dynamically picks unlearned words per CEFR level (A1 → B2).

2. **Spaced Repetition System (SM-2)**:
   - Full SuperMemo SM-2 scheduling engine (`repetitions`, `ease_factor`, `interval_days`, `due_date`, `lapses`).
   - 4-tier recall ratings: *Again* (1), *Hard* (2), *Good* (3), *Easy* (4) with hotkey support `[1, 2, 3, 4, Space]`.

3. **Interactive 3D Flashcards**:
   - Smooth 3D flip card animation with native keyboard navigation.
   - Web Speech API integration for natural English pronunciation.
   - Part of speech, CEFR level badge, phonetic pronunciation, meaning, and translation.

4. **Multi-Mode Quiz Arena**:
   - **Multiple Choice**: Distractor generation from dictionary pool.
   - **Typing / Cloze Test**: Contextual sentence filling and spelling.
   - **Audio Listening**: Listen to TTS audio and spell the word accurately.
   - **Mixed Challenge**: Shuffles question formats with live score and confetti celebrations.

5. **Word Library & Live Dictionary API**:
   - Search across word, meaning, and translation in real-time SQLite database.
   - Filter by CEFR Level (A1, A2, B1, B2) and Mastery Status (*new*, *learning*, *review*, *mastered*).
   - **Live Dictionary API Auto-Fill**: Type any English word and fetch definition, phonetic, and example sentences directly from the Free Dictionary API.

6. **Progress & Analytics Dashboard**:
   - Daily target progress ring.
   - Flame streak tracking counter.
   - 14-day activity chart (Reviews & New Words) via Recharts.
   - Vocabulary mastery breakdown (Pie Chart).

7. **Desktop Features**:
   - Custom frameless title bar with minimize, maximize/restore, and close buttons.
   - System Tray integration.
   - Scheduled daily reminder notifications via `node-cron`.
   - Full JSON database export and restore.

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18+ (tested on Node v24)
- **npm**: v9+

### Installation & Run

```bash
# 1. Install dependencies
npm install

# 2. Run in development mode (hot reloading)
npm run dev

# 3. Run test suites
npm run test

# 4. Build for production
npm run build
```

---

## 🏗️ Architecture

- **Main Process**: Electron + `better-sqlite3` + `node-cron`
- **Preload Bridge**: Whitelisted, sandboxed `contextBridge` IPC API (`contextIsolation: true`, `nodeIntegration: false`)
- **Renderer**: React 19 + TypeScript + Vite + Tailwind CSS + Zustand + Recharts + Lucide Icons
