# NotionButBetter

NotionButBetter is a local-first collaborative desktop workspace built with Electron, React, Yjs and Hyperswarm. It includes nested pages and folders, a plain-text block editor, templates, task boards, live presence, attachments, local customization, databases, rich block types, page history, comments and Markdown, HTML, JSON or Notion ZIP exchange.

The secure Windows beta uses persistent device identities, expiring invitations, encrypted project files and password-protected backups. A team can work offline and resume collaboration when authorized peers reconnect.

- [Install on Windows and invite a teammate](INSTALLATION.md)
- [Migrate, back up and recover projects](BACKUP_AND_RECOVERY.md)
- [Review what syncs](SYNC_MATRIX.md)
- [Architecture](ARCHITECTURE.md) and [protocol](P2P_PROTOCOL.md)
- [Security](SECURITY.md) and [baseline audit](SECURITY_AUDIT.md)
- [Development status](DEVELOPMENT_STATUS.md) and [test report](TEST_REPORT.md)

## Develop

Use Node.js 24. Run `npm ci`, then `npm start` to build the UI and launch Electron. Use `npm test` to run the automated suite. On Windows, `npm run dist` builds the installer, portable binary and unpacked application. `npm run checksums` generates the artifact manifest. `npm run test:packaged` tests the unpacked and portable targets.

The Windows beta is unsigned and has no production qualification. See the development status for tested scenarios and limits.

## License

MIT
