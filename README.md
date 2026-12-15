<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="128" alt="ReadIt logo">

# ReadIt

**A beautiful, free and open-source e-book reader for Windows.**

Your library, your highlights, your reading habits — all on your own computer.

[![Latest release](https://img.shields.io/github/v/release/DRosadoS/readit-releases?style=flat-square&color=7c3aed&label=release)](https://github.com/DRosadoS/readit-releases/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/DRosadoS/readit/build.yml?style=flat-square&label=build)](https://github.com/DRosadoS/readit/actions/workflows/build.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0-7c3aed?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?style=flat-square)](https://github.com/DRosadoS/readit-releases/releases/latest)

<br>

[![Download for Windows](https://img.shields.io/badge/Download%20for%20Windows-7c3aed?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPjxwYXRoIGQ9Ik0xMiAxNmwtNS01aDNWNGg0djdoM2wtNSA1em0tOCA0di0yaDE2djJINHoiLz48L3N2Zz4=&logoColor=white)](https://github.com/DRosadoS/readit-releases/releases/latest/download/ReadIt-Instalador.exe)

<br>

<sub>Built with</sub>

![Tauri](https://img.shields.io/badge/Tauri_2-24C8D8?style=for-the-badge&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-B7410E?style=for-the-badge&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

[Features](#-features) · [Download](#-download) · [Development](#%EF%B8%8F-development) · [Translations](#-translations) · [Code signing](#code-signing-policy) · [Privacy](#privacy-policy)

</div>

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 📚 Library
Covers, **Continue reading**, sorting and search. Books are copied into the app's folder and duplicates are
detected by hash. Organise them into **collections** (drag books onto the sidebar) and shelves:
*Reading*, *Want to read*, *Finished*.

</td>
<td width="50%" valign="top">

### 📖 Reader
Paginated (one or two columns) or scrolled. Themes **Light, Sepia, Gray, Dark, Black** or Auto, plus font,
size, line spacing, margins, justification and hyphenation. Footnotes open in a pop-up.

</td>
</tr>
<tr>
<td valign="top">

### 🖍️ Highlights & notes
Highlights in 5 colours (or underline), notes and bookmarks — all exportable to **Markdown**.
Full-text search inside the book, with results grouped by chapter.

</td>
<td valign="top">

### 🌍 Free book catalog
Search and download free, legal books from **Project Gutenberg**, **Wikisource** and any **OPDS** catalog you add
(Calibre, Kavita, public libraries…).

</td>
</tr>
<tr>
<td valign="top">

### 📊 Reading statistics
A daily goal, streaks, minutes read per day and time spent on each book.

</td>
<td valign="top">

### 🎮 Discord Rich Presence
Show the book you are reading and your progress on your Discord profile — or just «Reading a book».
Can be turned off in **Settings**.

</td>
</tr>
</table>

**Formats:** &nbsp;
![EPUB](https://img.shields.io/badge/EPUB-7c3aed?style=flat-square)
![MOBI](https://img.shields.io/badge/MOBI-7c3aed?style=flat-square)
![AZW3](https://img.shields.io/badge/AZW3-7c3aed?style=flat-square)
![FB2](https://img.shields.io/badge/FB2%20%2F%20FBZ-7c3aed?style=flat-square)
![CBZ](https://img.shields.io/badge/CBZ-7c3aed?style=flat-square)

**Interface languages:** 🇬🇧 English (default) · 🇪🇸 Español · 🇩🇪 Deutsch · 🇫🇷 Français · 🇮🇹 Italiano · 🇵🇹 Português

Plus: **backup and restore** of your whole library in a single file (**Settings → Backup**), «Open with ReadIt» for `.epub` files, automatic updates, and light / dark interface themes.

## ⬇️ Download

Get the installer from **[ReadIt releases](https://github.com/DRosadoS/readit-releases/releases/latest)** or use the
direct link:

```
https://github.com/DRosadoS/readit-releases/releases/latest/download/ReadIt-Instalador.exe
```

Installed copies look for new versions on startup (and every 6 hours) and update with one click.

## 🛠️ Development

### Requirements

| Tool | Version |
| --- | --- |
| [Node.js](https://nodejs.org) + npm | 20 or newer |
| [Rust](https://rustup.rs) | `stable-msvc` toolchain |
| Visual Studio Build Tools | «Desktop development with C++» workload |
| WebView2 | included in Windows 11 |

### Getting started

```sh
git clone https://github.com/DRosadoS/readit.git
cd readit
git submodule update --init   # downloads foliate-js into src/vendor/foliate-js
npm install
npm run tauri dev             # opens the app with hot reload
```

To try a change without touching your real library, run it with its own data directory
(`%APPDATA%\com.readit.dev`) and its own database:

```sh
npm run tauri dev -- --config src-tauri/tauri.dev.conf.json
```

> [!WARNING]
> A development build that adds a database migration changes the library of the installed app too, and an
> older installed version can't open a library that has migrations it doesn't know. Use the command above
> whenever the branch adds a migration.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | Type checking |
| `cd src-tauri && cargo test` | Rust tests |
| `npm run tauri build` | MSI and NSIS installers in `src-tauri/target/release/bundle/` |

### Project structure

```
src/
  app/        title bar, dialogs, toasts, root layout
  backup/     backup and restore of the library
  catalog/    free book catalog (Gutenberg, Wikisource, OPDS)
  db/         SQLite access (tauri-plugin-sql)
  i18n/       interface translations
  library/    library, import, collections
  reader/     reader: foliate-js controller, panels, styles
  settings/   settings screen
  stats/      statistics and charts
  vendor/     foliate-js (git submodule)
src-tauri/    Rust backend: file import, networking, migrations, Discord, window
```

Scripts embedded in EPUB files are blocked by the app's Content Security Policy, as foliate-js recommends.
Network requests for the catalog are made in Rust (`src-tauri/src/net.rs`), so the WebView's CSP stays closed.

## 🌐 Translations

Interface strings live in `src/i18n/`. `en.ts` is the reference (English, the default language) and every other
language has a file with the same keys — TypeScript reports any missing one. To add a language:

1. Copy `src/i18n/en.ts` to `src/i18n/xx.ts` (the language's ISO code) and translate the strings.
2. Register it in `LOCALES` and `MESSAGES` in `src/i18n/index.ts`.

Rust errors are returned as codes (`ERR:code` or `ERR:code:detail`) and translated in the interface through each
language's `errors`.

## 🚀 Publishing an update

Installed apps check [DRosadoS/readit-releases](https://github.com/DRosadoS/readit-releases) — a public repository
that only holds the installers — for new versions.

```powershell
npm run release -- 0.6.0 "What's new in this version"
```

The script bumps the version, builds, signs, creates the release with `latest.json`, and commits and tags this
repository. The working tree must be clean.

> [!IMPORTANT]
> **Update signing key:** `%USERPROFILE%\.tauri\readit.key`. Installed apps only accept updates signed with it —
> **keep a backup** (if it is lost, no more updates can be published for existing users). Never commit it.

## ⌨️ Reader shortcuts

| Key | Action |
| --- | --- |
| <kbd>←</kbd> <kbd>→</kbd> · <kbd>PgUp</kbd> <kbd>PgDn</kbd> · <kbd>Space</kbd> · mouse wheel | Turn page |
| <kbd>Ctrl</kbd> + <kbd>F</kbd> | Search in the book |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Add or remove a bookmark |
| <kbd>Ctrl</kbd> + <kbd>+</kbd> / <kbd>Ctrl</kbd> + <kbd>−</kbd> | Font size |
| <kbd>F11</kbd> | Full screen |
| <kbd>Esc</kbd> | Close panel, note or selection |

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

Windows installers are built from this repository by GitHub Actions ([`.github/workflows/build.yml`](.github/workflows/build.yml))
and each release is signed only after manual approval.

Team roles:

- Committers and reviewers: [DRosadoS](https://github.com/DRosadoS)
- Approvers: [DRosadoS](https://github.com/DRosadoS)

Contributions from anyone else (pull requests) are reviewed by a committer before they are merged.

## Privacy policy

ReadIt does not collect analytics or telemetry and has no user accounts. Your library, highlights, notes
and reading statistics stay on your computer (`%APPDATA%\com.readit.desktop`). The program connects to
other systems only in these cases:

- **Update checks:** at startup and every 6 hours it downloads `latest.json` from GitHub
  ([DRosadoS/readit-releases](https://github.com/DRosadoS/readit-releases)) and, if you accept an update,
  the new installer. GitHub sees your IP address ([GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)).
- **Catalog:** only when you open the catalog, search or download a book, it contacts the source you
  choose: Project Gutenberg, Wikisource / Wikimedia ([privacy policy](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy))
  or the OPDS catalogs you add yourself.
- **Dictionary:** only when you look a word up, that word is sent to Wiktionary / Wikimedia
  ([privacy policy](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy)).
- **Discord:** if Discord is running on your computer, ReadIt tells the local Discord app which book you are
  reading and your progress, so it is shown on your Discord profile ([Discord Privacy Policy](https://discord.com/privacy)).
  It can be turned off, or limited to «Reading a book» without the title, in **Settings**.
- **WebView2:** if Microsoft Edge WebView2 is missing, the installer downloads it from Microsoft.

## 📄 License

ReadIt is free software released under the [GNU General Public License v3.0](LICENSE).

It includes [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT) with pdf.js (Apache 2.0), zip.js and fflate,
and the Literata and Atkinson Hyperlegible fonts (SIL Open Font License 1.1).

<div align="center">
<br>
<sub>Made with 💜 for people who love reading.</sub>
</div>
