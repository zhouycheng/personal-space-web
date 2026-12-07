import { publishedEntries, type JournalFile } from './journal'

export const entries = await publishedEntries(
  import.meta.glob<JournalFile>('../content/journal/*.md', { eager: true }),
)
