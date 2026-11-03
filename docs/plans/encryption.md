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
| Defence in depth | Postgres and S3 disk encryption, S3 SSE-S3 (objects are already sealed app-side; SSE-KMS dropped for cost), SQS SSE, TLS everywhere, log redaction, canary scan in CI |
| Recoverability | KMS key deletion protection (key policy), a restore drill in the runbook. Single-region key for cost: a region outage stops new scope loads until it recovers |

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

**Index.** For each distinct word in a record, store HMAC(search key, word). Also store the word-starts of 3 and 5 characters, prefixed `p:` before hashing, for search-as-you-type (see the phase 8 build log). Values are de-duplicated per record and carry no positions. The column is an `int4[]` with a GIN index, about 50 values per message.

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
| member_settings | chat_preferences | none |
| mail_messages | from_address, to_address, cc_address, headers, subject, snippet | `search_terms` on subject, snippet and addresses; lookup on from_address |
| mail_threads | subject, snippet | none |
| mail_message_bodies | sealed_text, sealed_html, attachments. Moved from `SecretBox` to the keyring and the new format | none |
| mail_outbox | message, last_error | none |
| mail_events | payload, ids only like chat | none |
| mail_labels | name | in memory |
| mail_delivery_failures, mail_recipient_suppressions | recipient or address, diagnostic, reason | lookup on address |
| ai_drafts, ai_compose_drafts | edited_body, subject, body, from_address, attachments, proposed_slots | none |
| member_settings | ai_instructions | none |
| ai_smart_labels | name, description | in memory |
| ai_sender_overrides, ai_smart_label_overrides | sender_email | lookup |
| contacts, contact_emails, contact_interactions, people_profiles | name, company, title, photo_url, address, display_name, emails, name_override | lookup on address; autocomplete in memory, per org |
| calendar_events, calendars | title, attendees, organizer, meeting_link, summary | none |
| scheduling_holds | label | none |
| S3 attachments bucket | object bodies sealed with the mailbox content key before upload (SSE-KMS as well) | none |
| SQS job payloads | ids only. Any payload that carries content today is changed to ids | none |

Explicitly not sealed: better-auth `users`, `sessions`, `verifications`, `invitations` and `organizations`. better-auth queries these by value. A follow-up can hash session tokens.

## Code shape

New package `packages/crypto` (Effect). Encryption is a layer under the repositories, like middleware: services, domain code, routes, jobs and sync see plaintext domain types only.

- **Declaration.** One `sealedTable(drizzleTable, spec)` per sealed table, next to its repository (`packages/chat/src/repositories/sealed-tables.ts`, `packages/mail/src/repositories/sealed-tables.ts`, or inside the only repository that uses it). The spec holds every sealing fact of the table and nothing else does:
  - `scope: [key, chatScope | mailScope | orgScope]`, the row key that names the key scope;
  - `rowId: [columns]`, joined with `/` into the associated data `table:db_column:rowId` (a lookup column may be part of it; it is hex-encoded);
  - `cells: { prop: Schema }`, the sealed columns. Cells that encode to a string are sealed as UTF-8, the rest as JSON of their Schema encoding. `null` stays SQL `NULL`;
  - `search: { from, text, tags? }`, the cells that feed `search_terms`;
  - `lookups: { column: { from, value } }`, the cells that feed `*_lookup` columns.
- **`SealedTables`** service, the only way repositories touch sealed rows: `seal(table, rows)` (fills `search_terms` and lookups from the same keys in the same row, so the rotation invariant holds by construction), `open(table, rows)`, `match(table, scopeId, query, tags?)` for `search_terms`, and `lookup(table, column, scopeId, value)`. Keys are loaded once per scope per call. Rows of a destroyed scope or key are dropped on open, so callers see not-found; tampering and KMS outages are defects. `sealedTablesAsync` is the same API as promises, for repositories that work inside a Drizzle transaction. `Table.matches(cells, query, tags?)` verifies a search candidate after opening.
- **`Cipher`**: `seal(scope, aad, bytes)` and `open(aad, sealed)` for blobs: attachment objects (`packages/mail/src/repositories/sealed-objects.ts`, decorating the plain object store), the attachment upload grant and the chat ingest job payload.
- **`Keyring`**: key lifecycle only (`forScope`, `create`, `rotate`, `destroy`, `keyById`), over `KeyProvider` (`KmsKeyProvider` with AWS SDK v3 and LocalStack in dev and e2e, `MemoryKeyProvider` in unit tests) and `DataKeyStore`.
- **Layers**: `CryptoLive`, `CryptoMemoryKmsLive` (integration tests) and `CryptoMemoryLive` (unit tests) provide `Keyring`, `Cipher` and `SealedTables`.
- **Import boundary.** Only `packages/*/src/repositories/**`, `packages/crypto` and the server composition root `apps/server/src/app.ts` import `@avazal/crypto` (tests, scripts and benches may import layers). `packages/crypto/tests/import-boundary.test.ts` enforces it. The package exports only the declaration, the accessor, `Cipher`, `Keyring`, scopes, errors, layers and log redaction.
- Search parsing (`parseSearchQuery`, `matchesQuery`) and normalisation live in `@avazal/schema/search-query` and `@avazal/schema/search-text`, free of crypto types.
- Log redaction: a logger wrapper that prints annotations named after sealed fields as `[redacted]`. A test asserts that log output from a seeded run has none of the canary strings.

`@avazal/auth/secret-box` is deleted. Its callers moved to the keyring.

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

## Device cache

The desktop app and the web app keep a copy of the query cache on the device, so the app opens with yesterday's data and refreshes in the background (`apps/web/src/data/device-cache`).

- **What is written.** Only queries that are long-lived by policy (`isLongLived` in `data/policy.ts`: `STREAMED` and `polled`) and finished successfully. Tokens, the session, Slack cookies and short-lived queries are never written. A query whose data holds anything other than plain objects, arrays and dates is skipped rather than restored wrongly.
- **Sealing.** The whole snapshot is one AES-256-GCM blob with a fresh 12-byte IV per save, stored in IndexedDB under the user's id.
  - Desktop: the key is 32 random bytes made in the main process, stored in `userData/device-cache.key` sealed with Electron `safeStorage` (the macOS Keychain). The renderer imports it as a non-extractable `CryptoKey`.
  - Web: a non-extractable WebCrypto key stored in IndexedDB beside the data. This stops casual reads of the files on disk, not a script running in the page or someone with the browser profile.
- **Lifetime.** A snapshot from another build or older than 7 days is ignored. Sign-out wipes the store, including the web key. Switching accounts forgets the remembered user, so the next launch never shows the previous account's data.
- **Boot.** The last signed-in user is remembered in `localStorage` (id only). On launch the app restores that user's snapshot and checks the session in the background. If the session has ended or belongs to someone else, the store is wiped and the page reloads as soon as that check returns; until then the restored data is on screen. An unreachable server keeps the cached data showing, which is the offline case. Restored queries are marked stale, so every screen refetches when it mounts.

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

### Phase 4. Mail

Every mail table in the table above is sealed (migration `0043_mail_sealed`, which also carries this area's part of phase 2). Repositories seal on write and open on read; services, routes and the web API keep their plaintext shapes. `@avazal/auth/secret-box` is deleted and message bodies move to the keyring.

- One `sealedRow` per table in `packages/mail/src/repositories/sealed-rows.ts` (`messageCells`, `threadCells`, `bodyCells`, `outboxCells`, `labelCells`), and `packages/deliverability/src/repositories/sealed-rows.ts` for failures and suppressions. Associated-data row ids are the conflict keys: `account_id/provider_message_id` for messages, `account_id/provider_thread_id` for threads, `account_id/provider_label_id` for labels, the message id for bodies, the outbox id for the outbox, `report_message_id/hex(recipient_lookup)` for failures and `account_id/hex(address_lookup)` for suppressions. The message upsert keeps the existing row's id on conflict, so the row id never depends on a freshly minted id.
- Scope: `mail:<accountId>` for every table. Keys are loaded through `mailKeyring` (`packages/mail/src/repositories/mail-keys.ts`) once per call for one account, or once per distinct account for per-viewer reads (`accounts(ids)`, `openRows`). `KeyUnavailable` is a defect, as in chat.
- `mail_messages` gains `search_terms` (subject, snippet and addresses, plus a tag `addr:<email>` per address in from, to and cc), `from_lookup` (the sender email), `rfc822_lookup` (the `Message-ID` header) and `auto_submitted`. All four are written in the same statement as the sealed columns; the upsert updates `search_terms` with `snippet`.
- Message-ID lookups (`MailStore.messageByRfc822Id`, used for bounces, and the sandbox provider's `findByMessageId`) use `lookupMatch` on `rfc822_lookup` instead of `headers ->> 'message-id'`, which is dropped with its index. Sender comparisons (sender overrides, label overrides, spam rescue) use `from_lookup`. "Known address" checks (`knownAddresses`, spam rescue's "written to") match the `addr:` tag with `termsMatch` and verify by opening to and cc.
- `refreshThreads` copied the latest message's subject and snippet into `mail_threads` in SQL. Ciphertexts are bound to their table and row, so it now selects the latest message per thread with `DISTINCT ON`, opens both, and re-seals the changed threads in one `UPDATE … FROM (VALUES …)`.
- `packages/ai` thread facts keep ids, labels, dates, counts and joins on ids in SQL and return the sealed cells; the counterpart, "sent last to someone else", the sender-override join and the waited-contact join are computed after opening, with two follow-up queries on the still plaintext `sender_overrides` and `contact_emails` (phase 5 seals those). Owner replies page sent messages and filter `in-reply-to` in memory.
- Failures and suppressions are keyed by `recipient_lookup` and `address_lookup` (primary keys), so lookups ignore case and surrounding spaces.
- `mail_events`: `outbox.updated` drops `error`. `MailStore.eventsAfter` adds it back to `failed` events from the opened outbox row, so `/v1/mail/events/list` keeps its shape. Every other event already carried ids and enums only.
- Attachments: the store seals each object before `put` and opens after `get` (AAD `mail_attachments:object:<key>`), records the plaintext size in object metadata for `head`, and `copy` opens and re-seals under the new key instead of a server-side copy. The browser no longer PUTs to a presigned S3 URL: `presignUpload` returns `/v1/mail/attachments/<id>/content` with the same headers, and the server endpoint seals and stores the bytes. The web client is unchanged (it PUTs to whatever `url` it gets).
- Job payloads: every mail, AI and contacts job already carried ids only. `ChatIngest` carried the raw Slack webhook body; it now carries `sealedPayload`, the body sealed with the workspace key (AAD `chat_jobs:payload:<workspaceId>`), opened by the worker before processing.

Deviations and additions, with reasons:

- **Phase 2 is folded into this phase for mail.** Same reason as for chat. The migration truncates `mail_threads` (cascading to messages, bodies and their dependants), labels, outbox, events, failures and suppressions. Mail accounts and their sync cursors are kept, so a local mailbox does not re-import old mail until the planned reset after phase 5. Recorded in `data-loss.json`.
- **Attachments use the organization key, not the mailbox key.** Attachment keys are `org/<organizationId>/att_<id>`, and the `Attachment` value that drafts and outbox messages carry has no mailbox: a file is uploaded before a sender is chosen and can be sent from any of the user's mailboxes. Objects are therefore sealed with `org:<organizationId>`. Removing a mailbox does not shred its sent attachments; deleting the organization does. Received attachments are stored only when a message is forwarded (copied into the store for the outgoing message); downloads fetch them from Gmail.
- **`mail_messages.auto_submitted` is readable.** Thread facts order a thread's messages by "is an auto-reply" inside a lateral join. Moving that to memory would mean opening every message of every listed thread, so the flag is stored next to `delivery_report`, like `chat_messages.system_kind`.
- **The upload goes through the server.** A presigned PUT would put plaintext in S3. Routing the bytes through `PUT /v1/mail/attachments/:attachmentId/content` keeps the UX (same XHR with progress) and closes that window. Size is checked against the 25 MB message limit on upload; the declared size is still verified against `head` at send time.
- **Semantics that changed.** "Written to" for spam rescue and `knownAddresses` now require an exact address in to or cc (the SQL matched substrings). Address lists are parsed with `parseAddressList`, so quoted commas in display names no longer split an address. Owner replies look at the newest 500 sent messages with bodies at most. Delivery-failure and suppression lookups are case-insensitive. After a key rotation, a failure or suppression for an address already stored under the old key can be inserted a second time until the rotation job re-hashes it (the primary key is on the lookup hash).
- **Not sealed in this phase.** `mail_accounts.email` and `status_reason`, and the `domain` of `sending_health.changed` events, are not in the plan's table; they name the mailbox itself, not its content. The AI-owned tables (`mail_drafts`, `ai_*`, sender and label overrides), contacts, calendar and scheduling are phase 5; their readers of mail tables were updated now.
- **Test harness gotcha.** The keyring's sweep fiber repeats every minute. When the crypto layer is built under a `TestClock` and a test then calls `TestClock.setTime` to a far date, the clock replays every sweep in between and the test hangs. Harnesses build the crypto layer outside `TestContext` (`packages/scheduling/tests/crypto-layer.ts` uses `Effect.withClock` around `Layer.build`).
- **Web e2e helpers still read plaintext.** `apps/web/e2e/support.ts` (`sentThreadId`, `outboxRows`) and `specs/09-attachments.spec.ts`, `specs/15-thread-attachments.spec.ts` query `mail_messages.subject`, `mail_threads.subject` and `mail_outbox.message` with SQL. They need to go through the API or open rows with the keyring before the web e2e suite runs again. The upload interception in `09-attachments.spec.ts` already points at the new server path.
- **Label names equal their provider ids today.** Synced labels are the folder, `unread` and `starred` tags, so the sealed `mail_labels.name` holds the same value as the readable `provider_label_id`. Nothing reads `labelCells` yet; the seal matters once real Gmail label names are stored.
- **S3 metadata stays readable.** Objects keep `ContentType` and the plaintext size as metadata; both are metadata the plan accepts.

Tests: `apps/server/tests/mail-at-rest.integration.test.ts` seeds canaries through gmail-fake sync, compose send, a server-side upload, a forward, a bounce, a scheduled send and a failed send. It scans every `mail_*` table as text and hex and every object in the test bucket, then reads each value back through the API and repositories; it also covers `rfc822_lookup` threading, `from_lookup` in any case, suppression and failure lookups, and asserts that mail events and every recorded SQS job body contain only ids, enums and dates. `packages/ai/tests/sealed-mail-reads.integration.test.ts` covers the rewritten thread facts, spam rescue, sender lookups and owner replies. `packages/deliverability/tests/repositories.integration.test.ts` checks failures and suppressions at rest and case-insensitive lookups. `packages/mail/tests/s3-attachment-store.integration.test.ts` checks sealed objects, copy and the upload limit. `packages/chat-sync/tests/chat-sync.integration.test.ts` asserts the queued `ChatIngest` job does not contain the message text (it fails when the payload is enqueued unsealed).

### Review fixes

A code review of phases 3 and 4 found the items below.

Crypto core:

- **Reads no longer consume nonce budget.** Phase 1 reserved 2^16 seals whenever a scope was loaded, so read-only paths reserved budget every 15 minutes per process and would eventually force rotations. Seals are now counted where they happen and flushed to `data_keys.seals_reserved` (`+=` the exact count) every 4,096 seals, every minute and at shutdown. The counter survives cache reloads. Rotation still triggers past 2^30. A crash loses at most a minute of counts, far inside the 2^32 limit.
- **One shared term cache.** Term and word hashes live in one bounded two-generation cache keyed by key id and term (200k entries), instead of 200k entries per key, so memory no longer grows with the number of scopes.
- **Destroyed scopes refuse new keys.** `forScope` on a scope whose keys are all destroyed fails with `KeyDestroyed` instead of minting a fresh key, so a sync racing a disconnect cannot re-seal under a new key. `Keyring.create(scope)` mints one explicitly on reconnect.
- **Smaller fixes.** The scope cache claims an entry synchronously, so two concurrent misses share one load. `keyById` caches key id to scope instead of querying per open. Queries keep at most 32 terms and 8 phrases. `sealedRow` gained `tryOpen`, returning `Either` with `OpenError | KeyDestroyed`.
- **Log redaction.** Effect logging is used, not pino, so redaction is a logger wrapper (`@avazal/crypto/log-redaction`): annotations named after sealed fields (`subject`, `body`, `email`, `name`, `content`, …) print as `[redacted]`. It is wired into the server in `apps/server/src/app.ts`. The canary scan in phase 8 checks real log output.

Chat and mail:

- **One keyring helper.** `chat-keys.ts` and `mail-keys.ts` are deleted. Repositories use `scopedKeyring(chatScope | mailScope | orgScope)` and `openRows` from `@avazal/crypto/scoped-keyring`.
- **Chat resync no longer re-seals unchanged messages.** `mergeMessage` takes the metadata path for an equal version when the stored content, attachments, app profile, system payload and known pin state equal the incoming ones. The check opens the stored cells (about 1 µs each) instead of sealing four cells and hashing about 100 terms. An equal version with different content, such as a late link unfurl, is still written. The on-behalf-of-person rewrite now runs before the merge, so the metadata path writes the same author as the write path.
- **Gmail upsert seals only what it writes.** Threads that already exist are looked up first and not sealed again. Messages whose stored snippet equals the incoming one only update labels, `synced_at` and `needs_body`, grouped by label set, with no sealing. New messages and changed snippets are sealed in full, and on conflict every sealed column, `search_terms` and the lookups are written together, so the rotation invariant holds.
- **`knownAddresses` is one query.** One `UNION ALL` of per-address candidate queries, each still capped at 20 rows, so a busy sender cannot crowd out a rare one. Candidates are opened and checked for an exact address in from, to or cc.
- **Member search uses a cache.** `MemberNames` (`packages/chat/src/repositories/member-names.ts`) is an Effect `Cache` of each workspace's opened member names, 30 s TTL, holding no key material. `ChatStore.apply` invalidates a workspace after it writes a `MemberUpserted` change. The layer is provided by `ChatStoreLive`, `ChatReadsLive` and `ChatDirectoryLive`, and Effect's layer memoisation shares one instance in a single build. Another process sees a member change within the TTL. Channel search stays uncached because it reads the viewer's own memberships. The usergroups page is one listing per visit, not a per-keystroke search.
- **Casts removed from `mail-store.ts`.** Ids go through `toMailAccountId` and `toMailMessageId`. The failed-outbox payload decodes through a struct schema with an index signature, so the other payload fields are kept without a cast.
- **Search hydration still opens content a second time.** Verification already opens it. Passing it through would change the row type that `searchMessageRows`, `hydrateMessages` and `messageFieldsFromRow` share with non-search callers, and it saves at most one open per returned hit (about 1.2 µs each, under 0.1 ms per search). Not done.
- **`ChatIngest` payloads are bound to their delivery.** The job carries the provider `deliveryId`, and the associated data is `chat_jobs:payload:<workspaceId>/<deliveryId>`, so a payload copied into another job fails to open. A sealed payload over 254 KiB (the 256 KiB SQS limit less 2 KiB for the job envelope) fails `IngestPayloadTooLarge`. `receive` logs it with ids and size only and does not enqueue it. Before sealing, an oversized body failed the SQS send and the webhook returned 500, so Slack kept retrying. The dropped event is expected to come back through reconcile or backfill; that path is not tested.
- **Attachment uploads need a grant.** `presignUpload` returns `/v1/mail/attachments/<id>/content?grant=<token>`, where the token is the caller's user id sealed with the organization key and associated data `mail_attachments:upload:<key>`. The upload route refuses with 403 when the grant does not open for this user and key, or when the object already exists. Without this, any member of the organization could overwrite another member's uploaded file by its id. The head check and the put are not atomic, so only the grant holder can race their own upload. The web client needs no change, and the e2e route matcher in `09-attachments.spec.ts` now expects the query string.
- **Destroyed scopes.** No chat, mail, AI or contacts test destroys a scope and then reuses it. Only the crypto tests do, and they call `keyring.create` first.

Tests: `message-merge.test.ts` (equal version paths) and `chat-store.integration.test.ts` (an unchanged resync keeps the sealed body byte for byte, a changed body at the same version is written); `sync-mailbox.integration.test.ts` "MailStore resync" (a label-only change keeps every sealed cell and `search_terms`, a new snippet reseals the row); `sealed-mail-reads.integration.test.ts` (known addresses with 25 messages from one sender and one rare cc); `chat-search.integration.test.ts` (people search sees a rename, an addition and a deletion straight after the sync writes them, which fails without invalidation); `chat-sync.integration.test.ts` (a payload opens only for its own delivery, and an oversized event is not enqueued); `s3-attachment-store.integration.test.ts` and `attachments-api.integration.test.ts` (a colleague's grant, another upload's grant, a forged or missing grant and a second upload are refused).

### Accessor refactor

Sealing moved behind one declaration per table and one accessor, so encryption reads like middleware and business logic never sees it.

- `sealedTable` declarations: `packages/chat/src/repositories/sealed-tables.ts` (messages, conversations, members, usergroups, files, orgs, workspaces), `packages/mail/src/repositories/sealed-tables.ts` (messages, threads, bodies, outbox, labels), and in-file declarations for chat drafts and preferences and mail failures and suppressions. `SealedTables` (and `sealedTablesAsync` for Drizzle transactions) is the only seal, open, search and lookup path. Blobs (attachment objects and upload grants in `packages/mail/src/repositories/sealed-objects.ts`, the chat ingest payload in `packages/chat-sync/src/repositories/ingest-payload.ts`) go through `Cipher`.
- Deleted: `sealed-column.ts` (`sealedRow`, `sealedText`, `sealedJson`, `nullable`, `cellAad`), `scoped-keyring.ts`, the three `sealed-rows.ts` files with their row id builders and `sealMessage`/`messageIndex`, `blind-sql`'s unused `sealedWith`, every `keys: ScopeKeys` parameter and every `tryOpen`. `@avazal/crypto` no longer exports `blind-index`, `blind-sql`, `scope-keys`, `data-key-store*`, `key-provider`, `memory-key-provider` or `errors`.
- Services that held crypto logic now call repositories: contacts (`contactDetails`, `threadMail`), scheduling (`ownedDrafts`), ai (`makeForwardSource`), mail's sandbox provider (`MailStore.sentByRfc822Id`), the attachment store (`sealedStorage`) and chat-sync ingest. The import boundary test passes.

Accessor extensions, each with a test in `packages/crypto/tests/sealed-tables.test.ts`:

- **Text cells stay UTF-8.** A cell whose Schema encodes to a string is sealed as raw UTF-8, every other cell as JSON, so rows written by phases 3 and 4 open unchanged and associated data is byte-identical.
- **Row ids may name a lookup column**, which `seal` derives first and the associated data hex-encodes (failures and suppressions).
- **The scope key need not be a column** (`mail_message_bodies` and `chat_drafts` have no account or workspace column; callers put it in the row).
- **Lookup columns are typed** on sealed rows, so inserts into `NOT NULL` lookup columns typecheck, and `open` types a `NULL` cell (left joins) as `| null`.
- **`sealedTablesAsync`**, the same four calls as promises bound to the layer runtime, for chat's apply path and promise-based readers.

Behaviour changes, by design of the accessor: rows of a destroyed scope or key are dropped on read (callers see not-found) instead of failing the request; an ingest job whose workspace key was destroyed is dropped with a log line; contact detail leaves out threads of a destroyed mailbox scope; `ownedDraft` returns `NoDraft` in that case. Search verification opens all four message cells instead of content alone.

Line counts. `packages/crypto/src`: 1857 before (the brief's measure; 1848 by `git show HEAD`), 1871 after, with the accessor (441 lines) replacing `sealed-column.ts` and `scoped-keyring.ts` (233). The 55 files that imported `@avazal/crypto` outside crypto: 12230 lines before; the same set plus the four new declaration and blob files (331 lines): 11999 after. Across `packages` and `apps`, tracked files went 3676 lines down and 2771 up.

Tests: every unit suite (2288 pass), and the integration suites of chat (23), chat-sync (9), mail (17), ai (71), contacts (20), scheduling (14), deliverability (3), crypto (8) and apps/server (154 pass; the 4 failures are the known ones in inbox, send-gmail and outbox retries).

### Phase 5. AI, contacts, calendar, scheduling

Every table in the AI, contacts, calendar and scheduling rows of the table above is sealed, plus `chat_members.status` (migration `0044_phase5_sealed`). Repositories seal on write and open on read through `SealedTables`; services, routes and the web API keep their plaintext shapes.

Declarations, scopes and associated-data row ids:

| Declaration | Where | Scope | Row id | Sealed cells | Search / lookup |
|---|---|---|---|---|---|
| `MailDrafts` (`mail_drafts`) | `@avazal/mail/sealed-drafts` | `mail:<accountId>` | `id` | status (it holds the generated body), edited_body, attachments, proposed_slots, acceptance | none |
| `ComposeDrafts` (`mail_compose_drafts`) | `@avazal/mail/sealed-drafts` | `mail:<accountId>` | `id` | to, cc, bcc, subject, body, from_address, attachments | none |
| `AiMemberSettings` (`member_settings`) | `@avazal/ai/sealed-tables` | `org:<organizationId>` | `organization_id/user_id` | ai_instructions | none |
| `SmartLabels` | `@avazal/ai/sealed-tables` | `org:` | `id` | name, description | in memory |
| `SenderOverrides`, `SmartLabelOverrides` | `@avazal/ai/sealed-tables` | `mail:<accountId>` | `account_id/hex(sender_lookup)`, `label_id/account_id/hex(sender_lookup)` | sender_email | `sender_lookup` (primary key) |
| `Contacts` | `@avazal/contacts/sealed-tables` | `org:` | `id` | name, company, title, photo_url, name_override | in memory |
| `ContactEmails` | `@avazal/contacts/sealed-tables` | `org:` | `organization_id/user_id/hex(address_lookup)` | address | `address_lookup` (primary key) |
| `ContactInteractions` | `@avazal/contacts/sealed-tables` | `org:` | `organization_id/user_id/source_id/kind/hex(address_lookup)` | address, display_name | `address_lookup` (primary key, btree) |
| `PeopleProfiles` | `@avazal/contacts/sealed-tables` | `org:` | `account_id/resource_name` | emails, name, photo_url, company, title | `search_terms` with a tag `email:<address>` per email |
| `CalendarCalendars`, `CalendarEventsTable` | `@avazal/contacts/sealed-calendar` | `org:` | `account_id/google_id`, `calendar_id/google_id` | summary; title, attendees, organizer, meeting_link | none |
| `CalendarHolds` | in `packages/scheduling/src/repositories/holds.ts` | `org:` | `id` | label | none |
| `ChatMembers` | chat | `chat:` | unchanged | adds status | unchanged |

- Contacts: autocomplete moved to memory. `ContactDirectory` (`packages/contacts/src/repositories/contact-directory.ts`) is an Effect `Cache` of each owner's opened, visible contacts and addresses (30 s TTL, no key material), shared by `ContactSearchLive` and `ContactBookLive`; `ContactBook.update` invalidates it. Ranking is today's SQL in code: exact address, address prefix, display-name prefix, word prefix, then strength and latest interaction, eight results. Display names (`name_override` over `name`) and each contact's first address are computed after opening, replacing `contactDisplayName` and the `min(address)` subquery.
- Exact address work (`contactsByAddress`, history, recent threads and meetings, "known contact" thread counts, reply hours in thread facts) matches the lookup columns, in chunks of 500 addresses per query. People profiles are found by their `email:` tags and verified after opening.
- Calendar sync seals each batch with one `SealedTables.seal` call (keys once per batch). Busy times open attendees to find events the user declined. The calendar list sorts by name after opening.
- AI: thread facts open the draft, the sender override and the contact address after the SQL that still joins on ids. Draft writes that only had an id now carry the account (`saveEdit` takes the owned draft, `attachOutbox` gets `accountId`). `writeGenerated` updates the locked row under its existing id instead of an upsert that could keep an old id. Settings are read with their own query instead of a join, because the cell must be opened.
- Scheduling services take typed `proposedSlots` and `acceptance` from the opened draft instead of decoding JSON.
- A schema guard (`packages/db/tests/readable-columns.test.ts`, a unit test) walks every Drizzle table and fails when a `text`, `varchar` or `json` column is neither sealed nor on an allow-list with a one-line reason. better-auth tables are allowed whole. It also fails on stale entries.
- Web e2e helpers (`apps/web/e2e/sealed-rows.ts`) read sent messages, outbox rows, reply-draft attachments and compose drafts through `CryptoLive` with the stack's `DATA_KMS_KEY_ID`, instead of SQL over sealed columns.

Deviations and additions, with reasons:

- **Sender and label overrides use the mailbox key.** Both tables are keyed by account, so removing the mailbox shreds them with its mail, and lookups need no organization query. The plan's scope table lists org-level data only.
- **Calendar declarations live in `@avazal/contacts`.** `contacts` reads calendar events and `calendar` depends on `contacts`, so the declaration sits in the lower package. Calendar rows use the organization key, as planned, so removing a mailbox does not shred its calendar until the rows are deleted.
- **`ai_settings` gains `organization_id`.** Settings are per user, but keys are per organization. The row records the organization whose key sealed it; a write from another organization reseals and moves it.
- **`ai_settings.instructions` is nullable.** A sealed column has no default. `null` reads as no instructions.
- **Smart label names are unique in code only.** The `lower(name)` unique index cannot exist over ciphertext. Creates and updates already check names under the per-user advisory lock, so the index and its error mapping are removed.
- **Rotation leaves duplicates possible.** As for suppressions in phase 4, a contact address, interaction or override written under a new key does not conflict with the same value under the old key until the rotation job re-hashes it.
- **Comparisons moved to JavaScript.** Sorting by contact or calendar name and the minimum address use JavaScript string order, not the Postgres collation.
- **Not sealed.** Ids, enums, Google ids and etags, colours, time zones, `mail_classifications.labels` (label ids and probabilities), `scheduling_preferences` (minute ranges and an enum) and `sender_overrides.action` (an enum). The guard's allow-list names each one.
- **Data loss.** The migration truncates every phase 5 table and deletes the people and calendar sync rows so they resync. Pins, hides, renames, AI settings and smart labels are reset. Chat member statuses are cleared and return with the next member sync. Recorded in `data-loss.json`.

Tests: `packages/contacts/tests/contacts-at-rest.integration.test.ts` (contacts, emails, interactions, people profiles, calendars and events at rest, read back through the contact book, autocomplete by name and address prefix, address lookup with case and spaces, profile tags), `packages/ai/tests/ai-at-rest.integration.test.ts` (settings, labels, sender and label overrides with lookups in any case, generated, edited and accepted drafts, compose drafts), the hold label case in `packages/scheduling/tests/holds.integration.test.ts`, and the member status canary in `chat-at-rest.integration.test.ts`. Existing suites seed through the declarations (`packages/contacts/tests/sealed-seed.ts`).

### Phase 6. Key lifecycle

Disconnecting destroys keys at once, and a rotation job re-seals a scope in batches under the jobs queue.

- **Crypto-shredding.** `ChatDeletion` moved to `packages/chat/src/repositories/chat-deletion.ts` (it was database code under `services/`) and destroys `chat:<workspaceId>` whenever it deletes a workspace: on `deleteWorkspace`, and in `revokeAccount` when the last account leaves. A workspace other users still have connected keeps its key. `MailAccounts.detach` became `MailAccounts.remove`, which clears the auth link and destroys `mail:<accountId>`; mail rows stay in place, sealed and no longer openable, and reconnecting creates a new mailbox id with a fresh key. Deleting an organization runs better-auth's `beforeDeleteOrganization`, which calls the new `OrganizationDeletion` hook (`packages/auth/src/organization-deletion.ts`). Its implementation, `packages/keys/src/repositories/organization-keys.ts`, destroys `org:<id>` and every chat and mail scope of the organization before the cascade removes them.
- **Late jobs.** `apps/server/src/worker/destroyed-scope.ts` turns a `KeyDestroyed` defect (thrown directly by `SealedTables.seal`, or wrapped in a `FiberFailure` by `sealedTablesAsync`) into `Done` with a log line, so jobs for a destroyed scope finish instead of retrying into the DLQ. Reads already drop rows of destroyed scopes.
- **Registry.** Every `sealedTable` declaration is listed once per package (`ChatSealedTables`, `MailSealedTables` with `MailSealedBlobs`, `DeliverabilitySealedTables`, `AiSealedTables`, `ContactsSealedTables` and `SchedulingSealedTables`, each in `src/repositories/sealed-registry.ts`; `CalendarHolds` is now exported) and composed in `packages/keys/src/repositories/sealed-registry.ts` with `sealedRegistry(tables, blobs)`, which refuses a table registered twice. Adding an area is one spread in that file. `SealedTable` gained `name`, and its `search.text`, `search.tags`, `lookups.value` and `matches` are method signatures, so a declaration is assignable to `AnySealedTable` without casts.
- **Generic re-seal** (`packages/crypto/src/table-reseal.ts`). A row is on key K when any sealed cell has K at envelope bytes 2 to 17, or any lookup starts with K. The scope column narrows the scan where the table has one (`mail_message_bodies` and `chat_drafts` rely on the key id alone, which is unique to its scope). Each batch is one transaction: `SELECT … FOR UPDATE SKIP LOCKED LIMIT n`, open with every live key, seal with the current key (search terms and lookups re-derived in the same row), and `UPDATE` by the old row id columns. When a lookup is part of the row id (failures, suppressions) the row id changes; if a row with the new id already exists, written under the new key during the rotation, the old row is deleted instead.
- **`KeyRotation`** (`packages/crypto/src/key-rotation.ts`, layer `KeyRotationLive(registry)`). `start(scope)` rotates and returns the ticket `{ scope, keyId }` of the old key. `step(ticket, limit)` re-seals up to `limit` rows, then asks `planRotation` (`rotation-plan.ts`, pure): keep going while rows were re-sealed, wait 30 s while only locked rows remain, finish without destroying when a sealed blob store holds the scope, wait until 2 x `KEY_TTL` after retirement, then `destroyKey`. A destroyed scope, a destroyed old key or a key that is still current finishes at once. `Keyring` gained `retiredBy(at)` (inclusive) for the retirement time and the sweep.
- **Jobs** (`packages/keys`). `KeyJob` = `RotateScopeKey { scope, keyId }` and `SweepKeys {}`, on the mail queue (`keys:<scope>` groups), handled by `KeyLifecycle` in the worker. A run does up to 50 batches of 200 rows and defers itself 1 s; `Waiting` becomes `Defer(after)`; a KMS outage defers 1 minute; a malformed payload finishes. `KeyLifecycle.rotate(scope)` starts a rotation and enqueues its job (`bun run --cwd apps/server keys:rotate <scope>`). `SweepKeys` (hourly in local schedules) enqueues a job for every key retired over an hour ago and not destroyed.
- **Restore drill.** `restoreDrill(registry)` in `packages/crypto/src/restore-drill.ts`, run by `apps/server/scripts/keys/restore-drill.ts` (`keys:restore-drill`). For each scope in `data_keys` it loads the scope (unwrapping every live key through the configured provider) and opens up to 20 rows per registered table cell by cell. Values of destroyed scopes count as destroyed, a value that fails to open or a scope KMS refuses counts as failed and fails the run.
- **Settings copy.** The mailboxes page description and the chat connect card now say "Your messages are encrypted with a key only Avazal's servers can use. Disconnecting deletes the key." On the connect card it replaces "Disconnect any time. We delete your Slack data within 14 days.", since disconnecting now deletes the data and the key at once. Both are static text, so nothing shifts.

Deviations and additions, with reasons:

- **The automatic rotation does not enqueue the job itself.** `Keyring` lives below the jobs queue. The hourly `SweepKeys` picks up any retired key instead, which also covers lost jobs. Production needs an hourly scheduler entry sending `SweepKeys` (not in `infra/server.sh` yet).
- **Organization keys are rotated but never destroyed by the job.** Attachment objects in S3 are sealed with the organization key and the job does not re-seal objects (`AttachmentObjects` is registered as a blob store that retains its scope). Until objects are re-sealed, the sweep re-runs a quick no-op job for each retired organization key every hour.
- **No 14-day job exists.** Chat rows are deleted when the workspace is; mail rows stay sealed under a destroyed key. A clean-up of destroyed mail scopes is not built.
- **Shredding happens after the delete commits.** A crash between the two leaves a live key whose chat rows are already gone; a backup taken before the destroy holds the key anyway (see the runbook).

Restore drill against `avazal_enc` with LocalStack KMS (2026-10-25), all 29 registered tables: 2 scopes (0 destroyed), 2 keys unwrapped, 357 values opened, 0 failures, 0.1 s. The dev database holds no organization keys and no rows yet in the phase 5 tables.

Tests: `packages/crypto/tests/rotation-plan.test.ts` (plan and registry). `packages/chat/tests/key-lifecycle.integration.test.ts`: 520 messages, one batch of 200 re-sealed with search unchanged on both keys, the rest re-sealed, the old key kept at 10 minutes and destroyed at 31 (TestClock), every row on the new key and search unchanged after the old key is gone; the last account leaving destroys the key while an earlier one does not, and a new connection gets a fresh key; deleting a workspace destroys its key; the drill counts a destroyed scope and fails on one tampered value. `packages/deliverability/tests/key-rotation.integration.test.ts`: suppression lookups (primary keys) re-hashed, and a duplicate written under the new key folded into one row. `apps/server/tests/key-lifecycle.integration.test.ts`: unlinking Gmail destroys the mailbox key, rows stay but no longer open, late seals finish as `Done` through the worker guard while other defects still fail, reconnecting gets a fresh key; deleting an organization through better-auth destroys its org, chat and mail keys. `apps/server/tests/key-rotation-job.integration.test.ts`: `keys.rotate` re-seals a synced mailbox through the worker, the job defers while the old key drains, and malformed or current-key jobs finish.

### Phase 7. Infrastructure

Written, not provisioned: no cloud resources were created or changed.

**Cost-minimal revision.** The user asked for a near-free setup, so the script now creates one single-region KMS key (`alias/avazal-data`, no replica), drops the separate storage key and sets the bucket to SSE-S3 (`AES256`). Objects are sealed by the server before upload, so SSE-KMS only added cost. KMS annual rotation is opt-in with `ROTATE_KMS=1`, because scope data keys already rotate at the application level. Expected cost is about $1 a month (see the runbook's Cost section). This narrows two checklist rows: S3 SSE-KMS becomes SSE-S3 and the multi-region key is gone, so a `us-east-2` KMS outage now stops new scope loads until it recovers. The bullets below describe the first version and are superseded where they mention the replica, the storage key or default rotation.

- `infra/server.sh` (the existing idempotent AWS CLI script) now ensures two multi-region KMS keys with annual rotation and a `us-west-2` replica: `alias/avazal-data` (wraps scope data keys) and `alias/avazal-storage` (S3 SSE-KMS with a bucket key). Key policies let the account administer both keys but reserve `DisableKey`, `ScheduleKeyDeletion` and `CancelKeyDeletion` for a break-glass role `avazal-key-admin`. That is the deletion protection, since KMS has no deletion-protection flag.
- The server task role may call `kms:GenerateDataKey` and `kms:Decrypt` on the data key only with exactly the `scope` encryption context key and a `chat:`, `mail:` or `org:` value. It may use the storage key only through S3. It is not granted `Encrypt`: the server never calls it.
- Every queue and DLQ gets SSE-SQS (`SqsManagedSseEnabled`), so EventBridge Scheduler needs no KMS grant.
- The attachments bucket CORS rule is removed: uploads now go through the server (phase 4), so the browser never writes to S3.
- `DATA_KMS_KEY_ID` is set in the ECS task definition. It must also be added to Infisical for each environment by hand (step 3 of the runbook).
- The KMS provider maps a stored multi-region key ARN to the server's region, so a region failover decrypts existing wrapped keys through the replica. Unit-tested.
- Runbook: `docs/runbooks/encryption-keys.md`. It covers provisioning, monitoring alarms, rotation, crypto-shredding limits (other processes' caches, pre-destroy backups), key-loss scenarios and a quarterly restore drill.
- The script can now be sourced (`main` runs only when executed) and takes `AWS_ACCOUNT_ID`, so its KMS, SQS and S3 functions were exercised against LocalStack. Key creation, alias, replica, rotation, policy, queue SSE, bucket SSE-KMS and CORS removal all held, and a second run made no changes. A full `DRY_RUN=1 SKIP_COMPUTE=1` run against LocalStack completes. It plans 31 changes, and IAM, Scheduler and Logs reads fail there because LocalStack does not run those services.

### Phase 8. Verification

#### Performance

Bench: `apps/server/scripts/perf/bench-chat-search.ts` (200k messages, 300 queries), old = the pre-encryption tree, run back to back on the same machine. Changes:

- **Prefix terms are word-starts of 3 and 5 characters only.** Deviation from "every word-start of 3 to 12". A query prefix uses the longest indexed start no longer than itself (`roadm*` uses `p:roadm`, `road*` and `roadmap*` use `p:roa` and `p:roadm`) and is verified on open, so results are unchanged; candidates are wider for prefixes of 4 or more than 5 characters, and their counts are verified when 200 or fewer, approximate above. Terms per bench message fell from 94.5 to 49.8. 200k writes without prefix terms took 47.2 s against 45.6 s old and 60.9 s with 3 to 12, so prefix terms were almost the whole write gap. The buckets live in `@avazal/schema/search-text` (`indexedPrefixes`, `indexedPrefix`), shared by the index, the count path and the parity oracle.
- **Queries no longer include the key marker** when they have any other term. Every row carries the marker, so each query intersected a posting tree of the whole table. A rare-term count at 200k went from 2.4 to 1.1 ms (median of 5); common terms unchanged. Rows of another live key that collide on every 32-bit term are dropped by verification as before; exact SQL counts can include such a collision, the same leakage class as same-key collisions. Blank queries still match on the marker, and the index still stores it for rotation.
- **One candidate scan for inexact queries.** Phrases, exclusions, tags and non-indexed prefixes fetch up to 1,000 candidates in one query and open them in rounds of 200 until enough verify. Word and indexed-prefix queries fetch `limit + 10`, then the rest of the 1,000 cap only if collisions leave them short. Each keyset round re-ran the whole bitmap heap scan (about 20 ms at 200k for a two-common-word phrase), and phrases took up to five rounds.
- Tried and rejected: `gin_pending_list_limit = 64MB` (writes 60.9 to 55.1 s, but every search scans the unmerged pending list: rare-word p50 6 to 20 ms at 50k), `fastupdate = off` (writes 105.9 s), prefixes 3 to 5 (53.7 s), a per-key word-hash cache (about 1 s of CPU at 200k, needs a memory bound across thousands of scopes).

The machine carried a constant background load (other sessions, load average 7 to 16) during the final runs, so pairs vary by up to 20% between runs. Two final pairs, in both orders:

| 200k | writes msg/s | p50 | p95 | p99 |
|---|---|---|---|---|
| old, run first | 3372 | 11.31 | 60.71 | 86.33 |
| new, run second | 2631 | 12.07 | 64.68 | 89.90 |
| new, run first | 2976 | 14.11 | 73.84 | 95.87 |
| old, run second | 3338 | 10.53 | 52.74 | 62.99 |

Per class, p50 / p95 ms (pair 1 old vs new; pair 2 old vs new):

| class | pair 1 old | pair 1 new | pair 2 old | pair 2 new |
|---|---|---|---|---|
| common word | 51.2 / 86.3 | 60.1 / 84.3 | 49.6 / 63.0 | 63.9 / 88.0 |
| rare word | 10.0 / 25.4 | 8.4 / 18.1 | 9.3 / 21.0 | 11.5 / 20.4 |
| two words | 10.3 / 53.9 | 9.1 / 60.7 | 9.9 / 46.8 | 11.8 / 75.2 |
| phrase | 10.1 / 46.0 | 14.1 / 62.8 | 9.1 / 43.4 | 17.5 / 76.6 |
| in channel | 10.8 / 27.7 | 11.9 / 21.3 | 10.2 / 22.1 | 12.1 / 23.7 |
| from + relevant | 7.9 / 17.9 | 7.1 / 15.6 | 7.0 / 14.6 | 7.6 / 17.8 |

Write ratios new/old over every 200k pair with the final write path: 0.99, 1.12, 0.81, 1.28, 1.12, 0.83 (median 1.06). The common-word SQL is at parity when run alone on kept databases (rows 31.6 vs 29.1 ms, count 28.9 vs 34.0 ms); its wall time is the count scan, which old pays too. Phrases remain the slowest class: up to 1,000 candidates are transferred and opened where old rechecked positions in Postgres. The budget lines (p95 within 5 ms, writes within 10%) need a quiet-machine rerun to call.

Verification status on the desktop merge (`9759c15`) and after it:

- **Gates.** Every commit passed the pre-commit hook: `ultracite fix` and `check`, typecheck (27 packages), knip and unit tests. The import-boundary test and the readable-columns schema guard are part of the unit run.
- **Canary scan** (`apps/server/tests/canary-scan.integration.test.ts`). 0 hits across a `pg_dump --data-only` of 60 tables, the test bucket, 8 queues and the captured logs. The allow-list holds only better-auth tables. Two planted leaks were caught.
- **Search parity** (`packages/chat/tests/search-parity.integration.test.ts`). 5,200 messages and 252 queries, with 0 mismatches over 34,764 compared hits. 59 common-word queries were compared on their newest 50.
- **Key lifecycle.** Covered by the chat, mail and org key-lifecycle and rotation integration tests (phase 6). The restore drill opened 357 values with 0 failures.
- **Load** (`packages/chat-sync/tests/chat-load.integration.test.ts`, `bun run test:load`).
  - At 50/1000: 0 drops, 0 duplicates and 0 plaintext.
  - The 500-message paced burst took 138.8 s on a machine at load 27 to 62. Slack's thread-replies budget sets that time.
  - The 10k backfill did not finish in 900 s. Postgres WAL fsync stalls from the concurrent integration suite caused it, not the sealed path: CPU was 13.3 s of 203 s wall time, and sealing about 1.5 s of that.
- **Web e2e.** On the pre-merge tree: 233 passed, 60 failed, 13 skipped. 58 of the failures are on the f9816cc baseline list. The other two, `10-send-undo` and `15-settings-auth` "Draft instructions save from the keyboard", fail the same way on the pre-encryption tree (`38f786c`), so they are not caused by encryption. Chat web e2e passed (15 passed, 13 skipped by design). The full rerun on the merge was cut short by a shared LocalStack restart and then by wrap-up.
- **Still open.**
  - The quiet 200k perf A/B.
  - Two full `test:load` runs on a quiet machine.
  - A clean full web e2e rerun and the full integration suite on the merge.
  - Desktop e2e, now safe with `AVAZAL_HIDDEN=1`.
  - The live sandbox Slack check, including disconnect and key destroy.
