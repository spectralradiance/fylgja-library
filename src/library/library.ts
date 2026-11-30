import type { SqlJsStatic } from 'sql.js'
import type {
  ExternalIds,
  Item,
  MediaType,
  Person,
  RefreshableField,
  Role,
} from '../model/types.ts'
import type { ResultDetails } from '../sources/provider.ts'
import type { FileStore } from '../storage/fileStore.ts'
import {
  ITEMS_DIR,
  PEOPLE_DIR,
  itemPath,
  parseItem,
  parsePerson,
  personPath,
  toFileText,
} from '../storage/files.ts'
import { SqlIndex, type ItemFilter, type ItemRow, type TagCount } from './sqlIndex.ts'

/** A file that couldn't be read at launch. It stays on disk untouched. */
export interface LoadProblem {
  path: string
  message: string
}

export interface LibraryOptions {
  now?: () => Date
  newId?: () => string
}

/** What the user can change on an item. `null` clears an optional field. */
export interface ItemPatch {
  status?: Item['status']
  rating?: number | null
  notes?: string | null
  tags?: string[]
  title?: string
  year?: number | null
  coverUrl?: string | null
}

export interface ManualItem {
  type: MediaType
  title: string
  year?: number
  /** Creator names in order: authors, artists or directors. */
  people: string[]
  coverUrl?: string
}

/** The role a creator gets on a manually added item. */
export const CREATOR_ROLE: Record<MediaType, Role> = {
  book: 'author',
  album: 'artist',
  movie: 'director',
}

export const MAX_TAG_LENGTH = 40

/** Trims tags, folds runs of spaces, and drops empty ones and case-insensitive repeats. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH).trim()
    const key = tag.toLocaleLowerCase()
    if (tag && !seen.has(key)) {
      seen.add(key)
      out.push(tag)
    }
  }
  return out
}

export class ValidationError extends Error {}

function checkYear(year: number | null | undefined) {
  if (year != null && !(Number.isInteger(year) && year >= 0 && year <= 9999))
    throw new ValidationError('The year must be a whole number up to 9999.')
}

function checkUrl(url: string | null | undefined) {
  if (url == null || url === '') return
  let ok = false
  try {
    ok = ['http:', 'https:'].includes(new URL(url).protocol)
  } catch {
    ok = false
  }
  if (!ok) throw new ValidationError('The cover must be an http or https address.')
}

/**
 * The user's library: files as the source of truth, the SQLite index for reading. Every
 * change writes the files first and then updates the index, so the index can always be
 * rebuilt from the files.
 */
export class Library {
  readonly problems: LoadProblem[] = []
  private readonly fs: FileStore
  private readonly index: SqlIndex
  private readonly now: () => Date
  private readonly newId: () => string
  private readonly listeners = new Set<() => void>()
  /** The parsed files, so an edit rewrites a whole file without reading it back. */
  private readonly itemFiles = new Map<string, Item>()
  private readonly personFiles = new Map<string, Person>()
  private itemsCache: ItemRow[] | null = null
  private tagsCache: TagCount[] | null = null
  private changes = 0
  /** Writes run one at a time, so two quick saves can't both create the same person. */
  private queue: Promise<unknown> = Promise.resolve()

  private constructor(fs: FileStore, index: SqlIndex, options: LibraryOptions) {
    this.fs = fs
    this.index = index
    this.now = options.now ?? (() => new Date())
    this.newId = options.newId ?? (() => crypto.randomUUID())
  }

  /** Reads every file and builds a fresh index from them. */
  static async open(fs: FileStore, SQL: SqlJsStatic, options: LibraryOptions = {}) {
    const library = new Library(fs, SqlIndex.create(SQL), options)
    await library.load(PEOPLE_DIR, parsePerson, (p) => library.putPerson(p))
    await library.load(ITEMS_DIR, parseItem, (i) => library.putItem(i))
    return library
  }

  private async load<T extends { id: string }>(
    dir: string,
    parse: (text: string) => T,
    put: (record: T) => void,
  ) {
    const names = (await this.fs.list(dir)).filter((n) => n.endsWith('.json'))
    for (const name of names.toSorted()) {
      const path = `${dir}/${name}`
      try {
        const record = parse((await this.fs.read(path)) ?? '')
        if (`${record.id}.json` !== name) throw new Error(`its id is "${record.id}"`)
        put(record)
      } catch (e) {
        this.problems.push({ path, message: e instanceof Error ? e.message : String(e) })
      }
    }
  }

  private putPerson(p: Person) {
    this.personFiles.set(p.id, p)
    this.index.putPerson(p)
  }

  private putItem(item: Item) {
    this.itemFiles.set(item.id, item)
    this.index.putItem(item)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Goes up by one on every change; a cheap snapshot for React. */
  version = () => this.changes

  private changed() {
    this.changes++
    this.itemsCache = null
    this.tagsCache = null
    for (const listener of this.listeners) listener()
  }

  /** Runs writes one at a time, in call order. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn)
    this.queue = run.catch(() => {})
    return run
  }

  /** All saved items, newest first. The same array until the library changes. */
  items = (): ItemRow[] => (this.itemsCache ??= this.index.listItems())

  /** Items matching a filter, in the filter's order. */
  query(filter: ItemFilter): ItemRow[] {
    return this.index.listItems(filter)
  }

  /** Every tag in use, with how many items carry it. */
  tags = (): TagCount[] => (this.tagsCache ??= this.index.listTags())

  getItem(id: string): Item | undefined {
    return this.itemFiles.get(id)
  }

  /** The item's credited people, in order, with their roles. */
  creditsOf(item: Item): { person: Person; role: Role }[] {
    return item.credits.flatMap(({ personId, role }) => {
      const person = this.personFiles.get(personId)
      return person ? [{ person, role }] : []
    })
  }

  /** The saved item that matches any of these source IDs. */
  findItem(ids: ExternalIds): string | undefined {
    for (const [source, value] of Object.entries(ids) as [keyof ExternalIds, string][])
      if (value) {
        const id = this.index.findByExternalId('item', source, value)
        if (id) return id
      }
    return undefined
  }

  private findPerson(ids: ExternalIds): string | undefined {
    for (const [source, value] of Object.entries(ids) as [keyof ExternalIds, string][])
      if (value) {
        const id = this.index.findByExternalId('person', source, value)
        if (id) return id
      }
    return undefined
  }

  /** Writes new people, then the item, then updates the index. */
  private async writeNew(item: Item, newPeople: Person[]) {
    // People first, so an item file never points at a person file that wasn't written.
    for (const p of newPeople) await this.fs.write(personPath(p.id), toFileText(p))
    await this.fs.write(itemPath(item.id), toFileText(item))
    for (const p of newPeople) this.putPerson(p)
    this.putItem(item)
    this.changed()
  }

  private newItem(
    fields: Pick<Item, 'type' | 'title' | 'year' | 'coverUrl' | 'externalIds' | 'credits'>,
  ): Item {
    const stamp = this.now().toISOString()
    return {
      v: 1,
      id: this.newId(),
      ...fields,
      status: 'todo',
      tags: [],
      editedFields: [],
      createdAt: stamp,
      updatedAt: stamp,
    }
  }

  /**
   * Copies a search result into the library. If it's already there (same source ID), returns
   * the existing item instead of making a duplicate.
   */
  save(details: ResultDetails): Promise<{ id: string; created: boolean }> {
    return this.serial(async () => {
      const existing = this.findItem(details.externalIds)
      if (existing) return { id: existing, created: false }

      const newPeople: Person[] = []
      const credits = details.credits.map(({ name, role, externalIds }) => {
        let personId = this.findPerson(externalIds)
        if (!personId) {
          personId = this.newId()
          newPeople.push({ v: 1, id: personId, name, externalIds })
        }
        return { personId, role }
      })
      const item = this.newItem({
        type: details.type,
        title: details.title,
        year: details.year,
        coverUrl: details.coverUrl,
        externalIds: details.externalIds,
        credits,
      })
      await this.writeNew(item, newPeople)
      return { id: item.id, created: true }
    })
  }

  /**
   * Adds something no source has. A creator whose name matches someone already in the library
   * (ignoring case) is linked to that person rather than added again.
   */
  addManual(input: ManualItem): Promise<string> {
    return this.serial(async () => {
      const title = input.title.trim()
      if (!title) throw new ValidationError('A title is needed.')
      checkYear(input.year)
      const coverUrl = input.coverUrl?.trim() || undefined
      checkUrl(coverUrl)

      const role = CREATOR_ROLE[input.type]
      const newPeople: Person[] = []
      const names = [
        ...new Set(input.people.map((n) => n.replace(/\s+/g, ' ').trim()).filter(Boolean)),
      ]
      const credits = names.map((name) => {
        let personId =
          this.index.findPersonByName(name) ??
          newPeople.find((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase())?.id
        if (!personId) {
          personId = this.newId()
          newPeople.push({ v: 1, id: personId, name, externalIds: {} })
        }
        return { personId, role }
      })
      const item = this.newItem({
        type: input.type,
        title,
        year: input.year,
        coverUrl,
        externalIds: {},
        credits,
      })
      await this.writeNew(item, newPeople)
      return item.id
    })
  }

  /**
   * Changes an item and rewrites its file. Hand edits to title, year or cover are recorded in
   * `editedFields`, so a later refresh from the source leaves them alone.
   */
  update(id: string, patch: ItemPatch): Promise<Item> {
    return this.serial(async () => {
      const old = this.itemFiles.get(id)
      if (!old) throw new Error('That item is no longer in the library.')
      const next: Item = { ...old }
      const edited = new Set<RefreshableField>(old.editedFields)

      if (patch.status !== undefined) next.status = patch.status
      if (patch.rating !== undefined) {
        if (
          patch.rating !== null &&
          !(Number.isInteger(patch.rating) && patch.rating >= 1 && patch.rating <= 5)
        )
          throw new ValidationError('A rating is 1 to 5 stars.')
        next.rating = patch.rating ?? undefined
      }
      if (patch.notes !== undefined) next.notes = patch.notes?.trim() ? patch.notes : undefined
      if (patch.tags !== undefined) next.tags = normalizeTags(patch.tags)
      if (patch.title !== undefined && patch.title.trim() !== old.title) {
        const title = patch.title.trim()
        if (!title) throw new ValidationError('A title is needed.')
        next.title = title
        edited.add('title')
      }
      if (patch.year !== undefined && (patch.year ?? undefined) !== old.year) {
        checkYear(patch.year)
        next.year = patch.year ?? undefined
        edited.add('year')
      }
      if (patch.coverUrl !== undefined && (patch.coverUrl?.trim() || undefined) !== old.coverUrl) {
        const url = patch.coverUrl?.trim() || undefined
        checkUrl(url)
        next.coverUrl = url
        edited.add('coverUrl')
      }
      next.editedFields = [...edited]
      next.updatedAt = this.now().toISOString()

      await this.fs.write(itemPath(id), toFileText(next))
      this.putItem(next)
      this.changed()
      return next
    })
  }

  /** Deletes an item's file, and the files of people no other item credits. */
  remove(id: string): Promise<void> {
    return this.serial(async () => {
      const item = this.itemFiles.get(id)
      if (!item) return
      await this.fs.remove(itemPath(id))
      this.itemFiles.delete(id)
      this.index.removeItem(id)
      const stillCredited = new Set(
        [...this.itemFiles.values()].flatMap((i) => i.credits.map((c) => c.personId)),
      )
      for (const { personId } of item.credits)
        if (!stillCredited.has(personId) && this.personFiles.has(personId)) {
          await this.fs.remove(personPath(personId))
          this.personFiles.delete(personId)
          this.index.removePerson(personId)
        }
      this.changed()
    })
  }
}
