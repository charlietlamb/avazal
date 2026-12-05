# Autumn Slack export

How to turn Autumn's Slack history, which Avazal already stores, into a private linking-benchmark corpus. Charlie runs the export on his own machine with his own credentials. Production credentials never enter an agent sandbox, and no real message text, names or secrets are committed.

**The output is private, not shareable.** The scrubber and the release check catch the patterns they know. They cannot catch everything, and free-text names of people who are not Slack members can remain. Nothing the export writes or prints leaves Charlie's machine until it has had an independent review and Charlie explicitly approves.

## Before any real collection

A real collection is a local run by Charlie only. Run the export only when every one of these holds:

- **Trusted, unsynced, unbacked-up storage.** The checkout, including `.private/`, is on a trusted machine and not in a cloud-synced or backed-up folder (iCloud Drive, Dropbox, Google Drive, Time Machine or other backup targets).
- **A fresh owner-only directory with no symlinked parents.** The export walks every directory in the output path and refuses if any of them is a symlink, if the path is not inside a `.private` directory, or if its real path differs from the path given. Every directory from `.private` down must be owned by you and is set to `0700`; files are `0600`. It refuses to run if `messages.jsonl` or `summary.json` already exist, and refuses any existing file that is a symlink, hard-linked, or not owned by you. Each file is written to a temp file, checked, then renamed into place. The two files are each atomic, but not as a pair.
- **A direct, TLS-verified connection to a read replica** (`sslmode=verify-full`, no pooler), **as a role that can only `SELECT`.** Both are required, not either one. See [What it needs](#what-it-needs-least-privilege).
- **`kms:Decrypt` only, scoped to every Autumn workspace the export opens.** See the same section.
- **Both files and the terminal output stay local.** `messages.jsonl` and `summary.json` are not attached, copied or pasted anywhere, including this swarm, and `AUTUMN_LIVE_JUDGE` stays unset, until an independent review of the exact content and metadata and Charlie's explicit approval. The hash opt-in for a live judge is not a release check.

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

**Database.** A direct connection to a read replica, as a role that can only `SELECT` the six tables it reads:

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
  - A multi-word display name is replaced whole with any separators ("Tom | Autumn", "tom / autumn"), and in reverse order ("park will"). Its words are also replaced one by one, except "Autumn" and "Avazal" on their own.
  - Every name is also matched with accents removed ("Nunez" for "Núñez"), with a plural or possessive ending ("Danas", "Dana's"), and as first name plus last initial or initial plus last name ("danaw", "dwhitfield").
  - Full names and distinctive words are replaced in any case.
  - Every name word is replaced wherever it is capitalised or in capitals, sentence starts included ("Will you check?"). In lower case, a name word is replaced if it has five or more letters, or three or more and is not also ordinary English ("will", "mark" stay).
  - Raw `<@U…>` markup and bare Slack user ids are pseudonymised. Other channel, team and group ids become `[slack-id]`, `#[channel]` or `@[group]`.
  - People who aren't in Slack are redacted when they appear as an `@handle` or after a greeting ("Hi Priya", "thanks Sam").
- **Companies.** Every decrypted workspace and Slack Connect org name and domain becomes `[company]` in any casing and with any separators, before any exempt word is considered: "Autumn Labs Ltd", "autumn-labs" and `useautumn.com` are all replaced. The same goes for forms with legal suffixes removed ("Autumn Labs"), for single core words ("Acme" from "Acme Inc"), and for accent-free spellings. A name or core word of four or more letters is also replaced where it starts a longer word ("GlobexInc"). Only derived single words or forms that are exactly "Autumn" or "Avazal" are spared. A workspace whose whole name is "Autumn" is still a decrypted name, so in that case every "Autumn" becomes `[company]`. For customer channels (Slack Connect, or names starting `cust-`, `ext-`, `shared-` and similar), the channel name and its customer part are redacted too. The chosen channels appear only as `channel-xxxxxxxx`.
- **Normalisation first.** Before anything else, text is Unicode-normalised (NFKC, so full-width letters and digits become plain ones) and backslash escapes are decoded (`\"`, `\n`, `\u0077`), so escaped JSON and pasted config are scrubbed like plain text. A quoted value after a secret name or word is removed whole even when it spans lines.
- **Channels.** Every chosen channel's name is replaced in any casing and with accents removed, with up to three separator characters between its parts or none (`billing-alerts`, `Billing Alerts`, `BILLING__ALERTS`, `billing / alerts`, `billing—alerts`, `billingalerts`). Raw Slack ids are replaced wherever they appear, in either case, including after `/` or `_`.
- **Contact details.** These are replaced:
  - Emails, and spelled-out addresses: `(at)`, `[at]`, `(dot)`, `[dot]` and "x dot com".
  - Any dotted host whose last label is 2 to 24 letters (`db.internal`, `shop.in`, `get.sh`, `//x.eu/path`), with or without a path. Only `github.com`, `linear.app`, and names ending in a common file extension that is not an internet domain ending (`.ts`, `.json`, `.yml` and similar) are left alone. Endings that are both, such as `.md`, `.py` and `.sh`, are replaced.
  - IPv4 and IPv6 addresses, MAC addresses with `:` or `-`, and any run of 7 or more digits in any script, with or without spaces, dots, dashes, slashes or brackets (phone, account and card numbers, and raw Slack timestamps in text).
- **Secrets.** These are replaced:
  - Keys with a known prefix, with or without digits (`sk_…`, `sk-…`, `AKIA…`, `AIza…`, `glpat-…`, `whsec_…`, `xox…-`, `ghp_…`, `npm_…` and others), JWTs, UUIDs, private keys, and `Basic` or `Bearer` credentials.
  - Any token of 16 or more characters (letters, digits, `_+=/-`) that mixes letters and digits or contains a 16-character run with near-random character spread, any run of 21 or more letters, hex strings of 32 or more, and Stripe object ids (`cus_…`). Shorter hex strings, including digit-free ones of 10 or more letters, become keyed hashes.
  - The value of any assignment whose name contains `password`, `passwd`, `pwd`, `passphrase`, `secret`, `token`, `key`, `credential`, `creds`, `auth`, `otp`, `session`, `cookie` or `signature`, in any casing and with any prefix: `DB_PASSWORD=…`, `AWS_SECRET_ACCESS_KEY=…`, `"apiToken": "…"`, `secret_key: …`, `Authorization: …`. The value is removed through the end of the clause, or the whole quoted string, and every quoted string within 40 characters of a secret word.
  - Around any secret word (`password`, `pw`, `passcode`, `otp`, `pin`, `secret`, `token`, `credential`, `api key`, `auth…`, `login`, `recovery phrase`, `db pass`, `-u`, `-p`, `--password` and similar), every word from four before to eight after that is not ordinary English is replaced, in either direction ("hunter2 is the password", "login admin / hunter2"). A value glued to `-p` or `-u` (`mysql -phunter2`) is replaced too. This is best effort: the release check drops every such message anyway.
- **URLs.** Only GitHub pull, issue and commit URLs and Linear issue URLs are kept, with their shape and number. Their owner, repo and Linear workspace are replaced by consistent pseudonyms (`github.com/org-xxxxxxxx/repo-xxxxxxxx/pull/123`, `linear.app/ws-xxxxxxxx/issue/ENG-12`), commit hashes are replaced by a keyed hash, and Linear title slugs are dropped. The Autumn corpus has no link gold, so no real repo needs to stay readable. Slack and `slack-files.com` links become `[slack-link]`. Every other URL becomes `[url]`, including connection strings with passwords (`postgresql://…`) and scheme-less paths on bare domains.
- **Timestamps.** Every `ts` and `thread_ts` is moved back by one secret offset of one to five years, derived from `pseudonym-salt`. Order, thread structure and the gaps between messages are kept to the second, which is all the benchmark uses. The sub-second part is renumbered.

## Release check

An independent release check (`verify.ts`) runs on every message. It shares no code or word lists with the scrubber, and it is deliberately blunter, so false positives are expected. It takes the decrypted channel, workspace, org and member names directly, not the scrubber's rules. Each message is checked as written, after the check's own NFKC and backslash-escape decoding, and again with accents removed. It does not try to recognise credential or contact formats; it drops anything shaped like one. It flags any of these:

- **Any secret word, anywhere in the message.** `password`, `passwd`, `pw`, `pwd`, `passcode`, `passphrase`, `otp`, `totp`, `2fa`, `mfa`, `pin`, `secret`, `token`, `credential`, `creds`, `api key`, `ssh key`, `private key`, `access key` and other `… key` forms, any word starting `auth` except `author…`, `login`, `log in`, `sign in`, recovery, seed or backup phrases, codes or words, `mnemonic`, `db pass`, `user pass` and similar, and the flags `-u`, `-p`, `--pass…` and `--user…`. The whole message is dropped whatever surrounds the word, so a value before or after it, in any syntax, never ships. This drops harmless messages on purpose ("the token refresh bug is back", "OAuth login is flaky").
- **Opaque tokens:** any token of 16 or more characters mixing letters and digits, any 16-character run with near-random character spread (mixed-case or base64-like keys without digits), any run of 21 or more letters, a known key prefix (`AIza`, `glpat-`, `whsec_`, `sk_`, `sk-`, `xox…-`, `ghp_`, `AKIA` and others), a JWT or private key, a hex string of 7 or more with a digit, 10 or more hex letters without one, or 32 or more hex characters.
- **Hosts and addresses:** an email, `(at)`, `[at]`, `(dot)`, `[dot]` or "dot" before a word, any `scheme://` or `//` link other than a pseudonymous GitHub or Linear link, URL userinfo (`user:pass@host`), any dotted host whose last label is 2 to 24 letters (except `github.com`, `linear.app` and the non-domain file extensions), an IPv4 or IPv6 address, or a MAC address.
- **Numbers:** a run of 7 or more digits, or any digit outside 0–9.
- **Handles:** any `@` other than a pseudonym, `@[group]`, `@here`, `@channel` or `@everyone`.
- **Names:** any chosen channel's name, or any workspace or Slack Connect org's name or domain (and its forms with legal suffixes removed), in any casing and with any separators or none between its parts. Org names and core words of four or more letters also match where they start a longer word. These whole names are matched regardless of the exempt words. A member's multi-word name in any casing, order and separators, first name plus last initial or initial plus last name, a name word capitalised or in capitals, or a name word of 5 or more letters in any casing, each with an optional plural or possessive ending.
- **Ids:** a Slack id in either case or `<@…>` markup, a `name=value` or `name: value` pair whose name looks sensitive, or a `Basic` or `Bearer` credential.
- An author or channel not in pseudonymous form, or a `ts` or `thread_ts` that is one of the real Slack timestamps.

On the 30,540 messages of the synthetic benchmark corpus, the check drops 3.2% after scrubbing, all for a secret word.

It runs twice:

1. **Per message, before writing.** A flagged message is dropped whole. `summary.json` counts drops per category in `droppedByReleaseCheck`.
2. **On the written temp file, before it is renamed into place.** Any hit here fails the run. The temp file is deleted, nothing is left at the final path, and only line counts per category are printed, never text.

## What can still be in the output

These residual risks are accepted for local use only. They are a reason the file is not released, not something to fix before release:

- **A password or code in prose with no secret word anywhere in the message** ("staging is hunter2 now"), and a short secret that is an ordinary word or under 16 characters. No rule catches these; that is why sharing needs the human review step and both auditors' pass.
- **Unstructured contact details:** a street address, a phone number written in words or with fewer than 7 digits, or an email written without `@`, `(at)` or a dotted host ("dana at globex").
- Hosts whose last label is a non-domain file extension (`x.ts`), and spellings of names the check does not derive (other nicknames, misspellings, initials alone).
- Nicknames, and names of three or four letters that are also common words when written in lower case ("will", "mark").
- Customer or product names that never appear as a Slack Connect org or a customer channel, and names of channels that were not chosen.
- Dates written in message text. These are not shifted, so they reveal roughly how far timestamps were moved.
- Searchable wording: most message text survives.
- Preserved GitHub and Linear issue and pull request numbers.
- Relative timing: gaps between messages are exact, so one known message recovers the offset for the whole file.

**What someone with access to Autumn's Slack could still re-link.** The text of most messages survives, so anyone who can search Autumn's Slack can find a message by its words. That gives them its real timestamp, so they can recover the time offset for the whole file, and can tell who wrote it, which reveals that author's pseudonym everywhere. GitHub and Linear numbers are kept, so anyone with access to those repos can match `pull/123` to the real pull request, and from that the real owner and repo. Treat the file as re-identifiable by any Autumn insider.

## Review locally before anything leaves the machine

1. Print the residual-risk candidates. This prints, each with a count and never as whole messages: every word within four before or eight after a secret word, in any case; words mixing letters and digits (`hunter2`); capitalised and lower-case words not in the system dictionary; runs of four or more digits; and quoted strings:

   ```sh
   bun packages/ledger/bench/linking/corpora/autumn/review.ts
   ```

   It reads `.private/messages.jsonl` and `/usr/share/dict/words` by default; pass other paths as the first and second arguments. If no dictionary is found, it lists every capitalised and lower-case word. **This output contains real fragments; do not paste it anywhere.**
2. For anything sensitive, remove or edit the matching lines in `messages.jsonl`, then recompute `summary.json`'s `sha256` with `shasum -a 256 messages.jsonl`.
3. An independent reviewer checks content and metadata, and Charlie explicitly approves, before the file goes anywhere. Until then the output stays on Charlie's machine. Attaching it to a thread and setting `AUTUMN_LIVE_JUDGE` are separate, later steps, each needing that approval.

## Using it

- The files leave Charlie's machine only if Charlie attaches `messages.jsonl` and `summary.json` to a message in this private swarm's coordinator thread himself, after the independent review and his explicit approval. Never attach `pseudonym-salt`, and never commit any of these files. A live judge is a separate approval (below).
- Benchmarks read it with `AUTUMN_CORPUS_PATH=<path to messages.jsonl>` and `--corpus autumn`. Results record the corpus as `autumn-<first 12 hex of the SHA-256>`.
- Every file an autumn accuracy run writes from the corpus goes into `.private/` under the same path rules and modes: results, the judge cache, the gated-run log and `--freeze`, which must point inside `.private/`. The shared `jev-spend.json` is not written. Appends never write in place: each one reads the existing file without following symlinks, refuses a hard-linked file, and writes a new temp file that is renamed over it.
- **One exception: the model cache.** `--variant semantic` downloads embedding model files into the Transformers cache that the installed package uses, outside `.private/`. Those are public model weights; no message text, names or results are written there.
- The accuracy CLI runs the autumn corpus with `--judge fake` only. A live judge would send message text to an external model, so it needs `AUTUMN_LIVE_JUDGE=<that exact autumn-… corpus name>`. Before loading, the CLI refuses any value that is not an `autumn-` name with 12 hex characters; after loading, and before any judge call, it refuses any name but the loaded export's. That stays unset until the content has passed independent review and Charlie has approved a live run for that one export.

The corpus has one work item per thread (root and replies), keyed by pseudonymous channel and thread. Threads starting at or after the median thread start are test. Threads that end at least seven days before that cut are dev. Threads in between are dropped so no dev thread runs into the test period. Lines with malformed or non-timestamp ids are skipped. It has no cross-thread link labels.
