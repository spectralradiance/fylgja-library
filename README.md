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

## Sources

Metadata comes from official APIs only: Open Library for books, MusicBrainz and the Cover Art
Archive for music, and TMDB for films (bring your own free key). Cover images are shown from
each source's own service and exported as URLs, never as files.

## License

GPL-3.0-or-later, with an additional permission for app store distribution
(`LICENSE-EXCEPTION`).
