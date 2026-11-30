import type { SqlJsStatic } from 'sql.js'
import type { ExternalIds, Item, Person } from '../model/types.ts'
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
import { SqlIndex, type ItemRow } from './sqlIndex.ts'

/** A file that couldn't be read at launch. It stays on disk untouched. */
export interface LoadProblem {
  path: string
  message: string
}

export interface LibraryOptions {
  now?: () => Date
  newId?: () => string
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
  private itemsCache: ItemRow[] | null = null
  /** Saves run one at a time, so two quick saves can't both create the same person. */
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
    await library.load(PEOPLE_DIR, parsePerson, (p) => library.index.putPerson(p))
    await library.load(ITEMS_DIR, parseItem, (i) => library.index.putItem(i))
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

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private changed() {
    this.itemsCache = null
    for (const listener of this.listeners) listener()
  }

  /** All saved items, newest first. The same array until the library changes. */
  items = (): ItemRow[] => (this.itemsCache ??= this.index.listItems())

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

  /**
   * Copies a search result into the library. If it's already there (same source ID), returns
   * the existing item instead of making a duplicate.
   */
  save(details: ResultDetails): Promise<{ id: string; created: boolean }> {
    const run = this.queue.then(() => this.saveNow(details))
    this.queue = run.catch(() => {})
    return run
  }

  private async saveNow(details: ResultDetails) {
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
    const stamp = this.now().toISOString()
    const item: Item = {
      v: 1,
      id: this.newId(),
      type: details.type,
      title: details.title,
      year: details.year,
      coverUrl: details.coverUrl,
      status: 'todo',
      externalIds: details.externalIds,
      credits,
      tags: [],
      editedFields: [],
      createdAt: stamp,
      updatedAt: stamp,
    }

    // People first, so an item file never points at a person file that wasn't written.
    for (const p of newPeople) await this.fs.write(personPath(p.id), toFileText(p))
    await this.fs.write(itemPath(item.id), toFileText(item))
    for (const p of newPeople) this.index.putPerson(p)
    this.index.putItem(item)
    this.changed()
    return { id: item.id, created: true }
  }
}
