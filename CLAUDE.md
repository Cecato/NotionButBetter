# CLAUDE.md — guide for AIs (and humans) working on this project

NotionButBetter: a Notion-style collaborative workspace, **P2P with no server**. Electron + React + Yjs (CRDT) + Hyperswarm.
Everything in the repo (code, comments, file/folder names, docs) is in **English**. The UI is translated with i18n (see below).

## Commands
```bash
npm install
npm start        # build (esbuild) + launch the app
npm run dev      # esbuild in watch mode (Ctrl+R in the window reloads)
npm run dist     # builds dist/win-unpacked/NotionButBetter.exe
```
The app supports **several simultaneous instances** (each gets its own profile/data folder) — open two to test multiplayer.
Debugging: `electron . --remote-debugging-port=9301` and connect through CDP (`Runtime.evaluate`); the open Workspace is exposed as `window.__ws`.

## File map
| File | Role |
|---|---|
| `main.js` | Electron main process: window, dialogs (IPC), per-instance data folder, app folder |
| `build.mjs` | esbuild: `src/main.jsx` → `renderer/app.bundle.{js,css}` (generated, gitignored) |
| `renderer/index.html`, `renderer/netproc.js` | HTML shell; **separate Node process for the P2P network** (Hyperswarm) |
| `src/main.jsx` / `src/App.jsx` | Boot; switches Home ↔ Shell |
| `src/lib/workspace.js` | **Data model**: `Workspace` (Y.Doc, .nbb file, network, tree, blocks, tasks) + `bindTextarea` |
| `src/lib/config.js` | **User settings** (`DEFAULT_CONFIG`, `CONFIG_FIELDS`, `applyConfig`) |
| `src/lib/i18n.js` + `src/locales/*.json` | **Translations** (`t(key, vars)`, `LANGUAGES`) |
| `src/lib/appdata.js` | `settings.json` (profile + project list), paths, native dialogs |
| `src/hooks.jsx` | `ConfigProvider` (live config.json), `UIProvider` (menu/modal/toast), `useT`, `useWsEvent`, `useYDeep` |
| `src/lib/content.js` | Search, database field values (formula/rollup), Markdown/HTML/JSON export, Markdown + Notion ZIP import, cover gradients |
| `src/components/*.jsx` | `Home`, `Shell` (sidebar/topbar/page menu), `Tree`, `NodeView` (cover/icon/title/body), `PageEditor` (blocks), `Database` (views, properties), `Dialogs` (search, templates, trash, cover, history, import/export, comments…), `Board` (task manager), `Settings`, `ProjectFile`, `overlays`, `YTextarea` |
| `src/styles.css` | All CSS. Colors are variables (`--bg --bg2 --bg3 --hover --line --text --dim --accent --sel …`), themes in `:root[data-theme=…]` |

## i18n
- Languages: `en` (source of truth), `pt`, `es`, `fr`, `de`, `it`, `zh`, `ja`. Setting `language` = `auto` (system) or a code.
- All user-visible text goes through `t('some.key', { vars })` from `src/lib/i18n.js`. Components call `useT()` so they re-render on language change.
  Use `{name}` placeholders for variables. Missing keys fall back to English, then to the key itself.
- **Add a string**: add the key to `src/locales/en.json` AND to every other locale file (keep the same keys; the key set must match).
- **Add a language**: copy `en.json` to `src/locales/<code>.json`, translate, then import it in `src/lib/i18n.js` and add it to `DICTS` and `LANGUAGES`.
- Content created *inside* a project (page titles, seed pages) is plain data stored in the document: it keeps the language it was created in.
- Do not translate: file/folder names, config keys, the `.nbb` format, the AI prompt (`aiPrompt()` in config.js).

## Settings (config.json) — the easiest way to customize
- File: `<userData>/config.json` (Windows: `%APPDATA%\notionbutbetter\config.json`). **Reloads live** when saved.
- The ⚙️ Settings tab edits the same file. "Copy prompt for AI" builds a prompt listing every key.
- **Add a setting**: (1) default in `DEFAULT_CONFIG`; (2) entry in `CONFIG_FIELDS` (generates the control; label = i18n key);
  (3) apply it in `applyConfig()` (becomes a CSS variable) or read it with `useConfig()`; (4) add the label keys to all locales.
- Colors: `colors.dark` / `colors.light` override tokens (`COLOR_TOKENS`). `customCss` is injected last.
- Change the **default theme colors**: edit the variables at the top of `src/styles.css`.

## Data model (everything in ONE Y.Doc per project)
- `nodes`: Y.Map `id → Y.Map {type: folder|page|board|database, parent, title, icon, order, trashed, cover, description, favorite, wide, locked, template, quick[], created, updated}` (tree; `order` is a fractional number). A **database** also has `fields` / `views` (JSON arrays); its **records** are `page` nodes whose `parent` is the database, with a `values` Y.Map `fieldId → string`.
- `b:<pageId>`: Y.Array of Y.Map `{id, type: text|h1|h2|h3|bullet|todo|quote|code|callout|divider|toc|equation|columns|pagelink|file, checked, text: Y.Text, [text2: Y.Text], [ref]}` (`ref` = page id for `pagelink`, file id for `file`)
- `comments`: Y.Map `id → Y.Map {page, author, authorId, body, at, resolved}`; `files`: Y.Map `id → Y.Map {name, mime, data: Uint8Array}` (covers/attachments live inside the document so they sync and back up); `h:<pageId>`: Y.Array of version snapshots `{at, author, json}`.
- `tasks`: Y.Map `id → Y.Map {board, title, status: todo|doing|review|done, priority: low|mid|high, assignee(userId), due(YYYY-MM-DD), order, desc: Y.Text, trashed}`
- `members`: Y.Map `userId → {name, color}`; `meta`: `{name}`.
- Persistence: **.nbb** file = `"NBB1"` + uint32 length + JSON header `{name,key,...}` + `Y.encodeStateAsUpdate`. Watched with fs.watch → external changes are merged.
  Default location: `projects/` next to the executable (fallback `Documents/NotionButBetter`).
- Network: `netproc.js` (child process, `ELECTRON_RUN_AS_NODE`) runs Hyperswarm with topic `sha256('nbb-v1:'+key)`; messages `[len][type][payload]`: 0=state vector, 1=update, 2=awareness.
  **Do not move the network into the renderer**: Hyperswarm freezes the window there.

## Recipes
- **New block type**: add to `BLOCK_TYPES` (+ shortcut in `MD`) in `PageEditor.jsx`, a `block.<type>` label in the locales, and `.block[data-type=x]` styling in `styles.css`.
- **New project template**: `_seed(template)` in `workspace.js` (+ `seed.*` keys) and the id in `TEMPLATES` (`Home.jsx`) / `CONFIG_FIELDS` (+ `tpl.<id>` label).
- **New task status/priority**: `STATUSES` / `PRIORITIES` in `workspace.js` (`key` = i18n key); board and list use these constants.
- **New tree item type**: `Workspace.addNode` + rendering in `NodeView.jsx` + default icon/title (+ `leaf` handling in `Tree.jsx` if it cannot contain children).
- **New database property type**: add it to `FIELD_TYPES` (`content.js`), render/edit it in `Cell` (`Database.jsx`), compute it in `fieldValue`, add `ft.<type>` to the locales.
- **Change look & feel**: components in `src/components`, CSS in `src/styles.css`.

## Rules / pitfalls
- Mutate data only through `Workspace` methods or `ws.doc.transact(fn, LOCAL)`; the `LOCAL` origin avoids echoing into the textarea.
- `useYDeep`/`useWsEvent` re-render components when Yjs changes; don't keep copies of document data in `useState` (exception: title inputs, see `Head`).
- Collaborative textareas use `YTextarea` (uncontrolled, bound to the Y.Text, caret preserved on remote edits).
- Don't use `requestAnimationFrame` to update data (it stops while the window is hidden).
- No iframe/remote embeds. The look follows the Atlas style (tokens at the top of `src/styles.css`); only borrow visuals from other projects, never code without a license.
- The renderer has `nodeIntegration`: **never load remote content** in it. Render user text only as React children (never `dangerouslySetInnerHTML`).
- Never overwrite a `.nbb` that could not be read (`loadError`).
- After touching `src/`, run `npm run build:ui` (or `npm start`) — the app loads the generated `renderer/app.bundle.js`.
