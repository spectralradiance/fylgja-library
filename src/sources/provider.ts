import type { ExternalIds, MediaType, Role } from '../model/types.ts'

/**
 * One adapter per public source (docs/PLAN.md, "Search layer"). Each maps its source's format
 * into these shapes, so adding a media type means writing one more adapter.
 */
export interface SearchResult {
  /** The source's own ID for this result, passed back to getDetails. */
  sourceId: string
  type: MediaType
  title: string
  year?: number
  coverUrl?: string
  /** Display line such as the author or artist. */
  byline?: string
}

export interface ResultDetails extends SearchResult {
  externalIds: ExternalIds
  credits: { name: string; role: Role; externalIds: ExternalIds }[]
  /** Subjects, genres or tags from the source, used for recommendations. */
  subjects: string[]
}

export interface Provider {
  /** Stable key, such as 'open-library'. */
  id: string
  /** Credit line shown wherever this source's data appears. */
  attribution: string
  types: readonly MediaType[]
  search(query: string, signal?: AbortSignal): Promise<SearchResult[]>
  getDetails(sourceId: string, signal?: AbortSignal): Promise<ResultDetails>
}
