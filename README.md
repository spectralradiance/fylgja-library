# Fylgja Library

Search public media databases for books, albums and films, copy a result into a library you
own with one action, track status, ratings, notes and tags, and export the whole library as
CSV or JSON. The library is plain JSON files in a private Git repository you control, with a
local SQLite index for search; there is no server holding your data.

Fylgja sits beside the three Norn apps: **Urdr Reader** for reading, **Verdandi Writer** for
writing and **Skuldr Social** for publishing and people. See [docs/PLAN.md](docs/PLAN.md) for
the plan.

## Getting started

```bash
npm install
npm run dev
```

`npm run check` runs the type check, lint, format check and tests.

## How the library is stored

Each saved item is `items/<id>.json` and each author or artist is `people/<id>.json`
(`src/storage/files.ts` reads and checks them). In the browser they live in the site's private
file storage (OPFS); from Phase 4 they'll live in your Git repo. On every launch the app reads
the files and builds an in-memory SQLite index (`src/library/sqlIndex.ts`, using sql.js) for
listing and lookups. A file that can't be read is skipped and listed in the app, never changed.

## Sources

Metadata comes from official APIs only (`src/sources/`):

- **Books:** Open Library. No key.
- **Music:** MusicBrainz for albums and EPs, the Cover Art Archive for covers. No key.
  MusicBrainz allows about one request per second, so requests to it are spaced 1.1 s apart.
- **Films:** TMDB. Each user adds their own free key in Settings; it stays in that browser's
  local storage and is never written to the library files.

Every request goes through `src/sources/http.ts`, which spaces requests per source, retries
"busy" answers (429 and 503), and keeps answers in the browser's Cache Storage for a day
(searches) or a week (lookups). Cover images are shown from each source's own service and
exported as URLs, never as files. Each source's credit is in the page footer.

## License

GPL-3.0-or-later, with an additional permission for app store distribution
(`LICENSE-EXCEPTION`).
