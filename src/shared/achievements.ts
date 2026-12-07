import { Achievement, MilestoneMetricType, StatsOverview } from './types'

export function buildAchievementsFromOverview(overview: StatsOverview): Achievement[] {
  const totalWords = overview.totalWords || 0
  const wordsLearned = overview.wordsLearned || 0
  const wordsMastered = overview.wordsMastered || 0
  const totalReviews = overview.totalReviews || 0
  const streakDays = overview.streakDays || 0
  const favoritesCount = overview.favoritesCount || 0
  const overallAccuracy = overview.overallAccuracy || 0
  const xp = overview.xp || 0

  return [
    {
      id: 'first_word',
      title: 'First Step',
      description: 'Review your first vocabulary word',
      icon: 'Target',
      xpReward: 25,
      unlocked: totalReviews >= 1,
      progress: Math.min(1, totalReviews),
      maxProgress: 1
    },
    {
      id: 'lexicon_starter',
      title: 'First Lexeme',
      description: 'Add your first vocabulary word to your library',
      icon: 'Sparkles',
      xpReward: 25,
      unlocked: totalWords >= 1,
      progress: Math.min(1, totalWords),
      maxProgress: 1
    },
    {
      id: 'word_collector_10',
      title: 'Lexicon Starter',
      description: 'Collect 10 words in your active vocabulary library',
      icon: 'BookOpen',
      xpReward: 50,
      unlocked: totalWords >= 10,
      progress: Math.min(10, totalWords),
      maxProgress: 10
    },
    {
      id: 'words_25',
      title: 'Vocabulary Builder',
      description: 'Learn 25 distinct words',
      icon: 'BookOpen',
      xpReward: 75,
      unlocked: wordsLearned >= 25,
      progress: Math.min(25, wordsLearned),
      maxProgress: 25
    },
    {
      id: 'words_100',
      title: 'Century Club',
      description: 'Expand your learned lexicon to 100 words',
      icon: 'Award',
      xpReward: 200,
      unlocked: wordsLearned >= 100,
      progress: Math.min(100, wordsLearned),
      maxProgress: 100
    },
    {
      id: 'words_250',
      title: 'Grand Lexicographer',
      description: 'Learn 250 distinct vocabulary words',
      icon: 'Trophy',
      xpReward: 400,
      unlocked: wordsLearned >= 250,
      progress: Math.min(250, wordsLearned),
      maxProgress: 250
    },
    {
      id: 'words_500',
      title: 'Lexicon Architect',
      description: 'Learn 500 distinct vocabulary words',
      icon: 'Trophy',
      xpReward: 600,
      unlocked: wordsLearned >= 500,
      progress: Math.min(500, wordsLearned),
      maxProgress: 500
    },
    {
      id: 'words_1000',
      title: 'Polyglot Savant',
      description: 'Learn 1,000 distinct vocabulary words',
      icon: 'Award',
      xpReward: 1000,
      unlocked: wordsLearned >= 1000,
      progress: Math.min(1000, wordsLearned),
      maxProgress: 1000
    },
    {
      id: 'streak_3',
      title: 'On Fire',
      description: 'Maintain a 3-day study streak',
      icon: 'Flame',
      xpReward: 50,
      unlocked: streakDays >= 3,
      progress: Math.min(3, streakDays),
      maxProgress: 3
    },
    {
      id: 'streak_7',
      title: 'Unstoppable Habit',
      description: 'Reach a 7-day study streak',
      icon: 'Zap',
      xpReward: 100,
      unlocked: streakDays >= 7,
      progress: Math.min(7, streakDays),
      maxProgress: 7
    },
    {
      id: 'streak_14',
      title: 'Two-Week Momentum',
      description: 'Maintain a 14-day consecutive study streak',
      icon: 'Flame',
      xpReward: 200,
      unlocked: streakDays >= 14,
      progress: Math.min(14, streakDays),
      maxProgress: 14
    },
    {
      id: 'streak_30',
      title: 'Iron Discipline',
      description: 'Maintain a 30-day consecutive study streak',
      icon: 'Flame',
      xpReward: 500,
      unlocked: streakDays >= 30,
      progress: Math.min(30, streakDays),
      maxProgress: 30
    },
    {
      id: 'streak_60',
      title: 'Steadfast Scholar',
      description: 'Maintain a 60-day consecutive study streak',
      icon: 'Zap',
      xpReward: 750,
      unlocked: streakDays >= 60,
      progress: Math.min(60, streakDays),
      maxProgress: 60
    },
    {
      id: 'streak_100',
      title: 'Centurion Streak',
      description: 'Maintain a 100-day consecutive study streak',
      icon: 'Trophy',
      xpReward: 1200,
      unlocked: streakDays >= 100,
      progress: Math.min(100, streakDays),
      maxProgress: 100
    },
    {
      id: 'mastered_1',
      title: 'First Mastery',
      description: 'Reach mastered status on your first word',
      icon: 'ShieldCheck',
      xpReward: 50,
      unlocked: wordsMastered >= 1,
      progress: Math.min(1, wordsMastered),
      maxProgress: 1
    },
    {
      id: 'mastered_10',
      title: 'Memory Vault',
      description: 'Reach mastered status (21+ day interval) on 10 words',
      icon: 'ShieldCheck',
      xpReward: 150,
      unlocked: wordsMastered >= 10,
      progress: Math.min(10, wordsMastered),
      maxProgress: 10
    },
    {
      id: 'mastered_25',
      title: 'Deep Retention',
      description: 'Reach mastered status on 25 vocabulary words',
      icon: 'ShieldCheck',
      xpReward: 250,
      unlocked: wordsMastered >= 25,
      progress: Math.min(25, wordsMastered),
      maxProgress: 25
    },
    {
      id: 'mastered_50',
      title: 'Etymology Sovereign',
      description: 'Master 50 vocabulary words for long-term recall',
      icon: 'Trophy',
      xpReward: 350,
      unlocked: wordsMastered >= 50,
      progress: Math.min(50, wordsMastered),
      maxProgress: 50
    },
    {
      id: 'mastered_100',
      title: 'Immortal Lexicon',
      description: 'Master 100 vocabulary words for long-term recall',
      icon: 'Trophy',
      xpReward: 650,
      unlocked: wordsMastered >= 100,
      progress: Math.min(100, wordsMastered),
      maxProgress: 100
    },
    {
      id: 'reviews_50',
      title: 'Diligent Scholar',
      description: 'Complete 50 spaced repetition reviews',
      icon: 'RotateCcw',
      xpReward: 100,
      unlocked: totalReviews >= 50,
      progress: Math.min(50, totalReviews),
      maxProgress: 50
    },
    {
      id: 'reviews_250',
      title: 'Recall Engine',
      description: 'Complete 250 spaced repetition reviews',
      icon: 'RotateCcw',
      xpReward: 250,
      unlocked: totalReviews >= 250,
      progress: Math.min(250, totalReviews),
      maxProgress: 250
    },
    {
      id: 'reviews_500',
      title: 'Spaced Mastery',
      description: 'Complete 500 spaced repetition reviews',
      icon: 'RotateCcw',
      xpReward: 400,
      unlocked: totalReviews >= 500,
      progress: Math.min(500, totalReviews),
      maxProgress: 500
    },
    {
      id: 'reviews_1000',
      title: 'Memory Titan',
      description: 'Complete 1,000 spaced repetition reviews',
      icon: 'Zap',
      xpReward: 600,
      unlocked: totalReviews >= 1000,
      progress: Math.min(1000, totalReviews),
      maxProgress: 1000
    },
    {
      id: 'reviews_2500',
      title: 'Endless Recall',
      description: 'Complete 2,500 spaced repetition reviews',
      icon: 'Trophy',
      xpReward: 1000,
      unlocked: totalReviews >= 2500,
      progress: Math.min(2500, totalReviews),
      maxProgress: 2500
    },
    {
      id: 'curator',
      title: 'Word Curator',
      description: 'Bookmark 5 priority words as favorites',
      icon: 'Star',
      xpReward: 50,
      unlocked: favoritesCount >= 5,
      progress: Math.min(5, favoritesCount),
      maxProgress: 5
    },
    {
      id: 'curator_20',
      title: 'Master Archivist',
      description: 'Bookmark 20 priority words as favorites',
      icon: 'Star',
      xpReward: 150,
      unlocked: favoritesCount >= 20,
      progress: Math.min(20, favoritesCount),
      maxProgress: 20
    },
    {
      id: 'accuracy_apprentice',
      title: 'Sharp Eye',
      description: 'Maintain 80%+ accuracy across at least 10 reviews',
      icon: 'Target',
      xpReward: 75,
      unlocked: totalReviews >= 10 && overallAccuracy >= 80,
      progress: totalReviews >= 10 ? Math.min(80, overallAccuracy) : Math.min(9, totalReviews),
      maxProgress: 80
    },
    {
      id: 'accuracy_ace',
      title: 'Precision Recall',
      description: 'Maintain 85%+ accuracy across at least 20 reviews',
      icon: 'Target',
      xpReward: 150,
      unlocked: totalReviews >= 20 && overallAccuracy >= 85,
      progress: totalReviews >= 20 ? Math.min(85, overallAccuracy) : Math.min(19, totalReviews),
      maxProgress: 85
    },
    {
      id: 'accuracy_master',
      title: 'Flawless Recall',
      description: 'Maintain 95%+ accuracy across at least 50 reviews',
      icon: 'Sparkles',
      xpReward: 300,
      unlocked: totalReviews >= 50 && overallAccuracy >= 95,
      progress: totalReviews >= 50 ? Math.min(95, overallAccuracy) : Math.min(49, totalReviews),
      maxProgress: 95
    },
    {
      id: 'xp_500',
      title: 'Rising Scholar',
      description: 'Accumulate 500 total XP across your sessions',
      icon: 'Sparkles',
      xpReward: 100,
      unlocked: xp >= 500,
      progress: Math.min(500, xp),
      maxProgress: 500
    },
    {
      id: 'xp_1000',
      title: "Scholar's Ascent",
      description: 'Accumulate 1,000 total XP across your sessions',
      icon: 'Award',
      xpReward: 200,
      unlocked: xp >= 1000,
      progress: Math.min(1000, xp),
      maxProgress: 1000
    },
    {
      id: 'xp_2500',
      title: 'Master Linguist',
      description: 'Accumulate 2,500 total XP across your sessions',
      icon: 'Award',
      xpReward: 400,
      unlocked: xp >= 2500,
      progress: Math.min(2500, xp),
      maxProgress: 2500
    },
    {
      id: 'xp_5000',
      title: 'Grandmaster',
      description: 'Accumulate 5,000 total XP across your sessions',
      icon: 'Trophy',
      xpReward: 800,
      unlocked: xp >= 5000,
      progress: Math.min(5000, xp),
      maxProgress: 5000
    }
  ]
}

export function computeCustomMilestoneProgress(
  metricType: MilestoneMetricType,
  targetValue: number,
  overview: StatsOverview,
  totalMinutes: number
): { currentValue: number; unlocked: boolean } {
  let currentValue = 0
  switch (metricType) {
    case 'words_learned':
      currentValue = overview.wordsLearned || 0
      break
    case 'words_mastered':
      currentValue = overview.wordsMastered || 0
      break
    case 'total_reviews':
      currentValue = overview.totalReviews || 0
      break
    case 'streak_days':
      currentValue = overview.streakDays || 0
      break
    case 'study_minutes':
      currentValue = totalMinutes || 0
      break
    case 'xp':
      currentValue = overview.xp || 0
      break
    case 'favorites_count':
      currentValue = overview.favoritesCount || 0
      break
    case 'accuracy_rate':
      currentValue = overview.overallAccuracy || 0
      break
  }

  return {
    currentValue,
    unlocked: currentValue >= targetValue
  }
}
