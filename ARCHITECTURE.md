# Architecture

The existing Electron, React, Yjs and Hyperswarm application remains in place. The React bundle targets Chromium and follows the same Home, workspace, tree, page editor, task board and Settings flows.

| Layer | Responsibility |
| --- | --- |
| `main.js` | Electron window and origin policy, profile singleton, operation-specific IPC and native dialogs |
| `preload.js` | Fixed application methods and data-only events exposed by ContextBridge |
| `src/lib/workspace.js` | Optimistic Yjs replica, editor operations, local delivery queue and connection status |
| `desktop/vault.js` | Profile catalog, project lifecycle, migration, relocation, attachment and backup operations |
| `desktop/session.js` | Authoritative local replica, semantic validation, persistence before acknowledgement and peer state |
| `desktop/authority.js` | Device authorization and owner-signed admission and revocation |
| `desktop/wire.js` | Protocol framing, authentication transcript, byte and message budgets |
| `renderer/netproc.js` | Privileged Hyperswarm adapter. The historical filename is retained. Electron never serves it to the renderer |
| `desktop/storage.js` and `desktop/blobs.js` | Versioned AES-GCM storage, atomic snapshots, bounded backup import and resumable attachment storage |

Changes flow from React to the local session over IPC. The session stages updates in a temporary Y.Doc, validates the resulting document and writes its encrypted snapshot before acknowledging the renderer or the sending peer. A peer requests an incremental update using its local state vector. The receiver applies and persists a valid update before returning its acknowledgement. The document snapshot contains locally accepted work across reconnects and restarts. The renderer retries failed IPC submissions while it remains open.

The renderer uses an application scheme with a three-file static allowlist. The privileged operations run in Electron's main process. The original renderer-spawned network child has been replaced with a reusable main-process transport module. Bounded parsing and document validation run on that process, so large legitimate projects can affect responsiveness. Moving the session to an Electron utility process is a possible later isolation improvement.

The catalog is per OS user and optional named profile. Each project uses a managed directory indexed by its secure project ID. Relocation copies a verified encrypted snapshot, history, and attachments to a newly created directory. The source remains available for recovery. The old plaintext multiwriter folder watcher is retired. The replacement paths are authenticated P2P and explicit merges of same-project protected backups.

## Optional Linux replica

A separate headless process can eventually reuse the Session, Authority, wire, blobs and Hyperswarm modules. It should have its own editor device and be admitted with a disposable invite while the owner is online. The proposed Linux service starts with a locked volume, an OS or service credential for an encrypted private key, explicit project selection and standard structured logs. Health should report last local save, last acknowledged revision, lease expiry, attachments pending and disk space. Backup export should reuse the same content-only format and read its passphrase from a protected credential. A rotated or replaced headless device must be re-admitted. Container networking must allow the necessary Hyperswarm UDP traffic. An editor replica can relay an unexpired signed roster but cannot renew it after the owner goes offline.

No Linux runner, secret-provider adapter, container image or deployment was added. The desktop uses direct peers and has no VPS dependency.
