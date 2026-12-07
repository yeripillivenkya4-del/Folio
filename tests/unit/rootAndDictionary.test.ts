import { describe, it, expect } from 'vitest'
import {
  decomposeEtymologyRoots,
  estimateCefrLevel
} from '../../src/main/services/rootDecomposerService'
import { lookupWord } from '../../src/main/services/dictionaryService'

describe('Root Decomposer & Etymology Engine', () => {
  it('correctly resolves real live etymology roots for "misogamist"', async () => {
    const result = await decomposeEtymologyRoots('misogamist')
    expect(result.components.length).toBeGreaterThanOrEqual(1)
    expect(result.rootsString.length).toBeGreaterThan(0)
  }, 10000)

  it('correctly resolves real live etymology roots for "somnambulist"', async () => {
    await new Promise((r) => setTimeout(r, 500))
    const result = await decomposeEtymologyRoots('somnambulist')
    expect(result.components.length).toBeGreaterThanOrEqual(1)
  }, 12000)

  it('correctly resolves real live etymology roots for "philosophy"', async () => {
    await new Promise((r) => setTimeout(r, 500))
    const result = await decomposeEtymologyRoots('philosophy')
    expect(result.components.length).toBeGreaterThanOrEqual(1)
  }, 12000)

  it('estimates CEFR level accurately based on real corpus frequency', () => {
    expect(estimateCefrLevel('cat', 100)).toBe('A1')
    expect(estimateCefrLevel('water', 75)).toBe('A1')
    expect(estimateCefrLevel('misogamist', 0.0017)).toBe('C2')
    expect(estimateCefrLevel('somnambulist', 0.002)).toBe('C2')
  })
})

describe('Multi-Tier Dictionary Cascading Fallback', () => {
  it('resolves collegiate/GRE word "misogamist" via Wiktionary/Datamuse fallback with complete fields', async () => {
    const result = await lookupWord('misogamist', 'en')
    expect(result).not.toBeNull()
    expect(result?.word.toLowerCase()).toBe('misogamist')
    expect(result?.meaning).toMatch(/marriage|dislike|hatred/i)
    expect(result?.part_of_speech).toBe('noun')
    expect(result?.roots?.length).toBeGreaterThan(0)
    expect(['C1', 'C2']).toContain(result?.level)
  }, 10000)

  it('resolves standard word "altruist" with full definitions and roots', async () => {
    const result = await lookupWord('altruist', 'en')
    expect(result).not.toBeNull()
    expect(result?.word.toLowerCase()).toBe('altruist')
    expect(result?.meaning).toMatch(/altruism|others|welfare/i)
  }, 10000)
})
