# Parole 🇮🇹

A personal dictionary of Italian words with English translations — a tiny, zero-dependency progressive web app (PWA) that works offline and installs to your phone or desktop.

**Parole** means *words* in Italian.

## Features

- 📚 **1,100+ words** — nouns, verbs, adjectives, adverbs, pronouns, prepositions, conjunctions, interjections, articles, numbers and the alphabet
- 🔤 **Grammar at a glance** — every noun shows its gender, definite article and plural form
- ➕ **Add your own words** — the ＋ button opens a form where you can type a word (Italian, English translation and notes) and save it to your device in the My Words group
- 🔍 **Instant search** across Italian, English, notes, and conjugated verb forms
- ⭐ **Favourites** — star words you want to practise and filter to just those
- 🔊 **Text-to-speech** pronunciation using the browser's built-in speech synthesis (Italian voice) — on iPhone, the Ring/Silent switch must be in the **ring** position for speaker audio (iOS mutes speech synthesis in silent mode; see [INSTALL-IOS.md](INSTALL-IOS.md))
- 📖 **Verb conjugation tables** — expandable tense grids (presente, passato prossimo, etc.) with per-tense audio
- 🃏 **Card view** with tap-to-reveal translations, plus a **list view** for browsing
- ⤨ **Shuffle** mode for spaced repetition-style drilling
- 📱 **Swipe gestures** and full **keyboard shortcuts** for fast review
- 🌙 Dark and light themes
- 📴 **Fully offline** — installable as a PWA with a service worker; words are cached in `localStorage` as a safety net
- 🚫 **No build step, no frameworks, no dependencies** — just HTML, CSS, and vanilla JavaScript

## Getting started

There is nothing to build or install. Any static file server will do:

```bash
# from the repository root
python -m http.server 8000
# or
npx serve .
```

Then open <http://localhost:8000> in your browser.

> Opening `index.html` directly from disk (`file://`) won't work in most browsers because the word data is loaded with `fetch()` and the service worker requires an HTTP origin.

### Install on your phone

Serve the app over HTTPS (e.g. GitHub Pages) and use your browser's **Add to Home Screen** / **Install app** option. It then runs fullscreen and works offline.

For step-by-step instructions, see [INSTALL-ANDROID.md](INSTALL-ANDROID.md) or [INSTALL-IOS.md](INSTALL-IOS.md).

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` / `Enter` | Show / hide translation |
| `←` / `→` | Previous / next word |
| `f` | Toggle favourite |
| `s` | Shuffle |
| `Esc` | Clear search |

## Project structure

```
parole/
├── index.html            # App shell
├── app.js                # All application logic (vanilla JS, no dependencies)
├── styles.css            # Styling and themes
├── words.json            # The dictionary — edit this to add/change words
├── manifest.webmanifest  # PWA manifest
├── sw.js                 # Service worker for offline caching
├── icons/                # App icons
└── tools/
    ├── annotate_words.py # One-off script that built words.json from the old phrase list
    └── make-icons.html   # Utility page for generating icon sizes
```

## Adding words in the app

The ＋ button in the top bar opens the **Add a Custom Word** form:

- **Italian / English** — typed with the keyboard.
- **Notes** — optional free text.
- **Save word** stores it in `localStorage` under `parole.customPhrases`, always in the **My Words** group (its chip sits at the end of the row). Custom words are merged into the dictionary on screen (search, chips, shuffle and list view all include them). Each saved word is flagged `custom: true` so user additions can be identified and exported back into `words.json` later. After saving, the app switches to the My Words group and displays the newly added word.
- **Deleting** — custom words can be removed with the 🗑 Delete button on the card, or the 🗑 button next to a row in list view. Deletion applies immediately (no confirmation prompt) and only affects user-added words.

## Editing the dictionary

All words live in [`words.json`](words.json). Each entry looks like:

```json
{
  "id": "casa",
  "italian": "casa",
  "pos": "noun",
  "article": "la",
  "gender": "f",
  "plural": "case",
  "english": "House",
  "notes": ""
}
```

| Field | Required | Description |
| --- | --- | --- |
| `id` | no | Unique identifier (used for favourites). Generated from the word if omitted. |
| `italian` | yes* | The Italian headword. |
| `pos` | no | Part of speech — see the controlled vocabulary below. Drives the chip on the card and the filter row. |
| `article` | no | Definite article for nouns (`il`, `lo`, `la`, `l'`, `i`, `gli`, `le`). |
| `gender` | no | `m` or `f`, for nouns only. |
| `plural` | no | Plural form of the word, parallel to `italian` (e.g. `casa` → `case`). Adjectives store the bare masculine plural. |
| `english` | yes* | The English translation. |
| `notes` | no | Usage notes shown under the translation. |
| `conjugations` | no | Optional verb conjugation tables (see below). |

\* At least one of `italian` / `english` must be present for an entry to load.

### Data rules

- **One word per entry.** Headwords are single words, stored in **singular** form (`libro`, not `il libro`). The plural lives in the `plural` field.
- **No categories.** The old category dimension has been replaced by `pos` (part of speech).
- **Alphabetical.** Entries are kept in alphabetical order by headword.
- **Lowercase headwords.** Trailing punctuation is stripped from interjections.
- **Controlled `pos` vocabulary:** `noun`, `verb`, `adjective`, `adverb`, `pronoun`, `preposition`, `conjunction`, `interjection`, `article`, `number`, `letter`, `other`. Anything unrecognised is shown as *Other*.
- **Numbers are trimmed.** Cardinals and ordinals are kept for 1–20 and the round values above that (30, 40, … 100, 500, 1000, …). Compound "in-between" values such as 23 or 57 are omitted — they are derivable from the ones kept.

Verb entries can include a `conjugations` object keyed by tense, each with a `label`, optional English `en` name, and a `forms` object mapping person (`io`, `tu`, `lui`, `noi`, `voi`, `loro`) to the conjugated form. Conjugated forms are included in search.

The app fetches `words.json` fresh on every load, so simply editing and committing the file is enough — no rebuild needed.

## License

Released under the [MIT Licence](LICENSE) © 2026 petespiers.

In short: you're free to use, modify, and distribute this project — including commercially — as long as the copyright notice is preserved.