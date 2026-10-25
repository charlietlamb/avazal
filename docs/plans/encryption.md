# Encryption at rest

Status: plan, 2026-10-25. Nothing is in production, so every change below may break schemas and local data. Local databases are reset and resynced once at the end of phase 2.

## Goal

Someone who gets a copy of the database, a backup, a queue message or a bucket object must not be able to read any user content: chat messages, email, calendar entries, contacts, AI output or names. The running server can still read everything, because Slack sync, mail sync and AI need plaintext. Search stays as fast as it is today.

Out of scope: end-to-end encryption (the server must read content), better-auth's own tables beyond what it already encrypts (it needs plaintext email to sign people in; OAuth tokens are already sealed with `encryptOAuthTokens`), and hiding metadata such as ids, timestamps, counts and sizes.

## Standard practice this follows

- **Envelope encryption.** A cloud master key (AWS KMS) wraps one data key per tenant scope. The master key never leaves KMS. Same model as AWS KMS, Google Tink and Slack Enterprise Key Management.
- **Authenticated encryption.** AES-256-GCM with a random 96-bit nonce, and associated data (table, column, row id) so a ciphertext cannot be moved to another row.
- **Blind indexes for search.** Keyed HMACs of normalised words stored beside the ciphertext and queried with the existing GIN index. Same pattern as AWS Database Encryption SDK beacons, CipherSweet and CipherStash. Accepted leakage: within one scope, someone with the database can tell which records share a word. They cannot recover the words.
- **Crypto-shredding.** Destroying a scope's key makes its rows, backups and search index unreadable at once.

## Best-practice checklist

| Practice | How this plan meets it |
|---|---|
| Use vetted primitives only | Node `crypto` (AES-256-GCM, HKDF-SHA256, HMAC-SHA256) and AWS SDK v3 `GenerateDataKey` and `Decrypt`. No custom crypto |
| Key separation | Separate HKDF subkeys for content, search and lookup. The auth secret is never used for data |
| Nonce safety (NIST SP 800-38D) | Random 96-bit nonces. The keyring counts seals per data key and rotates automatically at 2^30, well under the 2^32 limit |
| Ciphertext integrity and binding | GCM tag plus associated data `table:column:rowId`. Moved or tampered values fail to open |
| Key ids in data | Each sealed value, `search_terms` row and lookup column carries the data key id, so rotation never mixes keys |
| Least privilege | Server role may only call `GenerateDataKey` and `Decrypt` on one key. KMS encryption context `{scope}` is required and logged in CloudTrail |
| Key material handling | Plaintext data keys live only in memory as `Redacted`, are cached briefly (15 min), are never logged, and buffers are zeroed on eviction |
| Crypto-shredding | Destroy the data key on disconnect or deletion. Backups become unreadable without restores |
| Search leakage documented | Blind index reveals which records share words within one scope only. 32-bit truncation adds deliberate collisions, removed after opening |
| Defence in depth | Postgres and S3 disk encryption, S3 SSE-KMS, SQS SSE, TLS everywhere, log redaction, canary scan in CI |
| Recoverability | KMS key deletion protection, multi-region key, a restore drill in the runbook |

## Key hierarchy

```
AWS KMS master key (one per environment; LocalStack KMS in dev and e2e)
  └─ data key per scope (AES-256, stored wrapped in data_keys)
       ├─ content key  = HKDF(data key, "content")   AES-256-GCM
       ├─ search key   = HKDF(data key, "search")    HMAC-SHA256, truncated to 32 bits
       └─ lookup key   = HKDF(data key, "lookup")    HMAC-SHA256, 128 bits, for exact lookups
```

Scopes match what a user can disconnect or delete, so crypto-shredding lines up with the product's promises:

| Scope | Covers |
|---|---|
| `chat:<workspaceId>` | everything synced from one chat workspace |
| `mail:<mailAccountId>` | one connected mailbox: messages, bodies, threads, labels, outbox, events, attachments |
| `org:<organizationId>` | org-level data: AI settings and instructions, smart labels, contacts, calendar, scheduling |

New table `data_keys (id, scope, version, wrapped_key bytea, kms_key_id, created_at, retired_at, destroyed_at)`. Each sealed value records the `data_keys.id` it was sealed with, so rotation can run row by row.

Dev and e2e use LocalStack KMS, which compose already runs (`SERVICES: sqs,kms,s3`). Every environment therefore runs the real KMS code path. Unit tests use an in-memory key provider.

## Ciphertext format

`bytea` columns holding `version(1) | key id(16) | nonce(12) | ciphertext | tag(16)`. The associated data is `table:column:rowId`. JSON values (rich text, attachments, payloads) are serialised with their Effect Schema encoder, then sealed. Readers decode through the same Schema after opening.

## Search design

**Normalisation.** Unicode NFKC, lowercase, strip diacritics, split on anything that is not a letter or digit. This matches today's `to_tsvector('simple', …)`. Words longer than 32 characters are cut to 32.

**Index.** For each distinct word in a record, store HMAC(search key, word). Also store each word-start of 3 to 12 characters, prefixed `p:` before hashing, for search-as-you-type. Values are de-duplicated per record and carry no positions. The column is an `int4[]` with a GIN index, about 40 to 80 values per message.

**Query.**
1. Normalise and hash the query words.
2. Postgres returns up to 200 candidates with `search_terms @> $hashes`, narrowed by scope, conversation, author and date, newest first.
3. The server opens the candidates and:
   - verifies quoted phrases;
   - drops 32-bit collisions;
   - ranks by term frequency, recency and the viewer's own conversations;
   - builds highlighted snippets.

Pagination uses the `(sent_at, id)` keyset of the last candidate.

**Exact lookups** (email addresses, sender overrides, suppressions, Slack external ids if ever sealed): a `bytea` HMAC(lookup key, normalised value) column with a btree index.

**Short lists** (sidebar channels, people directory, labels): they are small per scope. The server opens and filters them in memory and keeps the opened list in the request cache. No index needed.

**Cost.** One seal plus about 60 HMACs per write, roughly 0.1 ms. Opening 200 candidates adds 1 to 3 ms per search. The GIN lookup is the same work as today.

**Kept from today:**
- whole-word, prefix and phrase search;
- `from:`, `in:`, `has:link`, `before:` and `after:` filters;
- link search: a `has:link` marker plus a hashed domain per link;
- Slack `search.messages` as a fallback for history not yet synced.

**Not supported:** typo and substring matching. Today's search doesn't do them either.

## What gets sealed

Ids, foreign keys, timestamps, enums, counts, sync cursors, rate buckets and emoji names stay readable. Everything below becomes sealed `bytea`, plus a search or lookup column where noted.

| Area | Columns sealed | Search / lookup |
|---|---|---|
| chat_messages | content, attachments, app_profile, system | `search_terms` (replaces `plain_text` and the generated `search` tsvector) |
| chat_drafts | content | none |
| chat_events | payload becomes ids only (message id, change kind). Readers fetch and open the row | none |
| chat_conversations | name, topic, purpose, properties | listed in memory |
| chat_members | name, display_name, title, email, avatar_url, pronouns, fields | email lookup; directory filtered in memory |
| chat_usergroups | handle, name, description | in memory |
| chat_files | name, title, url_private, thumb_url | `search_terms` on name and title |
| chat_orgs, chat_workspaces | name, domain, icon_url | none |
| chat_preferences | preferences | none |
| mail_messages | from_address, to_address, cc_address, headers, subject, snippet | `search_terms` on subject, snippet and addresses; lookup on from_address |
| mail_threads | subject, snippet | none |
| mail_message_bodies | sealed_text, sealed_html, attachments. Moved from `SecretBox` to the keyring and the new format | none |
| mail_outbox | message, last_error | none |
| mail_events | payload, ids only like chat | none |
| mail_labels | name | in memory |
| mail_delivery_failures, mail_recipient_suppressions | recipient or address, diagnostic, reason | lookup on address |
| ai_drafts, ai_compose_drafts | edited_body, subject, body, from_address, attachments, proposed_slots | none |
| ai_settings | instructions | none |
| ai_smart_labels | name, description | in memory |
| ai_sender_overrides, ai_smart_label_overrides | sender_email | lookup |
| contacts, contact_emails, contact_interactions, people_profiles | name, company, title, photo_url, address, display_name, emails, name_override | lookup on address; autocomplete in memory, per org |
| calendar_events, calendars | title, attendees, organizer, meeting_link, summary | none |
| scheduling_holds | label | none |
| S3 attachments bucket | object bodies sealed with the mailbox content key before upload (SSE-KMS as well) | none |
| SQS job payloads | ids only. Any payload that carries content today is changed to ids | none |

Explicitly not sealed: better-auth `users`, `sessions`, `verifications`, `invitations` and `organizations`. better-auth queries these by value. A follow-up can hash session tokens.

## Code shape

New package `packages/crypto` (Effect), used by repositories only. Services and routes keep seeing plaintext domain types.

- `KeyProvider` service: `wrap` and `unwrap` a data key. Implementations: `KmsKeyProvider` (AWS SDK v3 `@aws-sdk/client-kms`, LocalStack in dev and e2e), and `MemoryKeyProvider` for unit tests.
- `Keyring` service:
  - `keysFor(scope)` returns the current content, search and lookup keys, from an in-memory cache (15-minute TTL, never logged, held in `Redacted`);
  - `keyById(id)` opens values sealed with older versions;
  - `create`, `rotate` and `destroy` manage scopes.
- `Cipher`: `seal(scope, aad, bytes)` and `open(aad, sealed)`. Errors are tagged (`SealError`, `OpenError`, `KeyDestroyed`).
- `SealedColumn` helpers: Schema-aware `sealJson` and `openJson`, `sealText` and `openText`.
- `BlindIndex`: `normalise`, `terms(text)` (words plus prefixes, hashed), `lookup(value)`, and `queryTerms(query)`, which parses quoted phrases and the `from:` and `in:` filters.
- Log redaction: pino redact paths for every sealed field. A test asserts that log output from a seeded run has none of the canary strings.

`@avazal/auth/secret-box` is deleted. Its callers move to `Cipher`.

## Phases and gates

Each phase ends green: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, unit tests, and that phase's integration tests. Commit at the end of each phase.

1. **Crypto core.**
   - Build: `packages/crypto`, the `data_keys` migration, the KMS provider against LocalStack, the keyring cache, the cipher and the blind index.
   - Tests:
     - round trips;
     - associated-data mismatch, wrong key and destroyed key all fail;
     - nonces are unique across 1M seals;
     - normalisation matches Postgres `simple` on a fixture corpus;
     - prefix terms;
     - query parsing.
   - Benchmark: seal and open throughput, HMAC throughput.
2. **Schema.**
   - One breaking migration turns every column in the table above into sealed `bytea` and adds the `search_terms int4[]` (GIN) and `*_lookup bytea` (btree) columns.
   - Drop `chat_messages.plain_text`, the generated `search` column and `chat_messages_search_idx`.
   - Reset local databases with `bun run db:reset` and resync.
3. **Chat.**
   - Every chat repository seals on write and opens on read:
     - messages, drafts, conversations, members, usergroups, files, orgs, workspaces, preferences;
     - `apply-messages`, `directory`, `surfaces`, `search`.
   - `chat_events` becomes ids only, and the SSE feed opens rows per batch.
   - Search is rewritten on candidates plus app-side ranking.
   - Sidebar and directory filtering move to memory.
4. **Mail.**
   - Messages, threads, bodies (off `SecretBox`), outbox, events, labels, failures and suppressions.
   - The attachments bucket stores sealed objects.
   - Job payloads move to ids.
5. **AI, contacts, calendar, scheduling.**
   - AI drafts, compose drafts, settings, smart labels and overrides.
   - Contacts autocomplete in memory with address lookup.
   - Calendar events and calendars; scheduling holds.
6. **Key lifecycle.**
   - Disconnecting a chat workspace or removing a mailbox destroys its scope key at once. The existing 14-day deletion becomes clean-up.
   - Org deletion destroys every scope under it.
   - A rotation job re-seals rows and re-hashes search terms in batches under the jobs queue, resumable by `data_keys.id`.
   - Settings explains it in plain words: "Your messages are encrypted with a key only Avazal's servers can use. Disconnecting deletes the key."
7. **Infrastructure.**
   - A KMS key per environment, with an IAM policy limited to Encrypt, Decrypt and GenerateDataKey for the server role.
   - Key ARN in Infisical as `DATA_KMS_KEY_ID`.
   - S3 buckets with SSE-KMS and SQS queues with SSE.
   - Runbook for key loss and restore. A wrapped key is useless without KMS, so KMS key deletion protection is required.
8. **Verification.**
   - **Canary scan.** An integration test (and an e2e step) seeds chat, mail, AI, contacts and calendar data containing unique canary words. It runs a sync and a send, then dumps the database with `pg_dump --data-only`, every bucket object and every queue message. It fails if any canary appears outside an allow-list. The allow-list should end up empty apart from better-auth's own tables.
   - **Search parity.** Over a 5k-message fixture corpus, blind-index search returns the same result set as plain `to_tsvector('simple')` search for 200 generated queries: words, prefixes, phrases and filters.
   - **Performance.** On 200k messages, search p95 is no more than today's p95 plus 5 ms. Sync write throughput is within 10% of today.
   - **Full suites.** Desktop e2e, chat web e2e and the full web e2e, compared against the same baseline used on 2026-10-25.
   - **Live sandbox Slack** (avazal.slack.com): connect, backfill, send, receive, search, then disconnect and confirm the scope key is destroyed and its rows are unreadable.

## Risks

- **Losing the KMS key loses all data.** Mitigation: deletion protection, a multi-region key, and a restore drill in the runbook.
- **Common-word queries match many rows.** Candidates are capped at 200, newest first. Same behaviour as Slack.
- **Opening rows on every read costs CPU.** About 1 to 5 µs per value with AES-GCM; benchmarked in phase 1, with batching in repositories.
- **Breaking reset of local data.** Accepted; nothing is in production.

## Build log

### Phase 1. Crypto core

Built `packages/crypto` and the `data_keys` table (migration `0041_data_keys`).

- `KeyProvider` with `KmsKeyProviderLive` (`GenerateDataKey` and `Decrypt` with encryption context `{scope}`, config `DATA_KMS_KEY_ID`, `AWS_ENDPOINT_URL_KMS`) and `MemoryKeyProviderLive`.
- `DataKeyStore` over Postgres and in memory. `Keyring` caches one `ScopeKeys` per scope for 15 minutes. It holds the current key plus every retired key that is not destroyed, so repositories open and query synchronously once the scope is loaded. Concurrent loads share one fetch, and two processes racing to create a scope end with one key (partial unique index on the current key).
- `Cipher` (`seal(scope, aad, bytes)`, `open(aad, sealed)`), `sealedText`, `sealedJson(schema)`, `nullable`, and `sealedRow(table, codecs)`, which seals a group of columns with associated data `table:db_column:rowId` taken from the Drizzle table.
- `BlindIndex`: `normalise`, `indexTerms`, `queryHashes`, `lookupHash`, `lookupCandidates`, `parseSearchQuery`, `matchesQuery`, plus Drizzle helpers `termsMatch`, `lookupMatch` and `sealedWith`.
- LocalStack KMS key `alias/avazal-data`, created by `docker/localstack/create-keys.sh` (mounted as a LocalStack init hook).

Deviations and additions, with reasons:

- **One migration per phase, not one breaking migration.** Every phase must pass typecheck, and a schema change to sealed `bytea` breaks every repository that reads it. Each area's migration therefore lands with the code that reads it. Local databases are still reset once, after phase 5.
- **Search terms and lookups carry their key id.** Every `search_terms` array includes a per-key marker hash, so a query for key K only matches rows hashed with K, and the rotation job finds old rows through the GIN index. Lookup values are `key id (16) | HMAC (16)`, so they are 32 bytes, and queries match any live key with `IN`.
- **Cross-process nonce budget.** `data_keys.seals_reserved` is incremented in blocks of 2^16 with one `UPDATE … RETURNING`. A process seals only inside its reservation and the key rotates once the shared total passes 2^30. An in-memory counter alone would let several processes overshoot together.
- **Key wiping fails closed.** Evicted keys stay usable for a 2-minute grace period and are then zeroed. A zeroed key throws `SealError` or `OpenError` rather than encrypting with a zero key. Destroying a scope wipes its cached keys at once.
- **Normalisation differs from Postgres on compound tokens.** Postgres `simple` keeps emails, URLs, hosts, decimals and hyphenated words as extra compound lexemes and keeps diacritics and full-width forms. The blind index splits all of them into parts and folds diacritics and width, so "acme" finds `maya@acme.com`. `tests/normalise.integration.test.ts` asserts word-for-word equality with `to_tsvector('simple')` on a 400-text prose corpus and pins each documented difference.
- **Least privilege is narrower than phase 7 says.** The server never calls `Encrypt`, so its IAM policy grants only `GenerateDataKey` and `Decrypt`.

Benchmark (`bun --cwd packages/crypto bench`, Apple silicon, in-memory key):

| Operation | µs per op |
|---|---|
| seal, 180-character message | 1.36 |
| open, 180-character message | 1.23 |
| seal, 8 KiB | 5.62 |
| index terms for one message, cold (104 HMACs) | 99.8 |
| index terms for one message, warm term cache | 4.9 |
| query hashes | 0.8 |

The first run (73.7 µs per message, every term hashed) would have cost about 15 s of CPU on the 200k-message sync benchmark, against a 40.6 s baseline and a 10% budget. Each key now caches term and word hashes in memory (up to 100k entries each, cleared when full and wiped with the key). Word frequency is Zipfian, so most writes only hash new words.

Tests: round trips, moved and tampered values, another scope's key, destroyed keys, rotation, 1M unique nonces, cache expiry and wiping with `TestClock`, budget top-up and rotation at the threshold, concurrent creation in Postgres, LocalStack KMS wrap and unwrap with the wrong encryption context rejected, normalisation against Postgres, prefix terms and query parsing.

### Phase 3. Chat

Every chat table in the table above is sealed (migration `0042_chat_sealed`, which also carries this area's part of phase 2). Repositories seal on write and open on read; services, routes and the web API keep their plaintext shapes.

- One `sealedRow` per table in `packages/chat/src/repositories/sealed-rows.ts`. Associated-data row ids are the conflict keys: `conversation_id/external_id` for messages, `workspace_id/external_id` for conversations, members, usergroups, files and orgs, `account_id/conversation_id/thread_root_id` for drafts, the workspace id for workspaces and the user id for preferences.
- Scopes: `chat:<workspaceId>` for every table except `chat_preferences`, which uses `org:<organizationId>` of the row.
- Keys are loaded once per request or `ChatStore.apply` batch, before any promise or transaction code, and passed to row mappers.
- Search: `parseSearchQuery`, then `termsMatch` on `chat_messages.search_terms` beside the existing filters, newest first in rounds of 200 on the `(sent_at, external_id, conversation_id)` keyset, at most 5 rounds. Candidates are opened and kept only if `matchesQuery` holds on the normalised plain text. `relevant` ranks the verified hits (up to 100) by term frequency, recency and a boost for direct conversations and the viewer's own messages. Counts come from SQL and are verified exactly when 200 or fewer.
- Links: messages index `has:link` and `domain:<host>` per link, from URLs in the text and from link inlines. `has:link` in the query text works as well as the `has=link` parameter.
- Files match word starts of name and title through `chat_files.search_terms`. Channels, people, orgs and usergroups are opened and filtered or sorted in memory.

Deviations and additions, with reasons:

- **Phase 2 is folded into this phase for chat.** Same reason as the phase 1 note: the schema change has to land with the code that reads it. The migration truncates every chat table (cascade from `chat_workspaces`, plus `chat_preferences`), because existing plaintext cannot be resealed in SQL. Recorded in `data-loss.json`.
- **`chat_messages.system_kind`.** The huddles surface filtered on `system->>'_tag'`. The tag is an enum, so it stays readable in its own column with a partial index, and the sealed `system` keeps the payload.
- **`chat_members.email_lookup` has no reader yet.** Nothing looks members up by email today. The column is written with every member and tested, ready for the first caller.
- **Search semantics that changed.** `or` is no longer an operator: `websearch_to_tsquery` read it as OR, the blind index reads it as an ordinary word. Prefix search with `word*` is new. File search moved from substring to word-start matching. Results and counts beyond 5 rounds of 200 candidates are approximate, and a common-word query returns the newest matches rather than ranking the whole history.
- **`KeyUnavailable` is a defect in chat repositories.** Service signatures stay `Effect<A>`; a KMS outage surfaces as a 500 rather than a typed error on every chat endpoint.
- **`NullableCodec` carries a `nullable: true` marker.** Without it `SealedCells` typed non-null codecs as nullable (method bivariance), so inserts into `NOT NULL` columns did not typecheck. `sealedRow` also gained `openSome` for opening a subset of columns, used by in-memory filtering and search verification.
- **Not sealed in this phase.** `chat_members.status` (status text and emoji) is not in the plan's table and stays jsonb. Emoji names stay readable, as planned.

Tests: `chat-at-rest.integration.test.ts` seeds canaries into every sealed chat column through `ChatStore.apply`, `ChatAccounts`, `ChatDrafts` and `ChatPreferencesStore`, scans every `chat_*` table as text and hex, and reads every value back through the repositories; it also covers the email lookup. `chat-search.integration.test.ts` covers words, prefixes, phrases, exclusions, `has:link`, `from`, `in`, dates, filter-only search, a forced 32-bit collision, relevance order, 453 candidates where only the 3 oldest verify, and file, channel and people search.
