import {
  MEDIA_TYPES,
  ROLES,
  STATUSES,
  type ExternalIds,
  type Item,
  type Person,
  type RefreshableField,
} from '../model/types.ts'

/** Where each record lives in the library folder (and, from Phase 4, the Git repo). */
export const ITEMS_DIR = 'items'
export const PEOPLE_DIR = 'people'
export const itemPath = (id: string) => `${ITEMS_DIR}/${id}.json`
export const personPath = (id: string) => `${PEOPLE_DIR}/${id}.json`

/**
 * Two-space JSON with a final newline, one field per line, so Git diffs and merges stay
 * readable and edits to different fields of one item rarely collide.
 */
export function toFileText(record: Item | Person): string {
  return `${JSON.stringify(record, null, 2)}\n`
}

export class FileFormatError extends Error {}

function fail(message: string): never {
  throw new FileFormatError(message)
}

type Obj = Record<string, unknown>

const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

function str(o: Obj, key: string): string {
  const v = o[key]
  return typeof v === 'string' && v !== '' ? v : fail(`"${key}" must be a non-empty string`)
}

function optStr(o: Obj, key: string): string | undefined {
  const v = o[key]
  if (v === undefined) return undefined
  return typeof v === 'string' ? v : fail(`"${key}" must be a string`)
}

function optNum(o: Obj, key: string): number | undefined {
  const v = o[key]
  if (v === undefined) return undefined
  return typeof v === 'number' && Number.isFinite(v) ? v : fail(`"${key}" must be a number`)
}

function oneOf<T extends string>(o: Obj, key: string, values: readonly T[]): T {
  const v = o[key]
  return values.includes(v as T) ? (v as T) : fail(`"${key}" must be one of ${values.join(', ')}`)
}

function strings(o: Obj, key: string): string[] {
  const v = o[key]
  if (v === undefined) return []
  if (!Array.isArray(v) || v.some((s) => typeof s !== 'string'))
    fail(`"${key}" must be a list of strings`)
  return v as string[]
}

function externalIds(v: unknown): ExternalIds {
  if (v === undefined) return {}
  if (!isObject(v)) fail('"externalIds" must be an object')
  const out: ExternalIds = {}
  for (const key of ['openLibrary', 'musicBrainz', 'tmdb'] as const) {
    const id = optStr(v, key)
    if (id) out[key] = id
  }
  return out
}

function object(text: string): Obj {
  const o: unknown = JSON.parse(text)
  if (!isObject(o)) fail('not a JSON object')
  if (o.v !== 1) fail(`unknown format version ${JSON.stringify(o.v)}; update the app to read it`)
  return o
}

const REFRESHABLE: readonly RefreshableField[] = ['title', 'year', 'coverUrl', 'credits']

/** Reads an item file, checking each field, so a hand-edited or newer file fails clearly. */
export function parseItem(text: string): Item {
  const o = object(text)
  const rating = optNum(o, 'rating')
  if (rating !== undefined && !(rating >= 1 && rating <= 5)) fail('"rating" must be 1 to 5')
  if (o.credits !== undefined && !Array.isArray(o.credits)) fail('"credits" must be a list')
  const credits = ((o.credits as unknown[] | undefined) ?? []).map((c) => {
    if (!isObject(c)) fail('each credit must be an object')
    return { personId: str(c, 'personId'), role: oneOf(c, 'role', ROLES) }
  })
  const editedFields = strings(o, 'editedFields')
  if (editedFields.some((f) => !REFRESHABLE.includes(f as RefreshableField)))
    fail(`"editedFields" may only list ${REFRESHABLE.join(', ')}`)
  return {
    v: 1,
    id: str(o, 'id'),
    type: oneOf(o, 'type', MEDIA_TYPES),
    title: str(o, 'title'),
    year: optNum(o, 'year'),
    coverUrl: optStr(o, 'coverUrl'),
    status: oneOf(o, 'status', STATUSES),
    rating,
    notes: optStr(o, 'notes'),
    externalIds: externalIds(o.externalIds),
    credits,
    tags: strings(o, 'tags'),
    editedFields: editedFields as RefreshableField[],
    createdAt: str(o, 'createdAt'),
    updatedAt: str(o, 'updatedAt'),
  }
}

export function parsePerson(text: string): Person {
  const o = object(text)
  return { v: 1, id: str(o, 'id'), name: str(o, 'name'), externalIds: externalIds(o.externalIds) }
}
