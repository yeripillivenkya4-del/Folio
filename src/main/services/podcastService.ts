import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import { PodcastEpisode, PodcastLine, PodcastQuestion } from '../../shared/types'

interface RawPodcastRow {
  id: number
  account_id: number
  language: string
  title: string
  topic: string
  level: string
  duration_label: string
  lines_json: string
  target_words_json: string
  questions_json: string
  ai_generated: number
  created_at: string
}

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function mapPodcastRow(row: RawPodcastRow): PodcastEpisode {
  return {
    id: row.id,
    accountId: row.account_id,
    language: row.language,
    title: row.title,
    topic: row.topic,
    level: row.level,
    durationLabel: row.duration_label,
    lines: safeJson<PodcastLine[]>(row.lines_json, []),
    targetWords: safeJson<string[]>(row.target_words_json, []),
    questions: safeJson<PodcastQuestion[]>(row.questions_json, []),
    aiGenerated: Boolean(row.ai_generated),
    createdAt: row.created_at
  }
}

function buildOfflinePodcast(
  topic: string,
  level: string,
  words: Array<{ word: string; meaning: string; translation?: string }>
): { title: string; lines: PodcastLine[]; questions: PodcastQuestion[] } {
  const cleanTopic = topic.trim() || 'Everyday Curiosity & Deep Focus'
  const w0 = words[0] || { word: 'perspective', meaning: 'a particular attitude toward something' }
  const w1 = words[1] || { word: 'resilience', meaning: 'the capacity to recover quickly from difficulties' }
  const w2 = words[2] || { word: 'nuance', meaning: 'a subtle difference in meaning or expression' }
  const w3 = words[3] || { word: 'immerse', meaning: 'involve oneself deeply in a particular activity' }

  const lines: PodcastLine[] = [
    {
      speaker: 'Maya',
      voiceRole: 'host',
      text: `Welcome back to Folio Micro-Cast! Today we are exploring "${cleanTopic}" at a ${level} level.`,
      targetWordsUsed: []
    },
    {
      speaker: 'Liam',
      voiceRole: 'guest',
      text: `Thanks, Maya. What fascinates me most about ${cleanTopic} is how a single ${w0.word} can completely reshape how we interpret a situation.`,
      targetWordsUsed: [w0.word]
    },
    {
      speaker: 'Maya',
      voiceRole: 'host',
      text: `Exactly — "${w0.word}" really captures ${w0.meaning.toLowerCase()}. Have you noticed how people often miss that ${w2.word} when they rush?`,
      targetWordsUsed: [w0.word, w2.word]
    },
    {
      speaker: 'Liam',
      voiceRole: 'guest',
      text: `Yes! When you ${w3.word} yourself in the details rather than skimming the surface, every small ${w2.word} stands out clearly.`,
      targetWordsUsed: [w3.word, w2.word]
    },
    {
      speaker: 'Maya',
      voiceRole: 'host',
      text: `And building that habit takes ${w1.word}. Even when a concept feels unfamiliar at first, revisiting it in real dialogue makes it stick.`,
      targetWordsUsed: [w1.word]
    },
    {
      speaker: 'Liam',
      voiceRole: 'guest',
      text: `Couldn't agree more. Keep listening for ${w0.word}, ${w1.word}, and ${w2.word} in your own reading today!`,
      targetWordsUsed: [w0.word, w1.word, w2.word]
    }
  ]

  const questions: PodcastQuestion[] = [
    {
      question: `In this episode, what does "${w0.word}" refer to?`,
      options: [
        w0.meaning,
        'A type of musical instrument used in radio studios',
        'A strict grammatical rule for past participles',
        'An unrelated geographical landmark'
      ],
      correctIndex: 0,
      explanation: `Maya notes that "${w0.word}" means "${w0.meaning}".`
    },
    {
      question: `According to Liam, what happens when you "${w3.word}" yourself in the details?`,
      options: [
        `Every subtle ${w2.word} becomes clear`,
        'You forget the main topic completely',
        'You should stop practicing vocabulary',
        'Nothing changes at all'
      ],
      correctIndex: 0,
      explanation: `Liam explains that immersing in the details helps every ${w2.word} stand out.`
    }
  ]

  return {
    title: `${cleanTopic}: Dialogue & Vocab`,
    lines,
    questions
  }
}

export async function generatePodcastEpisode(payload: {
  topic?: string
  level?: string
  useDueWords?: boolean
}): Promise<PodcastEpisode> {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const settings = getAllSettings()
  const topic = (payload.topic || '').trim() || 'Modern Culture, Ideas & Storytelling'
  const level = (payload.level || 'B2').trim()

  const wordRows = db
    .prepare(
      `SELECT w.word, w.meaning, w.translation
       FROM words w
       LEFT JOIN progress p ON p.word_id = w.id
       WHERE w.account_id = ? AND w.language = ?
       ORDER BY COALESCE(p.repetitions, 0) ASC, RANDOM()
       LIMIT 6`
    )
    .all(accountId, language) as Array<{ word: string; meaning: string; translation?: string }>

  const targetWords = wordRows.map((w) => w.word)
  let title = `${topic} — Micro-Podcast`
  let lines: PodcastLine[] = []
  let questions: PodcastQuestion[] = []
  let aiGenerated = false

  const aiCfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
  if (aiCfg.apiKey && aiCfg.baseUrl) {
    try {
      const vocabList = wordRows.map((w) => `${w.word} (${w.meaning})`).join('; ')
      const systemPrompt = `You are a podcast scriptwriter for language learners. Create an engaging 2-minute two-host micro-podcast dialogue in ${language} (CEFR ${level}).
Return ONLY valid JSON:
{
  "title": string,
  "lines": [
    {
      "speaker": "Maya" | "Liam",
      "voiceRole": "host" | "guest",
      "text": string,
      "translation": string (short translation in ${settings.nativeLanguage || 'English'}),
      "targetWordsUsed": string[]
    }
  ] (7 to 9 natural conversational lines),
  "questions": [
    { "question": string, "options": string[] (4 choices), "correctIndex": number, "explanation": string }
  ] (2 comprehension questions)
}`
      const userPrompt = `Topic: ${topic}
Naturally weave in these vocabulary words: ${vocabList || 'curiosity, perspective, nuance, resilience'}`

      const res = await fetch(`${aiCfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiCfg.apiKey}`
        },
        body: JSON.stringify({
          model: aiCfg.model,
          temperature: 0.65,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: AbortSignal.timeout(25000)
      })

      if (res.ok) {
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
        const raw = data.choices?.[0]?.message?.content || ''
        const match = raw.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0]) as {
            title?: string
            lines?: PodcastLine[]
            questions?: PodcastQuestion[]
          }
          if (Array.isArray(parsed.lines) && parsed.lines.length >= 4) {
            title = parsed.title || title
            lines = parsed.lines
            questions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 3) : []
            aiGenerated = true
          }
        }
      }
    } catch {
      // Fall back to offline dynamic script
    }
  }

  if (lines.length === 0) {
    const offline = buildOfflinePodcast(topic, level, wordRows)
    title = offline.title
    lines = offline.lines
    questions = offline.questions
  }

  const totalWords = lines.reduce((acc, l) => acc + l.text.split(/\s+/).length, 0)
  const mins = Math.max(1, Math.round(totalWords / 130))
  const durationLabel = `~${mins} min`

  const info = db
    .prepare(
      `INSERT INTO podcast_episodes (
         account_id, language, title, topic, level, duration_label,
         lines_json, target_words_json, questions_json, ai_generated
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      accountId,
      language,
      title,
      topic,
      level,
      durationLabel,
      JSON.stringify(lines),
      JSON.stringify(targetWords),
      JSON.stringify(questions),
      aiGenerated ? 1 : 0
    )

  const row = db.prepare(`SELECT * FROM podcast_episodes WHERE id = ?`).get(Number(info.lastInsertRowid)) as RawPodcastRow
  return mapPodcastRow(row)
}

export function listPodcastEpisodes(): PodcastEpisode[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(
      `SELECT * FROM podcast_episodes
       WHERE account_id = ? AND language = ?
       ORDER BY id DESC
       LIMIT 30`
    )
    .all(accountId, language) as RawPodcastRow[]
  return rows.map(mapPodcastRow)
}

export function deletePodcastEpisode(id: number): boolean {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const res = db
    .prepare(`DELETE FROM podcast_episodes WHERE id = ? AND account_id = ? AND language = ?`)
    .run(id, accountId, language)
  return res.changes > 0
}
