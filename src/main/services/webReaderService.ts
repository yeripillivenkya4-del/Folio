import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { extractMatchedDeckWords } from './storyService'
import { ContextStory, RssFeed, RssFeedItem } from '../../shared/types'

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
}

function stripTags(html: string): string {
  return decodeEntities(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Error('Please enter a valid web address starting with https:// or http://')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.')
  }

  const host = parsed.hostname.toLowerCase()
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('169.254.') ||
    host.endsWith('.local')
  ) {
    throw new Error('Local network addresses are not permitted.')
  }

  return parsed
}

export async function fetchArticleFromUrl(rawUrl: string): Promise<ContextStory> {
  const parsed = validatePublicHttpUrl(rawUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'LexiLearn/1.0 (Vocabulary Reading Companion)',
        Accept: 'text/html,application/xhtml+xml,text/plain'
      },
      signal: controller.signal
    })

    if (!res.ok) {
      throw new Error(`Website responded with status ${res.status}`)
    }

    const html = await res.text()
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
    const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)
    const rawTitle = stripTags(h1Match?.[1] || titleMatch?.[1] || parsed.hostname)
    const title = rawTitle.replace(/\s*[|\-–]\s*[^|\-–]{2,40}$/, '').trim() || parsed.hostname

    // Strip non-content sections before paragraph extraction
    const cleanedHtml = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')

    // Prefer <article> or <main> scope when available
    const articleMatch = /<article[^>]*>([\s\S]*?)<\/article>/i.exec(cleanedHtml)
    const mainMatch = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(cleanedHtml)
    const scopeHtml = articleMatch?.[1] || mainMatch?.[1] || cleanedHtml

    const paragraphs: string[] = []
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi
    let match: RegExpExecArray | null
    const seenP = new Set<string>()

    while ((match = pRegex.exec(scopeHtml)) !== null) {
      const clean = stripTags(match[1])
      if (clean.length >= 45 && !seenP.has(clean)) {
        seenP.add(clean)
        paragraphs.push(clean)
        if (paragraphs.length >= 40) break
      }
    }

    if (paragraphs.length === 0) {
      throw new Error('Could not extract readable article paragraphs from this URL.')
    }

    const combined = paragraphs.join('\n\n')
    const matchedWords = extractMatchedDeckWords(combined)
    const domain = parsed.hostname.replace(/^www\./i, '')

    return {
      id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      theme: domain,
      level: 'Web Article',
      paragraphs,
      targetWords: matchedWords,
      isCustom: false,
      sourceType: 'web',
      sourceUrl: parsed.toString()
    }
  } finally {
    clearTimeout(timeout)
  }
}

export function getRssFeeds(): RssFeed[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db
    .prepare('SELECT id, name, url, created_at FROM rss_feeds WHERE account_id = ? AND language = ? ORDER BY id DESC')
    .all(accountId, language) as RssFeed[]
}

export function addRssFeed(name: string, rawUrl: string): RssFeed {
  const parsed = validatePublicHttpUrl(rawUrl)
  const cleanName = name.trim() || parsed.hostname.replace(/^www\./i, '')
  const db = getDb()
  const { accountId, language } = getActiveScope()

  const res = db
    .prepare('INSERT INTO rss_feeds (account_id, language, name, url) VALUES (?, ?, ?, ?)')
    .run(accountId, language, cleanName, parsed.toString())

  return db
    .prepare('SELECT id, name, url, created_at FROM rss_feeds WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as RssFeed
}

export function deleteRssFeed(id: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM rss_feeds WHERE id = ?').run(id)
  return res.changes > 0
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i')
  const match = re.exec(block)
  return match ? match[1].trim() : ''
}

export async function fetchRssFeedItems(rawUrl: string, feedName = ''): Promise<RssFeedItem[]> {
  const parsed = validatePublicHttpUrl(rawUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'LexiLearn/1.0 (RSS Reader)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml'
      },
      signal: controller.signal
    })

    if (!res.ok) {
      throw new Error(`Feed responded with status ${res.status}`)
    }

    const xml = await res.text()
    const channelTitle = stripTags(extractTag(xml, 'title')) || feedName || parsed.hostname
    const items: RssFeedItem[] = []

    const itemMatches = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || []
    for (const block of itemMatches.slice(0, 50)) {
      const title = stripTags(extractTag(block, 'title'))
      let link = stripTags(extractTag(block, 'link'))
      if (!link) {
        const hrefMatch = /<link[^>]+href=["']([^"']+)["'][^>]*>/i.exec(block)
        link = hrefMatch?.[1]?.trim() || ''
      }
      const rawDesc =
        extractTag(block, 'description') ||
        extractTag(block, 'summary') ||
        extractTag(block, 'content') ||
        extractTag(block, 'content:encoded')
      const summary = stripTags(rawDesc).slice(0, 260)
      const pubDate = stripTags(extractTag(block, 'pubDate') || extractTag(block, 'updated') || extractTag(block, 'published'))

      if (title && link) {
        items.push({
          title,
          link,
          summary,
          pubDate,
          feedName: channelTitle
        })
      }
    }

    return items
  } finally {
    clearTimeout(timeout)
  }
}
