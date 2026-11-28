# Repository guide

Use English for code, comments, and developer documentation. Keep localizable UI text in `src/locales`. The English dictionary is the fallback. English and Portuguese are maintained for the secure collaboration controls.

## Development

Run `npm ci`, `npm start` and `npm test` with Node.js 24. Run `npm run dist` for Windows artifacts. Use a different `--profile` for each test device. Use `npm run dev` to rebuild the Chromium bundle on edit and restart Electron as needed.

## Working conventions

- Keep the browser renderer independent of Node. Add narrow named operations to the preload bridge and validate Electron frame and arguments in main.
- Use `Workspace` methods for React document edits and `LOCAL` as the transaction origin for local editor edits. Preserve integrated Yjs block objects across order changes.
- Use owner-signed authorization separate from Yjs. Validate peers before publishing private application data. Durable writes must precede acknowledgements.
- Keep dynamic settings in the profile's `config.json`. The interface reloads valid edits to that file.
- Keep the documented format and protocol synchronized with changes to `desktop/`. Run focused tests before packaging.

See [ARCHITECTURE.md](ARCHITECTURE.md), [P2P_PROTOCOL.md](P2P_PROTOCOL.md), [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) and [TEST_REPORT.md](TEST_REPORT.md).
