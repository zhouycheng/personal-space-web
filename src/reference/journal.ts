import type { MarkdownInstance } from 'astro'

export type JournalFile = MarkdownInstance<{
  title: string
  pubDate: string
  draft?: boolean
  kind?: string
}>

const beijing = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})
const display = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', day: 'numeric', month: 'short', year: 'numeric',
})

export async function publishedEntries(files: Record<string, JournalFile>) {
  const entries = await Promise.all(Object.entries(files)
    .filter(([, { frontmatter: f }]) => !f.draft && (!f.kind || f.kind === 'article'))
    .map(async ([path, file]) => {
      const { title, pubDate } = file.frontmatter
      const slug = path.split('/').pop()!.replace(/\.md$/, '')
      const date = new Date(pubDate)
      // Add reading breaks only in plain text at the end of a paragraph, outside inline markup.
      const html = (await file.compiledContent()).replace(/。(?=\p{Script=Han}[^<]*<\/p>)/gu, '。</p><p>')
      const excerpt = html.match(/<p>.*?<\/p>/gs)?.slice(0, 3).join('') ?? ''
      return {
        title, slug, href: `/journal/${encodeURIComponent(slug)}/`, html, excerpt,
        day: beijing.format(date), label: display.format(date), timestamp: date.getTime(),
      }
    }))
  return entries.sort((a, b) => b.timestamp - a.timestamp || a.slug.localeCompare(b.slug))
}

export type Entry = Awaited<ReturnType<typeof publishedEntries>>[number]

export function writingActivity(entries: Entry[]) {
  const years = Map.groupBy(entries, entry => Number(entry.day.slice(0, 4)))
  return Array.from(years, ([year, published]) => {
    const posts = Map.groupBy(published, entry => entry.day)
    // Calendar arithmetic uses civil dates, independent of the build machine's time zone.
    const jan = Date.UTC(year, 0, 1)
    const offset = new Date(jan).getUTCDay()
    const days = (Date.UTC(year + 1, 0, 1) - jan) / 86400000
    const halves = [0, 6].map(first => {
      const start = Date.UTC(year, first, 1)
      const pad = new Date(start).getUTCDay()
      const length = (Date.UTC(year, first + 6, 1) - start) / 86400000
      const months = Array.from({ length: 6 }, (_, i) => {
        const date = new Date(Date.UTC(year, first + i, 1))
        return {
          name: date.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }),
          week: Math.floor(((date.getTime() - jan) / 86400000 + offset) / 7) + 1,
          halfWeek: Math.floor(((date.getTime() - start) / 86400000 + pad) / 7) + 1,
        }
      })
      const dates = Array.from({ length }, (_, i) => {
        const day = new Date(start + i * 86400000).toISOString().slice(0, 10)
        return { day, entries: posts.get(day) ?? [] }
      })
      return { months, dates, pad, weeks: Math.ceil((length + pad) / 7) }
    })
    return { year, total: published.length, activeDays: posts.size, weeks: Math.ceil((days + offset) / 7), halves }
  })
}
