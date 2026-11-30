# Fylgja Library: Project Plan

Nov 30, 2026

## Overview

The app lets a user search public media databases, copy a result into a library they own, and export that library as CSV or JSON. It is a thin search layer plus a local, user-owned database; nothing about the library lives on a server you run.

The core flow:

1. **Search** books, albums, movies and other media across public sources.
2. **Copy** a result into the local library with one action.
3. **Manage** it: read / to-do / done status, rating, notes, tags.
4. **Export** the whole library as CSV or JSON.
5. **Discover** related titles based on what the user has saved.

Guiding principles:

- **User owns the data.** The library is plain files the user can read, move and back up.
- **No required hosting.** Works offline and installs on several devices without you running servers.
- **Fast capture, light curation.** Search results fill in the metadata; the user only adds status, tags and notes.
- **Respect sources.** Use official APIs, give attribution, never scrape.

## Storage and sync

Store the library as plain-text files in a private Git repository the user controls, with SQLite as a local index rebuilt from those files. This gives offline use, installs on multiple devices and user-owned data, with no server for you to run or monetize.

Why files, not a database file: Git syncs files, not rows. If the library were one SQLite file, two devices editing at once would create binary conflicts that can't be merged. With one JSON file per item, edits to different items merge automatically, and CSV/JSON export is nearly free.

- **Source of truth:** `items/<id>.json` and `people/<id>.json` in the repo, plus a small tags file.
- **Local index:** SQLite, rebuilt from the files, used only for fast search, filtering and recommendations. Never synced.
- **Sync:** pull on launch, commit and push after changes. Conflicts on the same item resolve per field (last edit wins, with the user able to review).
- **Setup UX:** the extra Git step is the hardest part for users, so plan a guided "connect a repo" screen early.
- **API keys:** metadata APIs are called from the client, so each user can supply their own TMDB key.

| Delivery | Pros | Cons |
| --- | --- | --- |
| Installed desktop / mobile app | Real Git support, reliable offline, background sync | Install per device; more build targets |
| Progressive web app (PWA) | Just open a URL, works offline, free static hosting | Git in a browser is rougher; storage limits per browser |
| Hosted service you run | Easiest sign-up and sync for users | Your hosting cost and likely monetization |

A reasonable path is to build the PWA first, since static hosting is nearly free and it matches the Norn apps, then add an installed wrapper if browser Git proves too rough.

## Data model

Five tables cover every media type, with a link table so one person can hold several roles across many items. In the Git layout, each item and person is a JSON file; the SQLite index mirrors this shape.

| Table | Key fields | Notes |
| --- | --- | --- |
| items | id, type (album, book, movie, ...), title, year, cover URL, status (to-do / in progress / done), rating, notes, external IDs, edited fields | One row per saved media item |
| people | id, name, external IDs | Authors, directors, artists, producers |
| item\_people | item id, person id, role | Role is author, director, artist, producer, etc. |
| tags | id, name | User-defined labels |
| item\_tags | item id, tag id | Many-to-many link |

Two fields do most of the long-term work:

- **External IDs** (MusicBrainz ID, TMDB ID, Open Library ID) on every item and person. They power deduplication, metadata refresh and recommendations.
- **Edited fields**: a list of fields the user changed by hand, so a later refresh from the source never overwrites their edits.

## Search layer

One provider interface and one adapter per source keeps the app simple and makes new media types cheap to add. Each provider implements `search(query)` and `getDetails(id)`, and each adapter maps its source's format into the schema above. Adding games or podcasts later means writing one more adapter.

| Media | Source | Key needed | Watch for |
| --- | --- | --- | --- |
| Books | Open Library | No | Subjects field is useful for recommendations |
| Music | MusicBrainz + Cover Art Archive | No | About one request per second; descriptive User-Agent header required |
| Movies | TMDB | Yes (free) | Attribution required; free tier is for non-commercial use; has a recommendations endpoint |

The terms above are from memory of each provider's published rules, so confirm them against the current API documentation before building each adapter. Cache responses locally so repeat searches and library views don't hit the APIs again.

## Copyright and data sources

Use official APIs and display images from their source rather than scraping IMDb or Bandcamp. Scraping against a site's terms is how apps get blocked or shut down, and the free APIs above cover the same ground.

- **Metadata** (titles, years, credits) is generally low risk and is what these APIs exist to provide.
- **Cover art and posters** are copyrighted. The accepted pattern is to store the image URL and display it from the source's own service, not to host or redistribute the files yourself.
- **Local caching** of images for display on the user's own device is a normal convenience; keep it private to that device.
- **Exports** carry cover URLs, not image files, which avoids redistributing artwork.
- **Attribution:** show each source's required credit (TMDB in particular) somewhere visible in the app.
- **Commercial use:** if the app ever charges money, re-check each API's license, since some free tiers are non-commercial only.

This is a design guideline, not legal advice; confirm the terms with each provider before launch.

## Phases

Build in six phases, each ending with something usable. Start with books because Open Library needs no key, which makes it the simplest end-to-end test.

1. **Foundation:** file layout, JSON schema, SQLite index rebuilt from files, and the book adapter. Done when a user can search a book, save it and see it after a restart.
2. **More sources:** MusicBrainz + Cover Art Archive and TMDB adapters, with rate limiting, caching and attribution.
3. **Library management:** status, rating, notes, tags, filtering and sorting, plus manual entry for anything the sources lack.
4. **Sync:** Git-backed storage with a guided repo setup, pull on launch, push on change, and basic conflict review.
5. **Export:** CSV and JSON, with cover URLs instead of image files.
6. **Recommendations:** the scoring approach in the next section.

## Recommendations

Start with explainable, rule-based suggestions that need no machine learning, and show the reason with each one ("because you saved X").

- **Source suggestions:** TMDB's recommendations endpoint, Open Library subjects, and MusicBrainz tags and artist relationships supply candidate titles.
- **Local scoring:** rank candidates by how many creators and tags they share with the user's highest-rated saved items.
- **Filtering:** drop anything already in the library, and let the user dismiss a suggestion so it doesn't return.
- **Offline:** once candidate data is cached, scoring runs locally against the SQLite index.

Revisit anything more sophisticated only after real usage shows these suggestions fall short.

## Open decisions and risks

The biggest open question is the delivery platform; the rest are design choices to settle before or during Phase 1.

| Decision / risk | Options | Leaning |
| --- | --- | --- |
| Platform | PWA first, installed app, or both | PWA first, wrap later if browser Git is too rough |
| Browser Git setup | Guided repo connect screen vs. manual setup | Guided flow, built early |
| Edits vs. refresh | Track user-edited fields so refresh skips them | Track edited fields |
| Duplicates | Match on external ID; handle multiple editions of one album or book | External ID first |
| Cover images | Store URL, cache locally for display only | URL only in files and exports |
| Sync conflicts | Per-field last edit wins, with a review screen | Decide after prototyping |
| API terms | TMDB non-commercial tier, MusicBrainz rate limit | Re-check before any paid launch |
| Missing media | Manual entry for items no source has | Include in Phase 3 |
