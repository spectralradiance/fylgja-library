import type { Provider, ResultDetails, SearchResult } from './provider.ts'

/**
 * Books from Open Library (https://openlibrary.org/developers/api). No key needed, and the
 * search API sends CORS headers, so the browser calls it directly. A saved book is an
 * Open Library *work* (all editions of one book), identified like "OL893414W".
 */
const API = 'https://openlibrary.org/search.json'
const FIELDS = 'key,title,author_name,author_key,first_publish_year,cover_i,subject'

/** One document from search.json, limited to FIELDS. */
export interface OpenLibraryDoc {
  key: string
  title?: string
  author_name?: string[]
  author_key?: string[]
  first_publish_year?: number
  cover_i?: number
  subject?: string[]
}

export const coverUrl = (coverId: number | undefined) =>
  coverId && coverId > 0 ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : undefined

const workId = (key: string) => key.replace(/^\/works\//, '')

function toResult(doc: OpenLibraryDoc): SearchResult {
  return {
    sourceId: workId(doc.key),
    type: 'book',
    title: doc.title?.trim() || 'Untitled',
    year: doc.first_publish_year,
    coverUrl: coverUrl(doc.cover_i),
    byline: doc.author_name?.join(', '),
  }
}

export function toDetails(doc: OpenLibraryDoc): ResultDetails {
  const names = doc.author_name ?? []
  const keys = doc.author_key ?? []
  // Machine tags such as "nyt:..." and "award:..." aren't subjects a person would pick.
  const subjects = [...new Set((doc.subject ?? []).filter((s) => !s.includes(':')))].slice(0, 30)
  return {
    ...toResult(doc),
    externalIds: { openLibrary: workId(doc.key) },
    credits: names.map((name, i) => ({
      name,
      role: 'author',
      externalIds: keys[i] ? { openLibrary: keys[i] } : {},
    })),
    subjects,
  }
}

async function query(params: Record<string, string>, signal?: AbortSignal) {
  const url = `${API}?${new URLSearchParams({ ...params, fields: FIELDS })}`
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`Open Library answered ${res.status}`)
  const body = (await res.json()) as { docs?: OpenLibraryDoc[] }
  return (body.docs ?? []).filter((d) => typeof d.key === 'string' && d.key.startsWith('/works/'))
}

export const openLibrary: Provider = {
  id: 'open-library',
  attribution: 'Book data and covers from Open Library',
  types: ['book'],

  async search(q, signal) {
    const docs = await query({ q, limit: '20' }, signal)
    return docs.map(toResult)
  },

  async getDetails(sourceId, signal) {
    if (!/^OL\d+W$/.test(sourceId)) throw new Error(`Not an Open Library work ID: ${sourceId}`)
    const [doc] = await query({ q: `key:/works/${sourceId}`, limit: '1' }, signal)
    if (!doc) throw new Error(`Open Library has no work ${sourceId}`)
    return toDetails(doc)
  },
}
