# Backup and recovery

## Formats

| Magic | Contents and validation |
| --- | --- |
| `NBB1` | Original 4-byte magic, unsigned big-endian 32-bit JSON header length, header and Yjs snapshot. Migration checks the header version, app marker, key shape and bounds, then validates the decoded document |
| `NBB2` | 4-byte magic, raw 32-byte project ID, 12-byte AES-GCM nonce, 16-byte tag, ciphertext. Magic and ID are authenticated as associated data. The versioned payload contains owner ID, local revision, document snapshot, local authorization and a pending device ticket when applicable |
| `NBE2` | Protected exchange backup. Four-byte magic and 16-byte random scrypt salt are authenticated as associated data. Scrypt uses N=65,536, r=8 and p=1. AES-256-GCM protects the versioned content, project ID and owner, Yjs snapshot and verified blob manifest |

An NBE2 backup is limited to 120 MiB. The app checks all blob sizes and hashes, rejects unreferenced or missing blob entries, validates the document schema and only merges into the original authenticated project identity. The backup carries no device private key, local disk key, pending invite or owner admission ledger.

## Export and restore

In project Settings, select **Export protected backup** and enter a strong passphrase. Wait until all referenced attachments are present. Use a new file name. Store the backup and passphrase securely and verify them with a restore drill. Attachments can also be exported individually.

To recover as a new owned project, choose **Restore protected backup** from the project list. Invite the team again. To merge with an existing replica, choose **Merge same-project backup** in that project's Settings. The project ID and owner must match. Restoring a different project cannot merge it into the current one.

## Local durability

Each profile uses an Electron singleton. The stores are encrypted with a per-profile key protected by safeStorage. Project writes flush the temporary file before replacing the live file. The containing directory is synced where supported. Windows does not explicitly fsync the directory. The design uses complete staged atomic snapshots and per-chunk authenticated resume records. It does not use a separate edit journal. An edit acknowledged by the desktop has reached its local snapshot. In-flight renderer edits can be lost on abrupt termination.

The application keeps up to five encrypted content recovery checkpoints, throttled to one per five minutes during activity, plus a final checkpoint if needed on normal project close. Checkpoints reference local blobs. If the active file cannot be authenticated or parsed, the app rejects normal open and leaves it in place. Use **Recover copy** on the project list to open the newest readable checkpoint under a new project ID. The application verifies that all referenced local attachments are available. If the newest readable checkpoint references unavailable blobs, use a protected backup containing those blobs. A checkpoint never rolls the old owner's authorization backwards. Profile secrets are required to read local snapshots. The portable passphrase backup is the recovery path if OS credentials are lost.

## Migration

Open a legacy .nbb from the project list with **Import legacy project**. The old file stays untouched. The app saves a protected archival copy and verifies it before opening the snapshot as a new project. A legacy .ydoc is accepted only from its original profile with a matching legacy project entry. The new project receives a fresh identity and authorization ledger. Legacy archive support includes the v1.8 document schema within the current document size limit. Existing inline file entries are retained for reads, and new files use the blob store. Previously copied permanent codes never authorize the new project. Keep old copies private because their headers and content remain readable, and coordinate a cutoff to avoid content diverging on the legacy protocol.

The app can relocate a live project into a newly created managed directory. It verifies the copies before switching the catalog entry and preserves the original directory. Keep the active directory on a reliable local drive. Copying or cloud-syncing live stores across multiple writers is unsupported. Use protected exports for file exchange and P2P for ongoing edits.
