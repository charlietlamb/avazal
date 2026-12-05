# Autumn Slack export

How to turn Autumn's Slack history, which Avazal already stores, into a private linking-benchmark corpus. Charlie runs the export on his own machine with his own credentials. Production credentials never enter an agent sandbox, and no real message text, names or secrets are committed.

## What Avazal holds

The desktop app imports Slack history into Postgres, so the export reads the database (option a) and never calls Slack.

| Data | Where | Protection |
| --- | --- | --- |
| Messages: text, thread root, author, time | `chat_messages` (`packages/db/src/schema/chat/messages.ts`), written by the desktop import (`apps/desktop/src/main/slack/import`) | `content` is sealed with the Slack workspace's data key (`ChatMessages` in `packages/chat/src/repositories/sealing/sealed-tables.ts`, scope `chat:<workspaceId>`) |
| Channel names | `chat_conversations` | sealed, same scope |
| People and Slack Connect orgs (used only to redact names) | `chat_members`, `chat_orgs`, `chat_workspaces` | sealed, same scope |
| Data keys | `data_keys` | wrapped by the AWS KMS master key and unwrapped with `kms:Decrypt` and encryption context `{ scope }` (`packages/crypto/src/keys/kms-key-provider.ts`) |

Two things the export does not use:

- **Autumn's Slack tokens** (option b). They sit in the auth `account` table, encrypted by better-auth with the server's auth secret, not KMS. Using them would need that secret plus live Slack API calls.
- **Slack to-do lists** (`todo_field.slack_column_id`). These hold list fields and values, not conversation.

Retention: if Autumn's workspace has `retention_days` set, older messages have been pruned (`packages/chat-sync/src/services/backfill/retention-prune.ts`), so choose a window inside it.

## Read-only by construction

- **Keys.** The export uses `CryptoDecryptOnlyLive` (`packages/crypto/src/keys/decrypt-only.ts`). Its key provider can only unwrap, and its key store can only read. Generating, inserting, rotating, reserving seals and destroying keys all stop with a `DecryptOnly` error before any call is made. A workspace with no data key therefore stops the run before any KMS call. The only KMS call the export can make is `Decrypt`.
- **Database.** The connection sets `default_transaction_read_only=on`. Before reading, the export checks that the session is read-only, and that the role is not a superuser and cannot insert, update, delete or truncate any table (a replica in recovery is accepted). If either check fails, it refuses to run. Connect directly, not through a pooler, because poolers drop the read-only startup option.
- **Selection before decryption.** Channels are chosen by Slack channel id, which is stored unencrypted, so only the chosen channels' rows are opened. Only these encrypted values are decrypted:
  - The chosen channels' names.
  - Their messages' `content`, never attachments or app profiles.
  - The names of the people who wrote or are @mentioned in those messages.
  - The names and domains of Autumn's workspace and its Slack Connect orgs, which serve as the company redaction list.

## What it needs (least privilege)

**Database.** A read replica, or a role that can only `SELECT` the six tables it reads:

```sql
create role autumn_export login password '<generate one>';
grant usage on schema public to autumn_export;
grant select on chat_workspaces, chat_conversations, chat_messages,
  chat_members, chat_orgs, data_keys to autumn_export;
```

**AWS.** One IAM policy allowing only `kms:Decrypt` on the data master key, limited to Autumn's Slack workspace scope:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "kms:Decrypt",
    "Resource": "<data KMS key ARN>",
    "Condition": {
      "StringEquals": { "kms:EncryptionContext:scope": "chat:<Autumn chat workspace id>" }
    }
  }]
}
```

Find the ids with `select id, name from organization where name ilike '%autumn%';`, then `select id from chat_workspaces where organization_id = '<Autumn org id>';`. `DATA_KMS_KEY_ID` must be set because the shared KMS layer reads it. The export makes no network calls other than Postgres and KMS `Decrypt`.

## Run it

From a checkout of this branch, first list the channels. This mode prints Slack channel id, kind and name to your terminal and writes nothing:

```sh
bun install
export DATABASE_URL='postgres://autumn_export:<password>@<direct replica host>:5432/<db>?sslmode=require'
export AWS_PROFILE=<profile with the policy above> AWS_REGION=<key region> DATA_KMS_KEY_ID='<data KMS key ARN>'
bun packages/ledger/bench/linking/corpora/autumn/export.ts --org '<Autumn org id>' --list-channels
```

Then export the chosen channels by id (public or private channels only; DMs and group DMs are never read):

```sh
bun packages/ledger/bench/linking/corpora/autumn/export.ts \
  --org '<Autumn org id>' \
  --channels 'C0123ABCD,C0456EFGH' \
  --since 2026-09-01 \
  --until 2026-12-01
```

`--since` is inclusive and `--until` exclusive. A channel id that isn't found, or isn't a channel, stops the run before anything is written.

It writes to `packages/ledger/bench/linking/corpora/autumn/.private/`. The directory is git-ignored and docker-ignored, and is forced to `0700`, with files at `0600`, on every run:

| File | Contents | Leaves your machine? |
| --- | --- | --- |
| `messages.jsonl` | one line per message: `ts`, `thread_ts`, `channel` (`channel-xxxxxxxx`), `author` (`person-xxxxxxxx`), `text` | yes |
| `summary.json` | SHA-256 of `messages.jsonl`, window, counts, redactions per category, messages per pseudonymous channel, thread-depth histogram, share of messages with a PR/issue URL or key, message-length percentiles | yes |
| `pseudonym-salt` | 32 random bytes behind the pseudonyms; an empty or malformed salt stops the run | **no, never share it** |

The printed summary is the same as `summary.json`. Errors print only ids, counts and an error kind, never decrypted content or names. **Never paste raw crash output anywhere.** Any output beyond those one-line messages comes from outside the export and may contain decrypted text.

## What is removed

- **People.** Authors and @mentions become `person-xxxxxxxx`, an HMAC of the Slack user id under the local salt. Names come only from members of kind `person`; bot and app names such as "GitHub" or "Linear" are never used.
  - Display names are split on separators like `|`, so "Tom | Autumn" redacts "Tom" but not "Autumn".
  - Full names and distinctive words are replaced in any case.
  - Words that are also ordinary English, such as "Will" or "Grace", and names under three letters are replaced only when capitalised mid-sentence or after `@`.
  - Raw `<@U…>` markup and bare Slack user ids are pseudonymised. Other channel, team and group ids become `[slack-id]`, `#[channel]` or `@[group]`.
  - People who aren't in Slack are redacted when they appear as an `@handle` or after a greeting ("Hi Priya", "thanks Sam").
- **Companies.** Workspace and Slack Connect org names, their core words ("Acme" from "Acme Inc") and domains become `[company]`, except Autumn and Avazal. For customer channels (Slack Connect, or names starting `cust-`, `ext-`, `shared-` and similar), the channel name and its customer part are redacted too. The chosen channels appear only as `channel-xxxxxxxx`.
- **Contact details and secrets.** These are all replaced:
  - Emails and phone numbers.
  - Slack, GitHub, OpenAI, AWS and Stripe keys (`sk_live_…`), JWTs, private keys and bearer headers.
  - Values after `password:`, `token=`, `api_key=` and similar.
  - Key-like strings of 20 or more mixed characters, and Stripe object ids (`cus_…`).
- **URLs.** Only GitHub pull, issue and commit URLs and Linear issue URLs are kept; Linear title slugs are dropped. Slack and `slack-files.com` links become `[slack-link]`. Every other URL, Stripe dashboards included, becomes `[url]`. Name rules never touch kept URLs, `ABC-123` keys or `#123` references.
- **Verify pass.** After writing, the export re-scans `messages.jsonl` with every rule. If any rule would still change a line, or any author, channel or timestamp is not in pseudonymous form, it deletes the file and stops, printing only line counts per category.

What can still be in the output: text that no rule recognises. That includes customer or people names only ever written in free text (not as a Slack member, org or customer channel), nicknames, names written in lowercase that are also common words, and owner or repo names inside kept GitHub URLs. Skim before sharing.

## Attach it to the swarm

1. Skim `messages.jsonl` (for example `grep -i '<a customer name>' messages.jsonl`) and delete any line you don't want to share.
2. Attach `messages.jsonl` and `summary.json` to a message in the swarm coordinator's thread. Do not attach `pseudonym-salt`.
3. Run benchmarks with `AUTUMN_CORPUS_PATH=<path to messages.jsonl>` and `--corpus autumn`. Results record the corpus as `autumn-<first 12 hex of the SHA-256>` and are written to the `.private` directory, not `bench/linking/results`.

The accuracy CLI runs the autumn corpus with `--judge fake` only. A live judge sends message text to an external model, so it needs `AUTUMN_LIVE_JUDGE=<that exact autumn-… corpus name>`, which only Charlie sets, for one specific export.

The corpus has one work item per thread (root and replies), keyed by pseudonymous channel and thread. Threads starting at or after the median thread start are test. Threads that end at least seven days before that cut are dev. Threads in between are dropped so no dev thread runs into the test period. Lines with malformed or non-timestamp ids are skipped. It has no cross-thread link labels.
