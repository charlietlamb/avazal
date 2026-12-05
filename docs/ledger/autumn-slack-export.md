# Autumn Slack export

How to turn Autumn's Slack history, which Avazal already stores, into a private linking-benchmark corpus. Charlie runs the export on his own machine with his own credentials. Production credentials never enter an agent sandbox, and no real message text, names or secrets are committed.

**The output is private, not shareable.** The scrubber and the release check catch the patterns they know. They cannot catch everything, and free-text names of people who are not Slack members can remain. **No tool in this directory can clear `messages.jsonl` or `summary.json` for sharing by itself:** that needs a human read of the exact file plus Charlie's explicit approval, whatever the checks report. The default is that message text never leaves Charlie's machine. The only artifact designed to leave is the text-free `stats.json` ([Stats for the synthetic benchmark](#stats-for-the-synthetic-benchmark)), and it too needs its own review and Charlie's approval.

## Before any real collection

A real collection is a local run by Charlie only. Run the export only when every one of these holds:

- **Trusted, unsynced, unbacked-up storage.** The checkout, including `.private/`, is on a trusted machine and not in a cloud-synced or backed-up folder (iCloud Drive, Dropbox, Google Drive, Time Machine or other backup targets).
- **A fresh owner-only directory with no symlinked parents.** The export walks every directory in the output path and refuses if any of them is a symlink, if the path is not inside a `.private` directory, or if its real path differs from the path given. Every existing directory from `.private` down must be owned by you and open to nobody else (`0700`); new ones are created `0700` and new files `0600`. Nothing is ever chmod'ed: an existing directory or file readable or writable by group or others is refused, not tightened. It refuses to run if `messages.jsonl` or `summary.json` already exist, and refuses any existing file that is a symlink, hard-linked, not owned by you, or open to others. Each file is written to a temp file, checked, then renamed into place. The two files are each atomic, but not as a pair.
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
| `summary.json` | SHA-256 of `messages.jsonl`, window length in days, channel count, skipped lines, `droppedByReleaseCheck` per category, `slices` (read, dropped, orphaned and exported counts for roots, replies and each channel kind, and threads complete, partial or lost), redactions per category | same as `messages.jsonl` |
| `stats.json` | written by the separate `stats` command; a fixed shape of whole counts (multiples of 5, at least 5) and one drop band ([below](#stats-for-the-synthetic-benchmark)) | only after its own independent review and Charlie's explicit approval |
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
- **Normalisation first.** Before anything else, text is Unicode-normalised (NFKC, so full-width letters and digits become plain ones) and backslash escapes are decoded (`\"`, `\n`, `\u0077`), so escaped JSON and pasted config are scrubbed like plain text. Then format characters are removed (zero-width space, joiner and non-joiner, BOM, soft hyphen, bidi marks, variation selectors and Hangul fillers), and dot-like, colon-like, slash-like, dash-like and equals-like punctuation (`。`, `․`, `·`, `∶`, `∕`, `−` and others) becomes its ASCII form, so `pass<ZWSP>word` and `acme。com` are scrubbed as `password` and `acme.com`. A quoted value after a secret name or word is removed whole even when it spans lines.
- **Channels.** Every chosen channel's name is replaced in any casing and with accents removed, with up to three separator characters between its parts or none (`billing-alerts`, `Billing Alerts`, `BILLING__ALERTS`, `billing / alerts`, `billing—alerts`, `billingalerts`). Raw Slack ids are replaced wherever they appear, in either case, including after `/` or `_`.
- **Contact details.** These are replaced:
  - Emails, and spelled-out addresses: `(at)`, `[at]`, `(dot)`, `[dot]`, `[.]`, `(.)`, "x dot com" and "x . com".
  - Any dotted name whose last label starts with a letter (`db.internal`, `shop.in`, `get.sh`, `db01.prod2`, `relayname.java`, `xn--…` punycode, `//x.eu/path`), with or without a path. **Filenames fail closed:** a dotted name is kept only if it is `github.com` or `linear.app`, or if it directly follows `/` or `\` (so it is part of a path like `src/scrub.ts` or `./package.json`) **and** its ending is on the file-extension list **and** that ending is not a delegated top-level domain. Bare `scrub.ts`, `schema.sql` and anything ending `.java`, `.md`, `.py`, `.sh` or `.zip` become `[domain]`.
  - Delegated endings come from the vendored IANA root zone list, `iana-tlds.txt` (version 2026120400, fetched 2026-12-05 from `https://data.iana.org/TLD/tlds-alpha-by-domain.txt`); a test asserts the extension list and that list are disjoint. Refresh it with `curl -fsS https://data.iana.org/TLD/tlds-alpha-by-domain.txt -o packages/ledger/bench/linking/corpora/autumn/iana-tlds.txt`. (At head `bfb01f2e` the extension list contained `java`, which is delegated; Sol was right, and it has been removed.)
  - IPv4 addresses, including spaced (`10 . 0 . 0 . 12`) and three-part private ones (`10.0.12`), IPv6 addresses, MAC addresses with `:` or `-` or in dotted Cisco form (`001a.2b3c.4d5e`), seven- and eight-character upper-case ids with a digit (`T01ABCD`), and any run of 7 or more digits in any script, with or without spaces, dots, dashes, slashes or brackets (phone, account and card numbers, and raw Slack timestamps in text).
- **Secrets.** These are replaced:
  - Keys with a known prefix, with or without digits (`sk_…`, `sk-…`, `AKIA…`, `AIza…`, `glpat-…`, `whsec_…`, `xox…-`, `ghp_…`, `npm_…` and others), JWTs, UUIDs, private keys, and `Basic` or `Bearer` credentials.
  - Any token of 16 or more characters (letters, digits, `_+=/-`) that mixes letters and digits or contains a 16-character run with near-random character spread, any run of 21 or more letters, hex strings of 32 or more, and Stripe object ids (`cus_…`). Shorter hex strings, including digit-free ones of 10 or more letters, become keyed hashes.
  - The value of any assignment whose name contains `password`, `passwd`, `pwd`, `passphrase`, `secret`, `token`, `key`, `credential`, `creds`, `auth`, `otp`, `session`, `cookie` or `signature`, in any casing and with any prefix: `DB_PASSWORD=…`, `AWS_SECRET_ACCESS_KEY=…`, `"apiToken": "…"`, `secret_key: …`, `Authorization: …`. The value is removed through the end of the clause, or the whole quoted string, and every quoted string within 40 characters of a secret word.
  - Around any secret word (`password`, `pass word`, `p/w`, `pw`, `pswd`, `passcode`, `otp`, `pin`, `cvv`, `secret`, `token`, `cred`, `credential`, `cookie`, `session id`, `api key`, `auth…`, `oauth`, `login`, `logged in`, `signed in`, `recovery phrase`, `db pass`, `mot de passe`, `contraseña`, `kennwort` and a few other non-English words, `-u`, `-p`, `--password` and similar), every word from four before to eight after that is not ordinary English is replaced, in either direction ("hunter2 is the password", "login admin / hunter2"). A value glued to `-p` or `-u` (`mysql -phunter2`) is replaced too. This is best effort: the release check drops every such message anyway.
- **URLs.** Only GitHub pull, issue and commit URLs and Linear issue URLs are kept, with their shape and number. Their owner, repo and Linear workspace are replaced by consistent pseudonyms (`github.com/org-xxxxxxxx/repo-xxxxxxxx/pull/123`, `linear.app/ws-xxxxxxxx/issue/ENG-12`), commit hashes are replaced by a keyed hash, and Linear title slugs are dropped. The Autumn corpus has no link gold, so no real repo needs to stay readable. Slack and `slack-files.com` links become `[slack-link]`. Every other URL becomes `[url]`, including connection strings with passwords (`postgresql://…`) and scheme-less paths on bare domains.
- **Timestamps.** Every `ts` and `thread_ts` is moved back by one secret offset of one to five years, derived from `pseudonym-salt`. Order, thread structure and the gaps between messages are kept to the second, which is all the benchmark uses. The sub-second part is renumbered.

## Release check

A release check (`verify.ts`) runs on every message. It imports no code from the scrubber (only `effect` and the row schema) and it is deliberately blunter, so false positives are expected. It takes the decrypted channel, workspace, org and member names directly, not the scrubber's rules.

**How independent it is.** For secret words it is a different mechanism: the scrubber redacts words near a cue, while the check drops the whole message on any cue, so a value the scrubber misses near a cue it knows still never ships. Its cue list is broader than the scrubber's (account/secret pairs, short codes) and it adds leetspeak and spelled-out folding that the scrubber does not have. But its word, file-ending and vendor-prefix lists are hand-kept copies of the same vocabulary as `words.ts`, not an independent derivation. **For opaque tokens, hosts, addresses and names it re-implements the same shapes as the scrubber and shares their blind spots:** a token, host or name shape that neither layer knows passes both with no hit.

Each message is checked in several forms, each produced by the check's own code: as written; after NFKC and backslash-escape decoding, format-character removal and ASCII mapping of dot-, colon-, slash-, dash- and equals-like punctuation (format characters both deleted and replaced by a space); with accents removed and Cyrillic or Greek letters that look Latin mapped to Latin; and with spaced or bracketed dots closed up. Secret words, hosts and names are also checked after re-joining spelled-out words (`p a s s w o r d`, `G l o b e x`), removing a hyphen, underscore or apostrophe between letters (`glo-bex`, `pa-ss-word`), and folding leetspeak (`0→o`, `1→i`, `3→e`, `4→a`, `5→s`, `7→t`, `@→a`, `$→s`). It does not try to recognise credential or contact formats; it drops anything shaped like one. It flags any of these:

- **Any secret word, anywhere in the message.** `password` and its spaced, abbreviated and leetspeak forms (`pass word`, `p/w`, `pw`, `pwd`, `pswd`, `psw`, `passw0rd`, `p4ssword`), `passcode`, `passphrase`, `otp`, `totp`, `2fa`, `mfa`, `pin`, `cvv`, `cvc`, `iban`, `ssn`, `secret`, `token`, `cred`, `credential`, `cookie`, `session id` and `session key`, `api key`, `ssh key`, `private key`, `access key` and other `… key` forms, any word containing `auth` after up to three letters except `author…` (`oauth`, `unauthenticated`), `login`, `logged in`, `log on`, `sign in`, `signed in`, recovery, seed or backup phrases, codes or words, `mnemonic`, `db pass`, `user pass` and similar, `mot de passe`, `contraseña`, `kennwort`, `senha`, `wachtwoord`, `lösenord`, `hasło`, `пароль` and a few others, and the flags `-u`, `-p`, `--pass…` and `--user…`. The whole message is dropped whatever surrounds the word, so a value before or after it, in any syntax, never ships. This drops harmless messages on purpose ("the token refresh bug is back", "OAuth login is flaky").
- **Secret-shaped pairs without a cue word:** `pass`, `key`, `code`, `pin`, `admin` or `root` followed (optionally by `is`, `was`, `=` or `:`) by a value with a digit or symbol (`pass hunter2`, `code is 482913`); an account name such as `admin`, `root`, `user`, `guest`, `postgres` or `ubuntu` followed by `/` or `:` and anything (`admin/hunter2`, `root / hunter2`); and `ending 4242`, `ends in 42` or `last four 4242`.
- **Opaque tokens:** any token of 16 or more characters mixing letters and digits, any 16-character run with near-random character spread (mixed-case or base64-like keys without digits), any run of 21 or more letters, a known key prefix (`AIza`, `glpat-`, `whsec_`, `sk_`, `sk-`, `xox…-`, `ghp_`, `AKIA` and others), a JWT or private key, a hex string of 7 or more with a digit, 10 or more hex letters without one, or 32 or more hex characters.
- **Hosts and addresses:** an email, `(at)`, `[at]`, `(dot)`, `[dot]` or "dot" before a word, any `scheme://` or `//` link other than a pseudonymous GitHub or Linear link, URL userinfo (`user:pass@host`), any dotted name whose last label starts with a letter, including punycode `xn--` labels, under the same fail-closed filename rule as the scrubber (kept only directly after `/` or `\`, with a listed extension that the vendored IANA list does not delegate), an IPv4 address (also spaced, or three-part private), an IPv6 address, or a MAC address in colon, dash or dotted Cisco form.
- **Numbers:** a run of 7 or more digits, or any digit outside 0–9.
- **Handles:** any `@` other than a pseudonym, `@[group]`, `@here`, `@channel` or `@everyone`.
- **Names:** any chosen channel's name, or any workspace or Slack Connect org's name or domain (and its forms with legal suffixes removed), in any casing and with any separators or none between its parts. Org names and core words of four or more letters also match where they start a longer word. These whole names are matched regardless of the exempt words. A member's multi-word name in any casing, order and separators, first name plus last initial or initial plus last name, a name word capitalised or in capitals, or a name word of 5 or more letters in any casing, each with an optional plural or possessive ending.
- **Ids:** a Slack id in either case or `<@…>` markup, an upper-case id of seven or more characters with a digit (`T01ABCD`), a `name=value` or `name: value` pair whose name looks sensitive, or a `Basic` or `Bearer` credential.
- An author or channel not in pseudonymous form, or a `ts` or `thread_ts` that is one of the real Slack timestamps.

It runs twice:

1. **Per message, before writing.** A flagged message is dropped whole. `summary.json` counts drops per category in `droppedByReleaseCheck`.
2. **On the written temp file, before it is renamed into place.** Any hit here fails the run. The temp file is deleted, nothing is left at the final path, and only line counts per category are printed, never text.

**The second stage is not a second opinion on content.** It runs the same check function on the same post-scrub text that stage one already passed, so for text it can only catch a serialisation change (escaping, a field written wrongly). What it adds is the per-line checks: the line parses, `author` and `channel` are pseudonymous, and `ts` and `thread_ts` are shifted. It gives no coverage of a blind spot shared by the scrubber and stage one.

## Drops, orphans and bias

Dropping is topic-selective: every message mentioning auth, login, tokens, keys, PINs or sign-in goes, so threads about those topics lose evidence and roots are dropped more often than replies. **A dropped root drops its whole thread:** replies whose root was dropped (or is missing for any other reason) are not exported, and the corpus loader independently discards any reply whose root is not in the file. `summary.json` records this per slice in `slices`:

- `roots`, `replies`, `public`, `private` and `shared`: messages `read`, `dropped` by the release check, `orphaned` (passed the check but lost with their root) and `exported`.
- `threads`: threads `read`, `complete` (every message exported), `partial` (some replies dropped) and `lost` (root dropped).

**Report `droppedByReleaseCheck` and `slices` beside any benchmark number on this corpus.** They record observed attrition only: they do not estimate or correct the topic or gold-link selection bias the drops cause on the real export, and the synthetic rate below does not predict the real one.

The synthetic figure is reproducible with:

```sh
bun packages/ledger/bench/linking/corpora/autumn/drop-rate.ts
```

It builds the checked-in synthetic corpus (`syntheticCorpus()`, no arguments), takes its 23,364 Slack messages, scrubs them with a fixed salt, the synthetic channel names and no people or companies, and runs the same release and orphan rule as the export. On this head it gives: 671 of 23,364 messages dropped by the check (2.9%), all for a secret word; 306 of 4,144 roots (7.4%) and 365 of 19,220 replies (1.9%); 1,006 more replies orphaned; 3,753 threads complete, 85 partial and 306 lost; and 272 of 3,064 messages that are the source of a gold link (8.9%) not exported. The earlier "964 of 30,540 (3.2%)" had no committed recipe, could not be reproduced, and is withdrawn.

## What can still be in the output

These residual risks are accepted for local use only. They are a reason the file is not released, not something to fix before release:

- **A password or code in prose with no cue at all** ("staging is tangerine now"), and a short secret that is an ordinary word. No rule drops these; `review.ts` lists "environment or account word followed by is, = or :" fragments so the human reviewer sees them, which is why sharing needs that human read.
- **Digit-free keys with separators** (`abcd-efgh-ijkl-mnop`, `alpha_bravo_charlie`, `abcd:efgh:ijkl`) look like slugs and identifiers and are not dropped; nor are short tokens behind a vendor prefix neither list knows.
- **Unstructured contact details:** a street address, a phone number written in words or with fewer than 7 digits, or an email written without `@`, `(at)` or a dotted host ("dana at globex").
- **Names the check does not derive:** nicknames, misspellings, initials alone, a lower-case name word of three or four letters ("park", "will", "mark"), a part of a channel name on its own ("billing" for `billing-alerts`), and, in the scrubber only, a name with Cyrillic or Greek look-alike letters, or spelled out or hyphenated, which the release check drops instead.
- Customer or product names that never appear as a Slack Connect org or a customer channel, and names of channels that were not chosen.
- Dates written in message text. These are not shifted, so they reveal roughly how far timestamps were moved.
- Searchable wording: most message text survives.
- **Obfuscated shapes in both layers.** Hosts written with a spelled-out, bracketed, underscored, percent- or entity-encoded, comma or non-Latin dot (`x d0t corp`, `x<dot>corp`, `x%2Ecorp`), a host with a port, dashed or comma-separated addresses, hex or partial IPs, MACs in two-byte groups; misspelled or masked secret words (`pasword`, `p*ssword`, `tkn`), short codes after words the lists do not know ("combo is 4821", "card 4242"), seed phrases, and cues in languages other than those listed; names with digit-for-letter swaps (`Vande1ay`), dotless i, small caps or enclosed letters, a space inside, or typos. Auditors found each of these passing; none is closed by tooling, which is why the human read is required.
- Preserved GitHub and Linear issue and pull request numbers.
- Relative timing: gaps between messages are exact, so one known message recovers the offset for the whole file.

**What someone with access to Autumn's Slack could still re-link.** The text of most messages survives, so anyone who can search Autumn's Slack can find a message by its words. That gives them its real timestamp, so they can recover the time offset for the whole file, and can tell who wrote it, which reveals that author's pseudonym everywhere. GitHub and Linear numbers are kept, so anyone with access to those repos can match `pull/123` to the real pull request, and from that the real owner and repo. Treat the file as re-identifiable by any Autumn insider.

## Review locally before anything leaves the machine

1. Print the residual-risk candidates. This prints, each with a count and never as whole messages: every word within four before or eight after a secret word, in any case; every fragment where an environment or account word (`staging`, `prod`, `dev`, `admin`, `root`, `vpn`, `wifi`, `db`, `server`, `user`, `guest`, `door`, `alarm` and similar) is followed by `is`, `was`, `=` or `:`, with up to five words after it; words mixing letters and digits (`hunter2`); capitalised and lower-case words not in the system dictionary; runs of four or more digits; and quoted strings:

   ```sh
   bun packages/ledger/bench/linking/corpora/autumn/review.ts
   ```

   It reads `.private/messages.jsonl` and `/usr/share/dict/words` by default; pass other paths as the first and second arguments. If no dictionary is found, it lists every capitalised and lower-case word. **This output contains real fragments; do not paste it anywhere.**
2. For anything sensitive, remove or edit the matching lines in `messages.jsonl`, then recompute `summary.json`'s `sha256` with `shasum -a 256 messages.jsonl`.
3. An independent reviewer checks content and metadata, and Charlie explicitly approves, before the file goes anywhere. Until then the output stays on Charlie's machine. Attaching it to a thread and setting `AUTUMN_LIVE_JUDGE` are separate, later steps, each needing that approval.

## Stats for the synthetic benchmark

The default is that message text never leaves Charlie's machine. To calibrate the synthetic benchmark without it, a separate local command reads the private files and writes one aggregate file:

```sh
bun packages/ledger/bench/linking/corpora/autumn/stats.ts
```

It reads `.private/messages.jsonl` and `.private/summary.json` (refusing if either is missing, symlinked, hard-linked or open to others), applies the same orphan rule as the loader, and writes `.private/stats.json` (`0600`), also printing it. It refuses if a stats file or a release marker is already there (see "One file, ever" below).

**Fixed shape.** Every file has exactly these fields, whatever the data (`Stats` in `stats.ts`, `schemaVersion: 4`). Nothing is ever left out, blanked or merged, and the schema rejects anything else, so a hand-edited file fails to decode:

- `messages`, `threads`, `replies`.
- `replyLatency`: replies by delay after their root: `under-10m`, `10m-1h`, `1h-1d`, `over-1d`.
- `lengthChars`: messages by length in characters: `1-20`, `21-200`, `201+`.
- `withReference`: messages carrying any reference: a ticket key, a Linear issue URL, a GitHub pull, issue or commit URL, a `#123` reference, a commit hash, another URL or a Slack link. One count for all patterns, not one per pattern.
- `dropsAtLeastPercent`: one of `0`, `1`, `5` or `20`, the lowest edge of the band holding (dropped roots + dropped replies + orphaned replies) ÷ messages read. `0` means under 1%, which includes no drops at all.

Every count is a whole number from 5 to 10,000,000 and a multiple of 5. Version 2's channel-kind split, per-kind and per-slice drop counts, thread outcomes, per-pattern `carrying` counts and finer bins were removed. Version 3's `repliesPerThread` bins were removed too: their floors let a reader bound threads with exactly 2 or exactly 5 replies (Opus, `sc_9e1391d762b8ba7368ef6f5b634015d30109a10a5c069e0c0b6ee4967069e2a5`). Every published count is now a margin of one small table (below).

**Rules, in order.** The thresholds apply to the raw counts, before rounding.

1. Fewer than 1,000 or more than 10,000,000 **exported** messages: refuse with that reason. Messages read have no cap. A cap on reads let a file at the edge prove that nothing was lost: with every role bin at the floor its rounded value allows, the floors add up to 10,000,000, and reads = exported + lost (Sol, `sc_163862881cf3a0cfef46236d9ca15f68cf36d5035881700979eb5363683740c3`). With the cap on exported messages only, `lost` is bounded by nothing but the drop band.
2. The files are inconsistent: a `summary.json` whose `sha256` is not the hash of `messages.jsonl`, a line that does not decode to a message with Slack timestamps, a reply with no root, or slices that contradict the rows or each other (roots exported must equal threads, roots orphaned must be 0, replies exported must equal replies, every slice's `read` must equal `dropped + orphaned + exported`, the channel kinds must add up to roots plus replies field by field, and `threads.read` must equal `complete + partial + lost`). Refuse. The slice refusal names the failed cross-checks; the others are fixed messages.
3. Any of these raw counts is under 5: `messages`, `threads`, `replies`, each `replyLatency` and `lengthChars` bin, `withReference`, and messages without a reference. Refuse with one fixed message: "a fixed-shape stats file cannot be written safely for this export". The message never names the count.
4. Otherwise round every count to the nearest multiple of 5, each on its own. Parts are not forced to add up to the rounded total, so a reader knows each true count only to within ±2 (and at least 5).

**Refusals stay on the machine.** A refusal is a local diagnostic, not a release, and it does say something about the data. A size refusal bounds the total. A rule 3 refusal says that at least one of the counts above is under 5, which is itself a small-count fact. An integrity refusal says the files are inconsistent, and the slice refusal says which cross-check failed. None of them carries a number computed from the data, but none is safe to share, and the guarantee below says nothing about them. Only a written `stats.json` is meant to leave.

**What a written file tells the reader.** The file itself, and that it was written: the exported total is 1,000 to 10,000,000, every rule 3 count is at least 5, and the files were consistent. A `dropsAtLeastPercent` of `0` includes no drops at all. Any higher band means at least 1% of at least 1,000 messages read, so at least 10 lost messages.

**The table.** Every exported message falls in exactly one cell of a 30-cell table: *role* (a root, or a reply in one of the 4 `replyLatency` bins: 5 values) × *length* (3 bins) × *reference* (with or without: 2 values). Every published count is a one-dimension margin of that table: `messages` is all of it, `threads` is the root value of *role*, `replies` is the 4 reply values together, and each bin is one value of its dimension. The only other relation is the drop band: `band ≤ 100 · lost ÷ (messages + lost) < next band`, where `lost` (dropped roots + dropped replies + orphaned replies) is the one unpublished drop count, with no upper limit on `messages + lost`. No relation ties two dimensions together. A message with a reference fits in every length bin (`#1` is 2 characters), and any text can be a root or a reply.

**Guarantee, for every file the writer accepts.** Take any quantity *Q* that is the number of messages in a non-empty set of cells of the table (all 2³⁰ − 1 such sets, which include every intersection, difference and union of published sets), or the hidden count of lost messages. If *Q* is under 5 in the true export, some export is consistent with everything a written file tells the reader (above, plus these rules and the relation) and has *Q* ≥ 5. So no reader can prove *Q* lies in 0-4. Proof:

1. *Any set of cells.* Pick a cell `(r, l, k)` in the set. Its three margins (the role value `r`, the length bin `l`, and messages with or without a reference) are each at least 5 by rule 3. Build a table with exactly the true margins of all three dimensions by a comonotone coupling. List the N messages three times: once in role order with `r` first, once in length order with `l` first, once in reference order with `k` first. The i-th message takes the i-th value from each list. The first min(margins) ≥ 5 messages land in `(r, l, k)`. Keep every message's role (root, or reply with its latency) as in the true export, and give each message a text of its new length and reference class. That is a valid export with the same total, the same margins and the same drops, so it reproduces every published count before rounding, the rounded file, every rule 1-3 outcome and the drop band. *Q* in this export is at least the count in `(r, l, k)`, which is at least 5. The proof uses the true margins, not the rounded ones, so it holds wherever the margins sit, including at the 10,000,000 edge.
2. *Lost messages.* Exported messages are at least 1,000. In band `0`, `lost = 5` is consistent with the same exported rows, because 5 is under 1% of 1,005 or more read, and nothing caps reads. Every higher band forces `lost ≥ 10`.

**Lower bounds under 5 can still be proved.** The guarantee rules out an upper bound under 5, not a small positive lower bound. With 403 messages with a reference, 603 short and 1,002 in all, the file shows 405, 605 and 1,000, so a reader knows at least 403 + 603 − 1,002 = 4 short messages carry a reference, and the true count can be exactly 4 (Opus). The reader still cannot prove that count is under 5, so it is never pinned. Rounding sometimes removes such a bound: Sol's 403 / 598 / 1,000 proves at least one with an exact total, and nothing once the total is rounded (403 + 598 − 1,002 = −1). All three cases are in the tests.

**What the guarantee does not cover.** Quantities that are not message counts over this table. Thread shapes are the main one: a reader learns, for example, that at most `replies + 2` threads have any reply, and from an accepted `replies` of 20 (at most 22 replies) that at most three threads have 6 or more replies (Sol). These are small upper bounds the guarantee does not prevent; it does not hide every small count about the export. Messages of an exact length, a specific reference pattern or a specific time are not in the table either. It says nothing about outside knowledge of Autumn's Slack, about refusals (above), or about combining a file with another run (see "One file, ever").

**Why production has no search.** The proof covers every accepted file, so the margin rule is the release predicate for this model; a solver in production would check the same model the proof already covers. The earlier counterexamples came from published quantities outside a margin structure (the reply-count bins) and from a read cap the proof left out, so both were removed rather than searched around.

**Tests.** `stats-attack.ts` is an attacker that is independent of the writer. It builds its own 30-cell table from the rows: its own bin edges and latency arithmetic, sharing only the reference pattern that defines the published count. It reads the JSON as ±2 intervals, adds what a written file tells the reader (exported messages from 1,000 to 10,000,000, messages without a reference at least 5), and declares the drop relation itself. It does not use the coupling argument. For every one of the 651 product sets (one non-empty set of values per dimension), 300 fixed random non-product sets of cells, and lost messages, whenever the true value is under 5 it decides with a whole-number search (`integer.ts`: branch and bound over a simplex relaxation) whether a value of 5 or more is still possible, which is the guarantee itself. An unfinished search counts as a disclosure and fails the test. It runs on every file the tests write:

- a full corpus;
- Sol's witness through `release()` and the writer (refused as is), and the same with five longer threads (written; drops appear only as the band);
- 995 of 1,000 messages with a reference and 990 short;
- Sol's 405 / 600 / 1,000 margins, with and without an exact total;
- Opus's 403 / 603 / 1,002: zero shared messages is ruled out, 5 or more is not;
- Opus's probe (two threads with exactly 5 replies, five with 6): the file has no per-thread field;
- a subset inside a published set with a disjoint complement;
- orphaned replies within the drops;
- a summary with 10,000,000 more messages read than exported: written, band `20`;
- Sol's cap edge, from cell counts rather than 10,000,000 rows: role floors summing to the cap. With the real rules nothing is disclosed; with a cap on reads added to the attacker, it proves zero lost, which is the leak the cap move closes;
- random exports through the writer.

**One file, ever.** `stats` refuses to run when `.private/stats.json` or `.private/stats-released` already exists. `--replace` overrides that and prints the differencing warning. After Charlie shares a stats file, `bun …/stats.ts --mark-released` writes `stats-released` (the file's SHA-256), so a later run in the same directory refuses.

**What it does not stop.**

- **A second file.** Two `stats.json` files from overlapping exports can be subtracted. A difference of a few messages between them is a small count that neither file shows. The marker only guards one `.private` directory. A re-export, a new checkout or another machine starts clean, and no code can stop that. **The control is human: at most one `stats.json` ever leaves Charlie's machine for the Autumn workspace, from any export, ever.**
- **Quantities outside the table**, such as thread shapes, and outside knowledge (above).
- **A consistent summary edit.** The drop band cannot be recomputed from `messages.jsonl`, because dropped messages are not in it. A hand edit of `summary.json` that keeps every cross-check above is accepted. Check the band against the export's terminal output before sharing.

`stats.json` still describes Autumn's Slack in aggregate, so **it leaves the machine only after its own sharing verdict from both auditors and Charlie's explicit approval.**

## Using it

- The files leave Charlie's machine only if Charlie attaches `messages.jsonl` and `summary.json` to a message in this private swarm's coordinator thread himself, after the independent review and his explicit approval. Never attach `pseudonym-salt`, and never commit any of these files. A live judge is a separate approval (below).
- Benchmarks read it with `AUTUMN_CORPUS_PATH=<path to messages.jsonl>` and `--corpus autumn`. Results record the corpus as `autumn-<first 12 hex of the SHA-256>`.
- Every file an autumn accuracy run writes from the corpus goes into `.private/` under the same path rules and modes: results, the judge cache, the gated-run log and `--freeze`, which must point inside `.private/`. The shared `jev-spend.json` is not written. Appends never write in place: each one reads the existing file without following symlinks, refuses a hard-linked file or one open to others, and writes a new temp file that is renamed over it.
- **One exception: the model cache.** `--variant semantic` downloads embedding model files into the Transformers cache that the installed package uses, outside `.private/`. Those are public model weights; no message text, names or results are written there.
- The accuracy CLI runs the autumn corpus with `--judge fake` only. A live judge would send message text to an external model, so it needs `AUTUMN_LIVE_JUDGE=<that exact autumn-… corpus name>`. Before loading, the CLI refuses any value that is not an `autumn-` name with 12 hex characters; after loading, and before any judge call, it refuses any name but the loaded export's. That stays unset until the content has passed independent review and Charlie has approved a live run for that one export.

The corpus has one work item per thread (root and replies), keyed by pseudonymous channel and thread. Threads starting at or after the median thread start are test. Threads that end at least seven days before that cut are dev. Threads in between are dropped so no dev thread runs into the test period. Lines with malformed or non-timestamp ids are skipped. It has no cross-thread link labels.
