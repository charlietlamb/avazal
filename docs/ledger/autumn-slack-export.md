# Autumn Slack export

How to turn Autumn's Slack history, which Avazal already stores, into a private linking-benchmark corpus. Charlie runs the export on his own machine with his own credentials. Production credentials never enter an agent sandbox, and no real message text, names or secrets are committed.

## What Avazal holds

The desktop app imports Slack history into Postgres, so the export reads the database (option a) and never calls Slack.

| Data | Where | Protection |
| --- | --- | --- |
| Messages: text, thread root, author, time | `chat_messages` (`packages/db/src/schema/chat/messages.ts`), written by the desktop import (`apps/desktop/src/main/slack/import`) | `content` is sealed with the Slack workspace's data key (`ChatMessages` in `packages/chat/src/repositories/sealing/sealed-tables.ts`, scope `chat:<workspaceId>`) |
| Channel names | `chat_conversations` | sealed, same scope |
| People and Slack Connect orgs (used only to redact names) | `chat_members`, `chat_orgs`, `chat_workspaces` | sealed, same scope |
| Data keys | `data_keys` | wrapped by the AWS KMS master key; `KmsKeyProviderLive` unwraps them with `kms:Decrypt` and encryption context `{ scope }` (`packages/crypto/src/keys/kms-key-provider.ts`) |

Two things the export does not use:

- **Autumn's Slack tokens** (option b). They sit in the auth `account` table, encrypted by better-auth with the server's auth secret, not KMS. Using them would need that secret plus live Slack API calls, which is far more access than reading what is already imported.
- **Slack to-do lists** (`todo_field.slack_column_id`). These hold list fields and values, not conversation.

Retention: if Autumn's workspace has `retention_days` set, older messages have been pruned (`packages/chat-sync/src/services/backfill/retention-prune.ts`), so choose a window inside it.

## What it needs (least privilege)

**Database.** Point `DATABASE_URL` at a read replica, or use a role that can only `SELECT` the six tables it reads. The export checks before reading anything and refuses to run if the role is a superuser or can insert, update, delete or truncate any table, unless the server is a replica in recovery. To create the role once:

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

Find the workspace id with `select id from chat_workspaces where organization_id = '<Autumn org id>';`. The export reads nothing else from AWS and makes no other network calls. `DATA_KMS_KEY_ID` must be set because the shared KMS layer reads it, but the export only decrypts.

## Run it

From a checkout of this branch:

```sh
bun install
DATABASE_URL='postgres://autumn_export:<password>@<replica host>:5432/<db>' \
AWS_PROFILE=<profile with the policy above> \
AWS_REGION=<key region> \
DATA_KMS_KEY_ID='<data KMS key ARN>' \
bun packages/ledger/bench/linking/corpora/autumn/export.ts \
  --org '<Autumn org id>' \
  --channels 'eng,product' \
  --since 2026-09-01 \
  --until 2026-12-01
```

`--channels` takes channel names or Slack channel ids (public or private channels; DMs are never read). `--since` is inclusive and `--until` exclusive. A channel that isn't found stops the run before anything is written.

It writes three files to `packages/ledger/bench/linking/corpora/autumn/.private/` (git-ignored, owner-only permissions) and prints the summary:

| File | Contents | Leaves your machine? |
| --- | --- | --- |
| `messages.jsonl` | one line per message: `ts`, `thread_ts`, `channel`, `author`, `text` | yes |
| `summary.json` | SHA-256 of `messages.jsonl`, window, redaction count, messages per channel, thread-depth histogram, share of messages with a PR/issue URL or key, message-length percentiles | yes |
| `pseudonym-salt` | random key behind the pseudonyms | **no, never share it** |

## What is removed

- **People.** Authors and @mentions become `person-xxxxxxxx`, an HMAC of the Slack user id under the local salt, so the same person keeps the same pseudonym across runs. Known names and display names (full and each word of three letters or more) are replaced with that person's pseudonym wherever they appear in text, case-insensitively.
- **Companies.** Names and domains of Slack workspaces and Slack Connect orgs are replaced with `[company]`, except Autumn and Avazal. A company only ever named in free text cannot be detected, so skim for those.
- **Contact details and secrets.** Emails, phone numbers, and Slack, GitHub, OpenAI and AWS tokens, private keys, bearer headers and long key-like strings are replaced (`packages/ledger/bench/linking/corpora/redact.ts`, shared with the Avazal corpus).
- **Permalinks.** Any `slack.com` URL becomes `[slack-link]`. GitHub and Linear URLs are kept because the benchmark needs them.

## Attach it to the swarm

1. Skim `messages.jsonl` (for example `grep -i '<a customer name>' messages.jsonl`) and delete any line you don't want to share.
2. Attach `messages.jsonl` and `summary.json` to a message in the swarm coordinator's thread. Do not attach `pseudonym-salt`.
3. The coordinator saves the file outside git and runs benchmarks with `AUTUMN_CORPUS_PATH=<path to messages.jsonl>` and corpus name `autumn` (`packages/ledger/bench/linking/corpora/autumn/corpus.ts`). The corpus is named `autumn-<first 12 hex of the SHA-256>`, so results and commits carry only the content hash and derived statistics, never the text.

The corpus has one work item per thread (root and replies) split into dev and test at the median thread start. It has no cross-thread link labels.
