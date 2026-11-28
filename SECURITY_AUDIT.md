# Security audit

Baseline inspected at upstream commit `80f5182d998cb7afaab88e87f0b3f8db8d0d4a33`. The audit covered the tracked tree, entry points, application state, collaboration flows, editor and task model, and package definitions.

| File | Baseline evidence | Change |
| --- | --- | --- |
| `main.js` | Node integration enabled, Electron isolation disabled, arbitrary dialog options, unrestricted external URLs, non-atomic PID marker | Sandboxed window, sender and frame checks, restricted operations, deny navigation and permissions, profile singleton |
| `renderer/netproc.js` | Raw frames accumulated without bounds, send and discovery errors suppressed, DHT key treated as access | Hyperswarm adapter with a separate bounded and authenticated application protocol |
| `renderer/index.html` | A CSP meta tag accompanied a Node-enabled renderer | CSP response headers and a fixed application resource allowlist |
| `src/lib/workspace.js` | Renderer used Node crypto, disk and child process, pushed state vectors and awareness at connection open | Optimistic in-memory renderer with validated IPC and a privileged durable session |
| `src/lib/appdata.js` | Plaintext settings included reusable project keys and arbitrary project paths | Dedicated catalog contains project IDs and public owner identifiers. Device secrets are protected |
| `src/components/Home.jsx` | Permanent token and unencrypted project import | Expiring signed invitations, validated legacy migration and protected recovery |
| `src/components/Shell.jsx` | Status derived from connection count, global debug workspace, automatic legacy file unlink after rename | Acknowledgement and error status, validated team controls, maintained project display name |
| `src/components/PageEditor.jsx` | Reorder deleted a block and copied its text to a new Y.Map | Order updates keep the original block and Y.Text |
| `src/components/ProjectFile.jsx` | Plaintext export and merge, renderer-side disk access, unchecked move target | Encrypted backup and copy validation, controlled relocation and trash restoration |
| `package.json` and `build.mjs` | Windows unpacked target, CommonJS renderer with Node dependencies | Browser renderer, Windows NSIS, portable and unpacked, CI, artifact checksums |

The original Y.Doc held nodes, tasks, blocks, members and name. Yjs Awareness propagated current page and display data. Theme, language, configuration, selected page, expansion, board filters and project paths were local. The baseline had tombstones for nodes and tasks without a restoration screen, no attachments transport, no durable remote confirmation and no deterministic handling of cyclic page moves. A watched external file could be merged without checking the project key. The original file header itself included the reusable key.

The offline model relies on editor trust and the owner signing key. An authorized editor can read all document data, rewrite content and claim to have persisted a revision. The signed authorization list is outside Yjs, so a CRDT update cannot grant access. Application-frame restrictions do not prevent a fully compromised renderer from using its supported editing commands. A privileged service loop still handles parsing and saves. Broad fuzzing and soak tests are pending. See [SECURITY.md](SECURITY.md), [P2P_PROTOCOL.md](P2P_PROTOCOL.md) and [TEST_REPORT.md](TEST_REPORT.md).

The full npm audit listed six moderate findings in the development packaging tree, all through the minimatch advisory GHSA-g3hv-75wg-m249. The production dependency audit returned zero advisories. Electron itself is distributed with the package and should be kept current regardless of npm audit output.
