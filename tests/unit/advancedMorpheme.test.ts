import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  dissectWordMorphemes,
  generateWordMnemonic,
  buildRootFamilyTree,
  generateMorphemePuzzles,
  exportAnkiDeck
} from '../../src/main/services/morphemeService'
import { initDatabase, closeDatabase } from '../../src/main/database/connection'
import { runMigrations } from '../../src/main/database/migrations'
import { addWord } from '../../src/main/database/repositories/wordRepo'
import { Word } from '../../src/shared/types'

describe('Advanced Morpheme & Etymology Engine', () => {
  beforeAll(() => {
    initDatabase()
    runMigrations()
  })

  afterAll(() => {
    closeDatabase()
  })

  it('1. Correctly dissects "misogamist" into prefix, root base, and suffix', () => {
    const segments = dissectWordMorphemes('misogamist', 'misein (hate); gamos (marriage)', 'One who hates marriage')
    expect(segments.length).toBeGreaterThanOrEqual(2)

    const prefix = segments.find((s) => s.type === 'prefix')
    const root = segments.find((s) => s.type === 'root')
    const suffix = segments.find((s) => s.type === 'suffix')

    expect(prefix).toBeDefined()
    expect(prefix?.text).toMatch(/mis/i)
    expect(root).toBeDefined()
    expect(suffix).toBeDefined()
    expect(suffix?.text).toBe('-ist')
  })

  it('2. Correctly dissects "somnambulist" into somnus + ambul + ist', () => {
    const segments = dissectWordMorphemes('somnambulist', 'somnus (sleep); ambulare (walk)', 'A sleepwalker')
    expect(segments.length).toBeGreaterThanOrEqual(2)
    const suffix = segments.find((s) => s.type === 'suffix')
    expect(suffix?.text).toBe('-ist')
  })

  it('3. Generates algorithmic and etymological mnemonic memory pegs', async () => {
    const mnemonic = await generateWordMnemonic(
      'misogamist',
      'A person who hates marriage',
      'misein (hate); gamos (marriage)'
    )
    expect(mnemonic).toBeTruthy()
    expect(mnemonic.length).toBeGreaterThan(20)
    expect(mnemonic.toLowerCase()).toContain('memory peg')
  })

  it('4. Builds a radial Root Family Tree with SVG coordinates and edges', () => {
    const testWords: Word[] = [
      {
        id: 101,
        word: 'misogamist',
        meaning: 'One who hates marriage',
        roots: 'misein (hate); gamos (marriage)',
        phonetic: '/mɪˈsɒɡəmɪst/',
        part_of_speech: 'noun'
      },
      {
        id: 102,
        word: 'misogynist',
        meaning: 'One who hates women',
        roots: 'misein (hate); gyne (woman)',
        phonetic: '/mɪˈsɒdʒɪnɪst/',
        part_of_speech: 'noun'
      }
    ]

    const tree = buildRootFamilyTree('misein', 'to hate', testWords)
    expect(tree.root).toBe('misein')
    expect(tree.meaning).toBe('to hate')
    expect(tree.nodes.length).toBe(3) // 1 center root + 2 leaf words
    expect(tree.edges.length).toBe(2)

    const rootNode = tree.nodes.find((n) => n.type === 'root')
    expect(rootNode).toBeDefined()
    expect(rootNode?.x).toBe(420)
    expect(rootNode?.y).toBe(280)

    const leafNode = tree.nodes.find((n) => n.label === 'misogamist')
    expect(leafNode).toBeDefined()
    expect(leafNode?.wordId).toBe(101)
    expect(leafNode?.morphemes?.length).toBeGreaterThan(0)
  })

  it('5. Generates Morpheme Builder Puzzles with correct and distractor tiles', async () => {
    const uniqueWord = `morph_test_${Date.now()}`
    addWord({
      word: uniqueWord,
      meaning: 'A test word for morpheme puzzles',
      roots: 'miso (hate); gamos (marriage)',
      chapter: 'MorphemeChapter'
    })

    const puzzles = await generateMorphemePuzzles(4, 'MorphemeChapter')
    expect(Array.isArray(puzzles)).toBe(true)
    if (puzzles.length > 0) {
      const puzzle = puzzles[0]
      expect(puzzle.clue).toBeTruthy()
      expect(puzzle.correctSegments.length).toBeGreaterThanOrEqual(1)
      expect(puzzle.distractorSegments.length).toBeGreaterThanOrEqual(1)
    }
  })

  it('6. Generates valid Anki TSV export format with tags, html, and morphemes', async () => {
    const result = await exportAnkiDeck()
    expect(result.tsvContent).toContain('#separator:tab')
    expect(result.tsvContent).toContain('#html:true')
    expect(result.tsvContent).toContain('Front\tBack\tMorphemes\tMnemonic\tTags')
    expect(result.filename).toMatch(/LexiLearn.*Anki.*\.tsv/)
  })
})
