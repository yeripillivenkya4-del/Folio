export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

export type WordStatus = 'new' | 'learning' | 'review' | 'mastered'

export interface Word {
  id: number
  account_id?: number
  language?: string
  word: string
  phonetic?: string
  part_of_speech?: string
  meaning: string
  translation?: string
  example?: string
  level?: CEFRLevel | string
  pack?: string
  is_custom?: number
  is_favorite?: number
  notes?: string
  chapter?: string
  roots?: string
  related_words?: string
  mnemonic?: string
  morphemes?: string
  created_at?: string
  
  // Progress joined fields (optional)
  status?: WordStatus
  repetitions?: number
  ease_factor?: number
  interval_days?: number
  due_date?: string
  lapses?: number
  first_seen?: string
  last_reviewed?: string
}

export interface Progress {
  word_id: number
  status: WordStatus
  repetitions: number
  ease_factor: number
  interval_days: number
  due_date: string
  lapses: number
  first_seen?: string
  last_reviewed?: string
}

export interface ReviewLog {
  id: number
  word_id: number
  quality: number
  mode: string
  reviewed_at: string
}

export interface DailyStat {
  date: string
  new_words: number
  reviews: number
  correct: number
  minutes: number
}

export interface StatsOverview {
  totalWords: number
  wordsLearned: number
  wordsMastered: number
  wordsDueToday: number
  wordsLearnedToday: number
  streakDays: number
  overallAccuracy: number
  totalReviews: number
  xp: number
  level: number
  levelTitle: string
  levelProgress: number
  favoritesCount: number
}

export interface Achievement {
  id: string
  title: string
  description: string
  icon: string
  xpReward: number
  unlocked: boolean
  unlockedAt?: string
  progress: number
  maxProgress: number
}

export interface SpeedMatchScore {
  id: number
  score: number
  pairs_matched: number
  time_seconds: number
  created_at: string
}

export interface QuizQuestion {
  id: string
  type: 'mcq' | 'typing' | 'listening' | 'context' | 'synonym'
  wordId: number
  word: string
  phonetic?: string
  meaning: string
  translation?: string
  example?: string
  questionPrompt: string
  options?: Array<{ id: number; text: string }>
  correctAnswerId?: number
  correctWord: string
}

export interface UserSettings {
  dailyNewWordsGoal: number
  selectedLevel: string
  theme: 'light' | 'dark' | 'system'
  nativeLanguage: string
  targetLanguage: string
  onboardingCompleted?: boolean
  reminderTime: string
  enableAudioAutoplay: boolean
  autoLaunch: boolean
  speechLang: string
  speechRate: number
  speechVoice?: string
  focusMinutes: number
  breakMinutes: number
  aiBaseUrl: string
  aiApiKey: string
  aiModel: string
  quickCaptureShortcut: string
  srsStartingEase?: number
  customStopwords?: string
  autoCheckUpdates?: boolean
}

export type UpdateStatusType =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'dev-mode'
  | 'error'

export interface UpdateStatus {
  status: UpdateStatusType
  version?: string
  percent?: number
  bytesPerSecond?: number
  transferred?: number
  total?: number
  releaseDate?: string
  releaseNotes?: string | any[]
  error?: string
  message?: string
}

export interface UserAccount {
  id: number
  username: string
  displayName: string
  avatarColor: string
  nativeLanguage: string
  targetLanguage: string
  createdAt: string
  wordCount?: number
  learnedCount?: number
  languagesCount?: number
}

export interface LanguageTrackSummary {
  language: string
  languageName: string
  nativeName: string
  speechLang: string
  totalWords: number
  learnedWords: number
  masteredWords: number
  dueWords: number
  isActive: boolean
}

export interface ContextStory {
  id: string
  title: string
  theme: string
  level: string
  paragraphs: string[]
  targetWords: Word[]
  isCustom?: boolean
  dbId?: number
  sourceType?: 'ai' | 'wikipedia' | 'web' | 'examples' | 'custom'
  sourceUrl?: string
  errorNote?: string
}

export interface PackSummary {
  pack: string
  label: string
  totalWords: number
  learnedWords: number
  masteredWords: number
}

export interface CustomFolder {
  id: number
  name: string
  description: string
  wordCount: number
  created_at: string
}

export interface ChapterSummary {
  id: number
  name: string
  subtitle: string
  book_name: string
  sort_order: number
  totalWords: number
  learnedWords: number
  masteredWords: number
}

export interface RootEntry {
  root: string
  meaning: string
  words: Word[]
}

export interface ReviewForecastData {
  forecast: Array<{
    date: string
    label: string
    dueCount: number
  }>
  retentionHealth: {
    avgEaseFactor: number
    avgIntervalDays: number
    atRiskCount: number
    retentionCurve: Array<{
      dayLabel: string
      spacedRetention: number
      unreviewedDecay: number
    }>
  }
}

export interface WordConstellationNode {
  word: string
  relation: 'synonym' | 'antonym' | 'association' | 'sound' | 'root'
  inLibrary: boolean
  wordId?: number
  meaning?: string
  roots?: string
}

export interface WordConstellationData {
  centerWord: string
  inLibrary: boolean
  libraryEntry?: Word
  nodes: WordConstellationNode[]
}

export interface RssFeed {
  id: number
  name: string
  url: string
  created_at: string
}

export interface RssFeedItem {
  title: string
  link: string
  summary: string
  pubDate: string
  feedName: string
}

export interface TsvImportOptions {
  chapter?: string
  level?: string
  pack?: string
}

export interface StudyPlan {
  id: number
  title: string
  target_date: string
  target_words: number
  book_name: string
  created_at: string
  daysRemaining: number
  completedWords: number
  remainingWords: number
  requiredPerDay: number
  paceStatus: 'completed' | 'ahead' | 'on-track' | 'behind'
}

export type MilestoneMetricType =
  | 'words_learned'
  | 'words_mastered'
  | 'total_reviews'
  | 'streak_days'
  | 'study_minutes'
  | 'xp'
  | 'favorites_count'
  | 'accuracy_rate'

export interface CustomMilestone {
  id: number
  title: string
  metric_type: MilestoneMetricType
  target_value: number
  created_at: string
  currentValue: number
  unlocked: boolean
}

export interface CollocationItem {
  phrase: string
  partnerWord: string
  kind: 'preceding' | 'following' | 'adjective' | 'noun'
}

export interface MinedExample {
  sentence: string
  source: string
}

export interface CollocationMiningData {
  word: string
  collocations: CollocationItem[]
  examples: MinedExample[]
}

export interface ScannedVocabCandidate {
  word: string
  frequency: number
  sampleSentence: string
}

export interface BookScanResult {
  title: string
  totalWordsScanned: number
  uniqueCandidates: number
  candidates: ScannedVocabCandidate[]
}

export interface ModeStat {
  mode: string
  total: number
  passed: number
  accuracyPercent: number
}

export interface DimensionBreakdownItem {
  key: string
  total: number
  learned: number
  mastered: number
  accuracyPercent: number
}

export interface DimensionStatsBreakdown {
  byLevel: DimensionBreakdownItem[]
  byPack: DimensionBreakdownItem[]
  byPos: DimensionBreakdownItem[]
}

export interface ConnectivityCheckResult {
  service: string
  ok: boolean
  latencyMs: number
  detail: string
}

export interface GrammarTableCell {
  text: string
  isHeader?: boolean
}

export interface GrammarTable {
  title: string
  rows: GrammarTableCell[][]
}

export interface GrammarPrincipalPart {
  label: string
  value: string
}

export interface GrammarDrillQuestion {
  id: string
  prompt: string
  correctAnswer: string
  options: string[]
  explanation: string
}

export interface GrammarAnalysisResult {
  word: string
  language: string
  languageName: string
  partOfSpeech: string
  articleOrGender?: string
  headwordSummary: string
  meaning: string
  translation?: string
  principalParts: GrammarPrincipalPart[]
  tables: GrammarTable[]
  drills: GrammarDrillQuestion[]
  aiExplanation?: string
  sourceUrl?: string
}

export interface TutorVocabularyNote {
  word: string
  meaning: string
  partOfSpeech?: string
}

export interface TutorMessage {
  id: number
  sessionId: number
  role: 'user' | 'assistant'
  content: string
  nativeTranslation?: string
  grammarFeedback?: string
  vocabularyUsed?: TutorVocabularyNote[]
  suggestedReplies?: string[]
  createdAt: string
}

export interface TutorSession {
  id: number
  accountId: number
  language: string
  title: string
  scenario: string
  level: string
  useDeckWords: boolean
  createdAt: string
  updatedAt: string
  messageCount?: number
  messages?: TutorMessage[]
}

export interface MorphemeSegment {
  type: 'prefix' | 'root' | 'suffix'
  text: string
  meaning: string
  origin?: string
}

export interface RootTreeNode {
  id: string
  label: string
  subLabel?: string
  type: 'root' | 'branch' | 'word'
  meaning?: string
  phonetic?: string
  partOfSpeech?: string
  wordId?: number
  x: number
  y: number
  morphemes?: MorphemeSegment[]
}

export interface RootTreeEdge {
  id: string
  from: string
  to: string
  label?: string
}

export interface RootFamilyTreeData {
  root: string
  meaning: string
  origin?: string
  nodes: RootTreeNode[]
  edges: RootTreeEdge[]
}

export interface MorphemePuzzle {
  id: string
  targetWord: string
  meaning: string
  phonetic?: string
  translation?: string
  clue: string
  correctSegments: MorphemeSegment[]
  distractorSegments: MorphemeSegment[]
}

export interface AnkiExportResult {
  tsvContent: string
  filename: string
  wordCount: number
}

// ==========================================
// Advanced Suite: Semantic Orbit, Context Writer & Reader
// ==========================================

export interface SemanticNuanceNode {
  word: string
  relation: 'synonym' | 'antonym' | 'nuance' | 'hypernym'
  connotation: 'positive' | 'neutral' | 'pejorative'
  intensity: number // 1 (mild) to 5 (extreme)
  meaning: string
  example?: string
  score?: number
}

export interface IntensityLadderRung {
  word: string
  intensity: number
  label: string
  explanation?: string
}

export interface SemanticOrbitData {
  centerWord: string
  partOfSpeech: string
  meaning: string
  connotation: 'positive' | 'neutral' | 'pejorative'
  intensity: number
  intensityLadder: IntensityLadderRung[]
  synonyms: SemanticNuanceNode[]
  antonyms: SemanticNuanceNode[]
  nuanceNotes?: string
}

export interface ContextEvaluationResult {
  targetWord: string
  userSentence: string
  score: number // 0 to 100
  rating: 'Masterful' | 'Strong' | 'Developing' | 'Needs Revision'
  isGrammaticallyCorrect: boolean
  isPosAppropriate: boolean
  posFeedback: string
  thematicMatch: boolean
  thematicFeedback: string
  complexityScore: number // 1 to 10
  improvements: string[]
  collegiateAlternative: string
  detectedCollocations?: string[]
  aiGenerated?: boolean
}

export interface ExtractedReadingWord {
  word: string
  frequency: number
  inLibrary: boolean
  status?: WordStatus
  meaning?: string
  level?: string
  phonetic?: string
  roots?: string
  translation?: string
}

export interface ReaderAnalysisResult {
  totalWords: number
  uniqueWords: number
  readingTimeMinutes: number
  cefrLevel: CEFRLevel
  fleschScore: number
  coveragePercent: number
  extractedWords: ExtractedReadingWord[]
}

// ==========================================
// Local Wi-Fi / Offline Sync (No Cloud)
// ==========================================

export interface SyncSnapshot {
  version: 1
  deviceName: string
  exportedAt: string
  language: string
  words: Word[]
  chapters: Array<{ name: string; subtitle?: string; book_name?: string }>
  dailyStats: DailyStat[]
  stories: Array<{ title: string; theme: string; level: string; content: string; created_at?: string }>
  studyPlans: Array<{ title: string; target_date: string; target_words: number; book_name?: string }>
  milestones: Array<{ title: string; metric_type: MilestoneMetricType; target_value: number }>
}

export interface SyncMergeResult {
  addedWords: number
  updatedWords: number
  mergedChapters: number
  mergedStories: number
  syncedAt: string
}

export interface LocalSyncServerStatus {
  running: boolean
  port: number
  pin: string
  urls: string[]
  lastSyncAt?: string
  lastPeer?: string
}

// ==========================================
// Visual Thought Studio (AI & Web Images + Reflection)
// ==========================================

export type VisualImageSourceType = 'ai' | 'web' | 'url' | 'upload'

export interface VisualImageResult {
  id: string
  url: string
  thumbnailUrl?: string
  title: string
  sourceType: VisualImageSourceType
  attribution?: string
  prompt?: string
  style?: string
}

export interface VisualThoughtCritique {
  score: number
  cefrEstimate: string
  strengths: string[]
  suggestions: string[]
  upgradedVocabulary: Array<{ original: string; upgrade: string; meaning: string }>
  revisedExcerpt?: string
  aiGenerated: boolean
}

export interface VisualThoughtEntry {
  id: number
  accountId: number
  language: string
  title: string
  prompt: string
  sourceType: VisualImageSourceType
  imageUrl: string
  imageStyle: string
  thoughts: string
  usedWords: string[]
  aiFeedback?: VisualThoughtCritique | null
  wordCount: number
  createdAt: string
  updatedAt: string
}

// ==========================================
// Adaptive AI Micro-Podcast & Listening Lab
// ==========================================

export interface PodcastLine {
  speaker: string
  voiceRole: 'host' | 'guest'
  text: string
  translation?: string
  targetWordsUsed: string[]
}

export interface PodcastQuestion {
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface PodcastEpisode {
  id: number
  accountId: number
  language: string
  title: string
  topic: string
  level: string
  durationLabel: string
  lines: PodcastLine[]
  targetWords: string[]
  questions: PodcastQuestion[]
  aiGenerated: boolean
  createdAt: string
}

// ==========================================
// AI Grammar Topic Practice (Write & Cloze)
// ==========================================

export interface TopicClozeItem {
  sentence: string
  answer: string
  options: string[]
  hint?: string
  explanation: string
}

export interface TopicPracticeSession {
  topic: string
  mode: 'write' | 'cloze'
  quickTip: string
  writePrompt?: string
  writeExample?: string
  clozeItems?: TopicClozeItem[]
  aiGenerated: boolean
}

export interface TopicSentenceEvaluation {
  isCorrect: boolean
  score: number
  feedback: string
  correctedSentence: string
  topicNotes: string
  aiGenerated: boolean
}
