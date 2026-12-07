import { describe, it, expect } from 'vitest'
import { getSemanticOrbit } from '../../src/main/services/semanticService'
import { evaluateSentence } from '../../src/main/services/contextEvaluatorService'
import { analyzeReadingPassage } from '../../src/main/services/readerAnalysisService'

describe('Advanced Suite: Semantic Orbit, Context Writer & Smart Reader', () => {
  describe('Semantic Nuance Orbit Engine', () => {
    it('generates structured semantic orbit with connotation and intensity ladder', async () => {
      const data = await getSemanticOrbit('frugal', 'Careful with money and resources; not wasteful', 'adjective')
      expect(data.centerWord).toBe('frugal')
      expect(data.intensity).toBeGreaterThanOrEqual(1)
      expect(data.intensity).toBeLessThanOrEqual(5)
      expect(Array.isArray(data.intensityLadder)).toBe(true)
      expect(data.intensityLadder.length).toBeGreaterThan(0)
    })

    it('classifies pejorative prefix words like misanthrope with negative connotation', async () => {
      const data = await getSemanticOrbit('misanthrope', 'One who hates or distrusts humanity', 'noun')
      expect(data.centerWord).toBe('misanthrope')
      expect(data.connotation).toBe('pejorative')
    })
  })

  describe('Context Writer Evaluation Engine', () => {
    it('flags missing target word with revision guidance', async () => {
      const result = await evaluateSentence('somnambulist', 'The quick brown fox jumps over the lazy dog.', 'noun', 'Sleepwalker')
      expect(result.score).toBeLessThan(50)
      expect(result.rating).toBe('Needs Revision')
      expect(result.isGrammaticallyCorrect).toBe(false)
      expect(result.improvements.length).toBeGreaterThan(0)
    })

    it('rewards a syntactically sound, context-anchored sentence', async () => {
      const sentence = 'The medical researcher observed that the somnambulist frequently wandered through the dark hallway while asleep.'
      const result = await evaluateSentence(
        'somnambulist',
        sentence,
        'noun',
        'A person who walks around in their sleep; sleepwalker'
      )

      expect(result.score).toBeGreaterThanOrEqual(75)
      expect(['Masterful', 'Strong']).toContain(result.rating)
      expect(result.isPosAppropriate).toBe(true)
      expect(result.thematicMatch).toBe(true)
      expect(result.complexityScore).toBeGreaterThanOrEqual(5)
      expect(result.collegiateAlternative).toContain('somnambulist')
    })
  })

  describe('Smart Reader Analysis Engine', () => {
    it('analyzes text readability, coverage, and extracts collegiate vocabulary', () => {
      const passage = `An egoist believes that self-interest is the sole foundation of moral behavior. In stark contrast, an altruist dedicates their life to the selfless elevation of human society. When individuals study morphemic roots, lexical retention improves significantly.`
      const userWords = [
        { word: 'egoist', status: 'learning' as any, meaning: 'Self-interested person' },
        { word: 'altruist', status: 'mastered' as any, meaning: 'Selfless benefactor' }
      ]

      const analysis = analyzeReadingPassage(passage, userWords)

      expect(analysis.totalWords).toBeGreaterThan(25)
      expect(analysis.uniqueWords).toBeGreaterThan(15)
      expect(analysis.readingTimeMinutes).toBeGreaterThanOrEqual(1)
      expect(analysis.coveragePercent).toBeGreaterThan(0)
      expect(analysis.fleschScore).toBeGreaterThanOrEqual(0)
      expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(analysis.cefrLevel)

      // Extracted words must exclude stopwords like "an", "the", "that"
      const extractedTokens = analysis.extractedWords.map((e) => e.word)
      expect(extractedTokens).not.toContain('the')
      expect(extractedTokens).not.toContain('that')
      expect(extractedTokens).not.toContain('and')

      // Known words must be tagged as inLibrary
      const egoistEntry = analysis.extractedWords.find((e) => e.word === 'egoist')
      if (egoistEntry) {
        expect(egoistEntry.inLibrary).toBe(true)
        expect(egoistEntry.status).toBe('learning')
      }
    })
  })
})
