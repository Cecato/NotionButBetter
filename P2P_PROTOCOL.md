# P2P protocol 3

Hyperswarm supplies discovery and Noise-encrypted direct streams. The topic is SHA-256 of the UTF-8 string `nbb-secure-discovery-v3:` followed by the 64-character hexadecimal project ID. Owners generate the project ID using the OS RNG. Version 1 and 2 peers use separate topics and cannot join a version 3 session. The local NBB2 envelope and signed invitation format are unchanged.

## Application authentication

1. Exchange a HELLO carrying version, project ID, Ed25519 public device ID and a fresh 256-bit nonce.
2. Each device signs a versioned and domain-separated tuple containing the Noise handshake hash, its own HELLO and the other HELLO. Reversing the order produces the other device's proof. Each recipient verifies the corresponding Ed25519 signature. Proofs from another connection are invalid.
3. An invitee presents an owner-signed ticket only to a proven pinned owner. The owner checks project, expiry, system clock, token hash, status and device, writes the used token and a new signed roster, then distributes the roster. Known members can relay valid signed rosters to other roster members. Peers persist only a higher valid revision and require the pinned owner and local project ID.
4. Both sides must send and receive READY for the currently authorized device identities before exchanging private data. Removed peers are disconnected when the higher roster is adopted, and expired leases cannot be used to send or receive application data.

A roster expires ten minutes after issue. The owner refreshes it with a higher revision when its remaining lifetime reaches five minutes. Leases trade temporary offline authority for bounded revocation lag. Two peers unaware of a removal can continue using the earlier lease until it expires. System clock drift can affect this window.

## Frames and limits

Each frame is an unsigned big-endian 32-bit length covering one type byte and its payload. The maximum frame length is 256 KiB. Fixed type IDs are defined in `desktop/wire.js`.

| Group | Messages | Meaning |
| --- | --- | --- |
| Auth | HELLO, PROOF, INVITE, ROSTER, READY | Version and identity proof, admission and authorization |
| Sync | DIRTY, VECTOR, UPDATE, ACK | Revision advertised, state vector requested, chunked Yjs difference, acknowledgement by matching transfer ID |
| Presence | PRESENCE | Device-bound display name, color and current page |
| Attachments | WANT, CHUNK, ERROR | Request at a specific offset, return one authenticated stream chunk or report it missing |

The local service admits up to eight application connections and configures four parallel Hyperswarm connection attempts. Per-connection inbound rate limits are 48 MiB and 1,200 frames per ten-second window. The outgoing queue caps at 18 MiB and observes stream backpressure. Authentication, partial frame and stalled sync timeouts are 20, 15 and 60 seconds respectively. Up to 128 KiB are reserved for a state vector and 16 MiB for an assembled Yjs delta or local document. Each transfer uses 64 KiB chunks with a 32-byte transfer ID or blob hash, a 32-bit offset and a 32-bit total size. The receiver validates message type, length, state, ordering and membership before consuming a frame. A valid Noise connection by itself receives no private application payload.

A peer acknowledges an update only after bounded Yjs staging and local snapshot commit. A status of confirmed refers to the current local revision acknowledged by at least one connected authorized replica after each connected peer has sent its initial state, with no document transfer in progress. It does not guarantee every authorized device is caught up. An offline device retains its last local commit and obtains missing updates on reconnect. A peer controlled by an attacker can misreport its own storage state.

Attachment chunks are requested by SHA-256 and offset, are restricted to references present in the project, and are independently stored authenticated at rest. The final hash and length are verified before a blob is made available. An interrupted download starts at the last complete record. A backup requires all referenced blobs to be present.
