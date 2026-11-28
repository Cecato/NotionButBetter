# NotionButBetter

A Notion-style collaborative workspace for small teams (and game dev projects), with **no server required**. Everyone's computer connects directly to each other (peer-to-peer), and edits sync in real time.

Built with Electron, React, [Yjs](https://github.com/yjs/yjs) (CRDT) and [Hyperswarm](https://github.com/holepunchto/hyperswarm) (P2P discovery and NAT hole-punching).

## Features

- **Multi-language UI (i18n)**: English, Português, Español, Français, Deutsch, Italiano, 中文, 日本語 — automatic by system language or chosen in Settings. Adding a language = one JSON file in `src/locales/`.
- **Settings tab + `config.json`**: dark/light/system theme, accent color, font sizes, density, layout widths, custom color tokens and custom CSS. Everything lives in one JSON file that **reloads live** when saved, so you can edit it by hand or ask an AI (the app has a *Copy prompt for AI* button).
- **Project templates**: start from *Default*, *Game dev* (Game Design / Art / Code / Audio folders, GDD page…) or *Blank*.
- **Tree of folders and pages** with emoji icons and names. Nest anything, drag and drop to reorganize, right-click for options.
- **Block-based pages**: text, headings (H1–H3), bullet lists, to-dos, quotes, code, callouts, dividers, an auto table of contents, LaTeX equations (KaTeX), two columns, images/files, and links to other pages (type `@`). Markdown shortcuts (`# `, `- `, `[] `, `> `, ` ``` `, `---`, `$$`), a `/` menu to change block type, and `Alt+↑/↓` to move a block.
- **Databases**: pages-as-records with table, board, gallery, list, calendar and timeline views; properties (text, number, select, multi-select, status, date, checkbox, URL, email, file, relation, created/edited, ID), formulas, rollups, filter, sort, grouping and hidden properties.
- **Page tools**: cover (built-in gradients or your own image), icon, description, favorites, quick-access cards, full-width and lock-text modes, duplicate (whole subtree), move, reorder, templates, trash with restore, version history (restored as a new page), backlinks and per-page comments (resolvable).
- **Search and shortcuts**: `Ctrl+K` searches titles and text (type `>` for commands), `Ctrl+\` toggles the sidebar, resizable sidebar.
- **Import / export**: export a page as Markdown, HTML or JSON; import Markdown, JSON or a Notion "Markdown & CSV" ZIP (hierarchy, links and images preserved).
- **Atlas-style look**: calm paper-white / charcoal palette, breadcrumbs, line icons; light, dark or system theme.
- **Task manager**: kanban board (To do / In progress / Review / Done) with drag and drop, plus a list view. Tasks have priority, assignee, due date and a collaboratively edited description. Filter by person.
- **Real-time collaboration** between any number of people, with presence (who is online and which page they are on).
- **Local-first, one file per project**: everything (folders, pages, tasks) lives in a single `.nbb` file in a `projects/` folder next to the executable (nothing to configure; falls back to `Documents/NotionButBetter/` if that folder is read-only), saved automatically. Back it up by copying it. You can work offline; changes merge automatically when peers reconnect (no conflicts thanks to CRDTs).
- **File-based sync too**: put the `.nbb` in a Dropbox/Google Drive/Syncthing folder (Settings > Project file > Change location) and changes arriving through the file are merged live. Export a copy, or merge a teammate's `.nbb` into your project at any time.
- **No hosting**: no backend, no accounts, no database to run.

## Getting started

Requires [Node.js](https://nodejs.org/) 18+.

```bash
git clone https://github.com/Kevinh0o/notionbutbetter.git
cd notionbutbetter
npm install
npm start      # builds the React UI with esbuild and launches Electron
```

### Build a Windows executable

```bash
npm run dist
```

The app is produced in `dist/win-unpacked/NotionButBetter.exe`. Share the **whole** `win-unpacked` folder with your teammates.

## How to use

1. Open the app and enter your name.
2. **Create a project**, then click **🔗 Invite** to copy the invite code (`nbb-…`).
3. Send the code to your teammates. They open the app, paste it under **Join a friend's project** and click Join.
4. Edit together. Create folders/pages with the sidebar buttons, the `+` on each row, or right-click. Click an item's icon to change it. Create a **Tasks** board for the task manager. Everything (language, theme, project file location) is in **⚙️ Settings**.


## How it works

- All data lives in one [Yjs](https://github.com/yjs/yjs) document per project (folders, pages, blocks, tasks, members).
- The invite code is a random 256-bit key. Its hash is used as a Hyperswarm topic, so only people who have the code can find each other through the DHT. Connections are encrypted by Hyperswarm.
- Peers exchange Yjs state vectors and updates over direct connections and relay updates for each other, so a mesh of 3+ people converges.
- The document is persisted to the project's `.nbb` file (a small header with the project name and key, followed by the Yjs state). The file is watched, so external changes are merged automatically.
- Networking runs in a separate Node process so the UI never blocks.

## Limitations

- Changes only sync while at least two people are online at the same time (there is no central server holding data). Offline people catch up when they return.
- Text is plain (no inline bold/italic yet).
- Notion CSV databases and comments are not converted on import; embeds (iframes) are intentionally unsupported because the app never loads remote content.
- Anyone with the invite code can access the project. Share it only with people you trust.

## Testing two instances on one machine

Just open the app twice: each running instance automatically gets its own profile and data folder (so it behaves like a different person). Join from the second window with the invite code from the first.

## Customizing / contributing (human or AI)

The UI is React (`src/`), bundled by esbuild into `renderer/`. See [CLAUDE.md](CLAUDE.md) for the architecture map, the data model and recipes (add a setting, a block type, a template…). User settings are defined in `src/lib/config.js`.

## License

MIT
