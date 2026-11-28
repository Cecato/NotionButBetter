# Installation

The beta targets Windows x64. Download the installer, portable executable or the complete unpacked folder from a trusted build or from the Windows workflow artifact.

| Package | How to run |
| --- | --- |
| `NotionButBetter-Setup-2.0.0-beta.2.exe` | Run the NSIS installer. Launch NotionButBetter from the Start menu |
| `NotionButBetter-Portable-2.0.0-beta.2.exe` | Run the executable directly |
| `win-unpacked/NotionButBetter.exe` | Extract the entire folder before launching it |

Windows packages include Electron and all runtime dependencies. Node.js, npm and Git are only needed by developers. Check the artifact SHA-256 against the supplied `SHA256SUMS.txt`. For example, use `Get-FileHash -Algorithm SHA256 .\NotionButBetter-Setup-2.0.0-beta.2.exe` in PowerShell. The builds are unsigned, so Windows may show a SmartScreen warning. Obtain the hash separately from the builder when you distribute the files outside the artifact channel.

The installed, portable and unpacked builds use the same data profile for the same Windows account by default. The default secured files are under `%APPDATA%\notionbutbetter\secure-v2`. The installer is configured to preserve user data. To run several separate devices on one machine, add a different trusted profile switch to each shortcut, for example `NotionButBetter.exe --profile testing-bob`. Named profiles live under the normal app-data folder in `profiles/<name>`. The same profile has one active instance. All profiles depend on OS-protected credentials.

## Invite a teammate

1. Open or create a project as the owner. For an old project, use **Import legacy project** first.
2. Open **Team & sync**, choose a validity in minutes and select **Create invitation**.
3. Copy and send the invitation to the intended teammate over a private channel. Use one invitation per device. Keep the project open on the owner device.
4. On the teammate's device, set a profile name, paste the complete `nbb2-` code at **Join a friend's project**, and select **Join**.
5. Check that the device appears in **Authorized devices**. Use **Last remote persistence confirmation** and **Pending revisions** to monitor document sync. Check attachment downloads independently.

All devices in a project must use the same protocol version. The beta.2 uses protocol 3. Existing encrypted beta.1 projects can be opened locally after upgrading. Upgrade the whole team before resuming sync.

Add a third device by repeating these steps with a new invitation. If a token expires or reaches the wrong person, revoke the pending invitation and issue another. The owner must return online to renew the team's authorization after lease expiry. The app keeps already downloaded work available offline.

## Development builds

Use Node.js 24 and run `npm ci`, `npm test`, `npm run dist`, `npm run test:packaged` and `npm run checksums` on Windows. The `--install` smoke option installs and removes a test build and is intended for an isolated Windows runner. The workflow publishes temporary build artifacts without creating a GitHub release.
