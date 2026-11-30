import type { MediaType, Role, Status } from '../model/types.ts'

/** Status names depend on the media: you read a book but listen to an album. */
export const STATUS_LABEL: Record<MediaType, Record<Status, string>> = {
  book: { todo: 'To read', 'in-progress': 'Reading', done: 'Read' },
  album: { todo: 'To listen', 'in-progress': 'Listening', done: 'Listened' },
  movie: { todo: 'To watch', 'in-progress': 'Watching', done: 'Watched' },
}

/** For filters that span every media type. */
export const STATUS_LABEL_ANY: Record<Status, string> = {
  todo: 'To do',
  'in-progress': 'In progress',
  done: 'Done',
}

export const TYPE_LABEL: Record<MediaType, string> = {
  book: 'Book',
  album: 'Album',
  movie: 'Film',
}

export const ROLE_LABEL: Record<Role, string> = {
  author: 'Author',
  artist: 'Artist',
  director: 'Director',
  producer: 'Producer',
}

export const CREATORS_LABEL: Record<MediaType, string> = {
  book: 'Authors',
  album: 'Artists',
  movie: 'Directors',
}
