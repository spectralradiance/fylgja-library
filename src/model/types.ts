/**
 * The library's data model (docs/PLAN.md, "Data model"). In the user's Git repo each item and
 * person is one JSON file, `items/<id>.json` and `people/<id>.json`; the local SQLite index
 * mirrors this shape and is rebuilt from those files, never synced.
 */

export const MEDIA_TYPES = ['book', 'album', 'movie'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]

export const STATUSES = ['todo', 'in-progress', 'done'] as const
export type Status = (typeof STATUSES)[number]

/** IDs in public sources. They drive deduplication, metadata refresh and recommendations. */
export interface ExternalIds {
  openLibrary?: string
  musicBrainz?: string
  tmdb?: string
}

export const ROLES = ['author', 'director', 'artist', 'producer'] as const
export type Role = (typeof ROLES)[number]

export interface Credit {
  personId: string
  role: Role
}

/** Fields a source can fill in, and so the fields a refresh may overwrite. */
export type RefreshableField = 'title' | 'year' | 'coverUrl' | 'credits'

export interface Item {
  /** Format version of this file, so older and newer app versions can read each other. */
  v: 1
  id: string
  type: MediaType
  title: string
  year?: number
  /** Shown from the source's own service; never stored or exported as an image file. */
  coverUrl?: string
  status: Status
  /** 1 to 5. */
  rating?: number
  notes?: string
  externalIds: ExternalIds
  credits: Credit[]
  /** Tag names, stored inline so one file holds the whole item and merges cleanly in Git. */
  tags: string[]
  /** Fields the user changed by hand. A refresh from the source never overwrites these. */
  editedFields: RefreshableField[]
  createdAt: string
  updatedAt: string
}

export interface Person {
  v: 1
  id: string
  name: string
  externalIds: ExternalIds
}
