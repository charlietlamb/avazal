# Autumn Slack export

How to turn Autumn's Slack history, which Avazal already stores, into a private linking-benchmark corpus. Charlie runs the export on his own machine with his own credentials. Production credentials never enter an agent sandbox, and no real message text, names or secrets are committed.

**The output is private, not shareable.** The scrubber and the release check catch the patterns they know. They cannot catch everything, and free-text names of people who are not Slack members can remain. Nothing the export writes or prints leaves Charlie's machine until it has had an independent review and Charlie explicitly approves.

## Before any real collection

Run the export only when all of these hold:

- **A trusted machine with no sync.** The checkout, including `.private/`, must not be in a cloud-synced or backed-up folder (iCloud Drive, Dropbox, Google Drive, Time Machine or other backup targets).
- **Fresh, owner-only output.** `.private/` is created `0700` with files at `0600`. The export refuses to run if `messages.jsonl` or `summary.json` already exist, and refuses a `.private/` directory or file that is a symlink or that you don't own.
- **A direct TLS connection to a read replica, as a SELECT-only role.** See [What it needs](#what-it-needs-least-privilege).
- **`kms:Decrypt` scoped to the one Autumn workspace.** See the same section.
- **Terminal output and files stay local.** Do not paste them anywhere, including this swarm, until review and approval are done.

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

**AWS.** One IAM policy allowing only `kms:Decrypt` on the data master key, limited to the encryption-context scope of each of Autumn's Slack workspaces. The export opens every chat workspace of the org (channel names, members and org names are sealed per workspace), so list every workspace id from the query below. A list under `StringEquals` matches any one of its values; it is still Decrypt-only:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "kms:Decrypt",
    "Resource": "<data KMS key ARN>",
    "Condition": {
      "StringEquals": {
        "kms:EncryptionContext:scope": [
          "chat:<first Autumn chat workspace id>",
          "chat:<second Autumn chat workspace id, if any>"
        ]
      }
    }
  }]
}
```

Find the ids with `select id, name from organization where name ilike '%autumn%';`, then `select id from chat_workspaces where organization_id = '<Autumn org id>';`. A workspace missing from the policy makes KMS refuse with AccessDenied, and the export stops. `DATA_KMS_KEY_ID` must be set because the shared KMS layer reads it. The export makes no network calls other than Postgres and KMS `Decrypt`.

## Checks only the first real run can make

These can't be proven without the real database and KMS, so the first run checks each one and fails closed:

- **The server honours the read-only option.** Before any other query, the export reads `transaction_read_only` and stops unless it is `on`.
- **No pooler drops the option.** Connect directly to the replica host. A pooler that strips startup options also fails the check above.
- **The role cannot write.** The same first query stops the run if the role is a superuser or can insert, update, delete or truncate any table, unless the server is a replica in recovery.
- **Sealed rows open from the partial column selects.** A failure stops the run with an error kind and code only.
- **Decrypt works under the scoped policy.** AccessDenied, or a workspace with no data key, stops the run before anything is written. The export never creates keys.

## Run it

From a checkout of this branch, first list the channels. This mode prints every channel's real Slack id, kind and name to your terminal by design, and writes nothing. **Do not paste this output anywhere**; use it only to choose the channel ids.

```sh
bun install
export DATABASE_URL='postgres://autumn_export:<password>@<direct replica host>:5432/<db>?sslmode=verify-full'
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

It writes to `packages/ledger/bench/linking/corpora/autumn/.private/`, which is git-ignored and docker-ignored. Each file is written to a new temp file in that directory (exclusive create, no symlinks followed), checked, and only then renamed into place. If the check fails, the run errors, or it is interrupted with Ctrl-C or SIGTERM, the temp file is removed. Leftover temp files from a hard kill are removed on the next run.

| File | Contents | Leaves your machine? |
| --- | --- | --- |
| `messages.jsonl` | one line per message: `ts`, `thread_ts` (both shifted, see below), `channel` (`channel-xxxxxxxx`), `author` (`person-xxxxxxxx`), `text` | only after independent review and Charlie's explicit approval, by Charlie attaching it to this private swarm |
| `summary.json` | SHA-256 of `messages.jsonl`, window length in days, counts, redactions per category, messages per pseudonymous channel, thread-depth histogram, share of messages with a PR/issue URL or key, message-length percentiles | same as `messages.jsonl` |
| `pseudonym-salt` | 32 random bytes behind the pseudonyms and the time shift; an empty or malformed salt stops the run | **never; do not print, attach or commit it** |

The printed summary is the same as `summary.json`. Errors print only ids, counts and an error kind, never decrypted content or names. **Never paste raw crash output anywhere.** Any output beyond those one-line messages comes from outside the export and may contain decrypted text.

## What is removed

- **People.** Authors and @mentions become `person-xxxxxxxx`, an HMAC of the Slack user id under the local salt. Names come only from members of kind `person`; bot and app names such as "GitHub" or "Linear" are never used.
  - Display names are split on separators like `|`, so "Tom | Autumn" redacts "Tom" but not "Autumn".
  - Full names and distinctive words are replaced in any case.
  - Every name word is replaced wherever it is capitalised or in capitals, sentence starts included ("Will you check?"). In lower case, a name word is replaced if it has five or more letters, or three or more and is not also ordinary English ("will", "mark" stay).
  - Raw `<@U…>` markup and bare Slack user ids are pseudonymised. Other channel, team and group ids become `[slack-id]`, `#[channel]` or `@[group]`.
  - People who aren't in Slack are redacted when they appear as an `@handle` or after a greeting ("Hi Priya", "thanks Sam").
- **Companies.** Workspace and Slack Connect org names, their core words ("Acme" from "Acme Inc") and domains become `[company]`, except Autumn and Avazal. For customer channels (Slack Connect, or names starting `cust-`, `ext-`, `shared-` and similar), the channel name and its customer part are redacted too. The chosen channels appear only as `channel-xxxxxxxx`.
- **Normalisation first.** Before anything else, text is Unicode-normalised (NFKC, so full-width letters and digits become plain ones) and backslash escapes are decoded (`\"`, `\n`, `\u0077`), so escaped JSON and pasted config are scrubbed like plain text. A quoted value after a secret name or word is removed whole even when it spans lines.
- **Channels.** Every chosen channel's name is replaced in any casing, with any run of separators between its parts or none (`billing-alerts`, `Billing Alerts`, `BILLING__ALERTS`, `billing / alerts`, `billingalerts`). Raw Slack ids are replaced wherever they appear, including after `/` or `_`.
- **Contact details and secrets.** These are all replaced:
  - Emails, IPv4 and IPv6 addresses, and any run of 7 or more digits in any script, with or without spaces, dots, dashes, slashes or brackets (phone, account and card numbers, and raw Slack timestamps in text).
  - Slack, GitHub, OpenAI, AWS and Stripe keys (`sk_live_…`), JWTs, UUIDs, private keys, and `Basic` or `Bearer` credentials.
  - The value of any assignment whose name contains `password`, `passwd`, `pwd`, `passphrase`, `secret`, `token`, `key`, `credential`, `creds`, `auth`, `otp`, `session`, `cookie` or `signature`, in any casing and with any prefix: `DB_PASSWORD=…`, `AWS_SECRET_ACCESS_KEY=…`, `"apiToken": "…"`, `secret_key: …`, `Authorization: …`. The value is removed through the end of the clause, or the whole quoted string.
  - After a secret word in prose ("the passphrase is …"): the value through the end of the clause, and every quoted or code-formatted string within 40 characters of the word, including apostrophes inside the quote.
  - Any token of 16 or more characters that mixes letters and digits (lower-case and hex API keys included), hex strings of 32 or more, and Stripe object ids (`cus_…`). Shorter hex strings become keyed hashes.
- **URLs.** Only GitHub pull, issue and commit URLs and Linear issue URLs are kept, with their shape and number. Their owner, repo and Linear workspace are replaced by consistent pseudonyms (`github.com/org-xxxxxxxx/repo-xxxxxxxx/pull/123`, `linear.app/ws-xxxxxxxx/issue/ENG-12`), commit hashes are replaced by a keyed hash, and Linear title slugs are dropped. The Autumn corpus has no link gold, so no real repo needs to stay readable. Slack and `slack-files.com` links become `[slack-link]`. Every other URL becomes `[url]`, including connection strings with passwords (`postgresql://…`) and scheme-less paths on bare domains.
- **Timestamps.** Every `ts` and `thread_ts` is moved back by one secret offset of one to five years, derived from `pseudonym-salt`. Order, thread structure and the gaps between messages are kept to the second, which is all the benchmark uses. The sub-second part is renumbered.

## Release check

An independent release check (`verify.ts`) runs on every message. It shares no code or word lists with the scrubber, and it is deliberately blunter, so false positives are expected. It takes the decrypted channel, workspace, org and member names directly, not the scrubber's rules. Each message is checked as written and again after the check's own separate NFKC and backslash-escape decoding. It flags any of these:

- A run of 7 or more digits, any digit outside 0–9, or an IPv4 or IPv6 address.
- **Fail-closed credential context:** a secret word (`password`, `secret`, `token`, `credential`, `api key`, `auth`, `private key` and similar) followed within 80 characters by a quote, `=`, `:` directly before a value, or a letter-and-digit token of 6 or more characters, after removing `[redacted]` placeholders. This doesn't try to recognise the format, so it drops some harmless messages (`the "token" tab is gone`) on purpose, and counts them.
- **Fail-closed handles:** any `@` other than a pseudonym, `@[group]`, `@here`, `@channel` or `@everyone`.
- Any chosen channel's name, with any separators or none between its parts, or the workspace or Slack Connect org's name or domain, in any casing.
- A member's full name in any casing, a name word capitalised or in capitals, or a name word of 5 or more letters in any casing.
- An email, any `scheme://` URL other than a pseudonymous GitHub or Linear link, URL userinfo (`user:pass@host`), or a bare domain.
- A Slack id or `<@…>` markup, a hex string, a secret-shaped prefix, or any 16-plus-character token mixing letters and digits.
- A `name=value` or `name: value` pair whose name looks sensitive, a `Basic` or `Bearer` credential, an unredacted value after a secret word, or a quoted string within 40 characters of one.
- An author or channel not in pseudonymous form, or a `ts` or `thread_ts` that is one of the real Slack timestamps.

It runs twice:

1. **Per message, before writing.** A flagged message is dropped whole. `summary.json` counts drops per category in `droppedByReleaseCheck`.
2. **On the written temp file, before it is renamed into place.** Any hit here fails the run. The temp file is deleted, nothing is left at the final path, and only line counts per category are printed, never text.

## What can still be in the output

- Names of people who are not Slack members, written in free text (other than after a greeting or `@`).
- Nicknames, and names of three or four letters that are also common words when written in lower case ("will", "mark").
- Customer or product names that never appear as a Slack Connect org or a customer channel, and names of channels that were not chosen.
- Dates written in message text. These are not shifted, so they reveal roughly how far timestamps were moved.

**What someone with access to Autumn's Slack could still re-link.** The text of most messages survives, so anyone who can search Autumn's Slack can find a message by its words. That gives them its real timestamp, so they can recover the time offset for the whole file, and can tell who wrote it, which reveals that author's pseudonym everywhere. GitHub and Linear numbers are kept, so anyone with access to those repos can match `pull/123` to the real pull request, and from that the real owner and repo. Treat the file as re-identifiable by any Autumn insider.

## Review locally before anything leaves the machine

1. Print the residual-risk candidates. This prints only capitalised words not in the system dictionary, runs of four or more digits, and quoted strings, each with a count, never whole messages:

   ```sh
   bun packages/ledger/bench/linking/corpora/autumn/review.ts
   ```

   It reads `.private/messages.jsonl` and `/usr/share/dict/words` by default; pass other paths as the first and second arguments. If no dictionary is found, it lists every capitalised word. **This output contains real fragments; do not paste it anywhere.**
2. For anything sensitive, remove or edit the matching lines in `messages.jsonl`, then recompute `summary.json`'s `sha256` with `shasum -a 256 messages.jsonl`.
3. An independent reviewer checks content and metadata, and Charlie explicitly approves, before the file goes anywhere. Until then the output stays on Charlie's machine. Attaching it to a thread and setting `AUTUMN_LIVE_JUDGE` are separate, later steps, each needing that approval.

## Using it

- The file leaves Charlie's machine only by Charlie attaching `messages.jsonl` and `summary.json` to a message in this private swarm's coordinator thread, after the review above. Never attach `pseudonym-salt`. Never commit any of these files, and never send them to a live judge.
- Benchmarks read it with `AUTUMN_CORPUS_PATH=<path to messages.jsonl>` and `--corpus autumn`. Results record the corpus as `autumn-<first 12 hex of the SHA-256>`.
- Every file an autumn accuracy run writes goes into `.private/` with the same modes: results, the judge cache and the gated-run log. `--freeze` must point inside `.private/`, and the shared `jev-spend.json` is not written.
- The accuracy CLI runs the autumn corpus with `--judge fake` only. A live judge would send message text to an external model, so it needs `AUTUMN_LIVE_JUDGE=<that exact autumn-… corpus name>`. That stays unset until the content has passed independent review and Charlie has approved a live run for that one export.

The corpus has one work item per thread (root and replies), keyed by pseudonymous channel and thread. Threads starting at or after the median thread start are test. Threads that end at least seven days before that cut are dev. Threads in between are dropped so no dev thread runs into the test period. Lines with malformed or non-timestamp ids are skipped. It has no cross-thread link labels.
