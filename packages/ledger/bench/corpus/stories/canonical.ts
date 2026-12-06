import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const canonical = [
  story(
    {
      id: "pay-canon-01",
      org: "tallyrail",
      title: "Payout batch retry sends the same transfer twice",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      t.ticket("PAY-300", "mia", "09-02 08:41", "none", {
        title:
          "Payout batch retry can double-send a transfer after provider timeout",
        text: "Seen twice this week on Kettle & Co. Provider returns 504 after accepting the transfer, our retry loop resubmits with a fresh idempotency key.\n\nNeed the retry to reuse the original key and check transfer status before resubmitting.",
        assignee: "lena",
        priority: "Urgent",
        labels: ["payouts", "bug"],
      }),
      t.say(
        "eng",
        "mia",
        "09-02 08:44",
        "id",
        "PAY-300 is the double payout thing. lena can you own it, this is the top prio today",
        { key: "pay-canon-01-root" }
      ),
      t.reply(
        "pay-canon-01-root",
        "lena",
        "09-02 08:52",
        "vague",
        "ya on it. pretty sure its the retry wrapper generating a new key each attmpt"
      ),
      t.reply(
        "pay-canon-01-root",
        "raj",
        "09-02 09:10",
        "paraphrase",
        "fwiw the key is generated in `buildTransferRequest()` which gets called inside the retry closure, so every attempt gets a new uuid. moving it one level up should do it. also worth a GET /transfers?reference= before retrying"
      ),
      t.move("PAY-300", "lena", "09-02 09:15", "In Progress"),
      t.pr(900, "lena", "09-02 14:03", "id", {
        title: "PAY-300 reuse idempotency key across payout retries",
        body: "Fixes PAY-300\n\n- idempotency key is created once per payout item, outside the retry closure\n- before a retry we look up the transfer by reference and skip if it exists\n- added test that simulates 504-after-accept",
        branch: "lena/pay-300-payout-retry-idempotency",
        files: 4,
        adds: 118,
        dels: 31,
        commits: 3,
        reviewers: ["raj"],
        labels: ["payouts"],
      }),
      t.checks(900, "09-02 14:11", "success"),
      t.review(
        900,
        "raj",
        "09-02 15:27",
        "approved",
        "nice, the lookup-before-retry is exactly what i wanted. one nit on the log line but not blocking"
      ),
      t.merge(900, "lena", "09-02 15:40"),
      t.move("PAY-300", "linear-github", "09-02 15:40", "Done"),
      t.deploy([900], "github-actions[bot]", "09-02 16:05"),
      t.reply(
        "pay-canon-01-root",
        "lena",
        "09-02 16:12",
        "vague",
        "out in prod now"
      ),
    ]
  ),
  story(
    {
      id: "pay-canon-02",
      org: "tallyrail",
      title: "Transactions CSV export uses UTC without offset",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      t.ticket("DASH-100", "fatima", "09-08 13:20", "none", {
        title: "CSV export: timestamps should include timezone offset",
        text: "Finance teams import the export into Excel and the times look 2h off for EU customers. Either format as ISO with offset or add a timezone column.",
        assignee: "tomas",
        priority: "Medium",
        labels: ["dashboard", "exports"],
      }),
      t.pr("dash#400", "tomas", "09-09 10:31", "id", {
        title: "Export CSV timestamps with offset (DASH-100)",
        body: "Uses the account timezone from settings and formats with `formatISO`. Added a `timezone` column at the end so we don't break people parsing by index :pray:",
        branch: "tomas/dash-100-csv-tz",
        files: 3,
        adds: 46,
        dels: 12,
        commits: 2,
        reviewers: ["yuki"],
      }),
      t.say(
        "eng",
        "tomas",
        "09-09 10:33",
        "id",
        "small one for review :eyes: {{pr:dash#400}}"
      ),
      t.review(
        "dash#400",
        "yuki",
        "09-10 00:48",
        "commented",
        "1. is the account timezone always set? older accounts might have null\n2. maybe fall back to UTC and label the column?"
      ),
      t.push(
        "dash#400",
        "tomas",
        "09-10 08:15",
        "fall back to UTC when account tz is null",
        ["src/exports/transactions-csv.ts"]
      ),
      t.review("dash#400", "yuki", "09-10 09:02", "approved"),
      t.merge("dash#400", "tomas", "09-10 09:20"),
      t.move("DASH-100", "linear-github", "09-10 09:20", "Done"),
    ]
  ),
  story(
    {
      id: "pay-canon-03",
      org: "tallyrail",
      title: "Webhook signature v2 with timestamp",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit", "long-gap"],
    },
    [
      t.ticket("PAY-301", "raj", "09-15 09:02", "none", {
        title: "Webhook signatures v2: sign timestamp + body to prevent replay",
        text: 'Current scheme is HMAC-SHA1 over the body only. Proposal:\n\n`Tallyrail-Signature: t=1726390000,v2=<hex hmac-sha256 of "t.body">`\n\nKeep v1 header for 90 days. Docs need a migration section.',
        assignee: "raj",
        priority: "High",
        project: "Webhooks v2",
        labels: ["webhooks", "security"],
      }),
      t.say(
        "eng",
        "oscar",
        "09-15 11:40",
        "paraphrase",
        "sorry if dumb q but for the new webhook signing, do we sign the raw bytes or the parsed+reserialized json? asking because express body-parser eats the raw body",
        { key: "pay-canon-03-q" }
      ),
      t.reply(
        "pay-canon-03-q",
        "raj",
        "09-15 11:58",
        "paraphrase",
        "raw bytes, always. reserialising changes key order and whitespace. on our side we sign exactly what we send. on the receiving side people need `express.raw({ type: 'application/json' })` — i'll put that in the docs section of PAY-301"
      ),
      t.reply(
        "pay-canon-03-q",
        "oscar",
        "09-15 12:01",
        "none",
        "ah ok thanks!!"
      ),
      t.pr(901, "raj", "09-18 16:44", "id", {
        title: "Webhook signature v2 (PAY-301)",
        body: "Implements PAY-301.\n\n## What\n- new `signV2(secret, timestamp, rawBody)` in `src/webhooks/signing.ts`\n- deliveries send both `Tallyrail-Signature` (v1) and the new `t=,v2=` header\n- 5 minute tolerance constant exported for SDKs\n\n## Rollout\nv1 stays for 90 days, then we drop it behind `WEBHOOK_SIGNING_V1=false`.",
        branch: "raj/webhook-sig-v2",
        files: 9,
        adds: 402,
        dels: 58,
        commits: 7,
        reviewers: ["ben", "mia"],
        labels: ["webhooks", "security"],
      }),
      t.checks(901, "09-18 16:58", "failure"),
      t.push(
        901,
        "raj",
        "09-18 17:20",
        "fix flaky clock in signing test, use fixed now()",
        ["test/webhooks/signing.test.ts"]
      ),
      t.checks(901, "09-18 17:31", "success"),
      t.review(
        901,
        "ben",
        "09-19 05:12",
        "changes_requested",
        "constant-time compare PLEASE. `===` on the hex strings leaks timing. use crypto.timingSafeEqual on buffers"
      ),
      t.push(
        901,
        "raj",
        "09-19 08:40",
        "use timingSafeEqual for signature comparison",
        ["src/webhooks/signing.ts"]
      ),
      t.review(901, "ben", "09-19 15:03", "approved", "ty"),
      t.merge(901, "raj", "09-19 15:30"),
      t.move("PAY-301", "linear-github", "09-19 15:30", "Done"),
      t.deploy([901], "github-actions[bot]", "09-19 16:00"),
    ]
  ),
  story(
    {
      id: "pay-canon-04",
      org: "tallyrail",
      title: "Per-key rate limit on checkout session creation",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit", "chatter-in-thread"],
    },
    [
      t.say(
        "eng",
        "sam",
        "10-06 14:02",
        "none",
        "someone is creating ~40 checkout sessions/sec from one key since 13:20 UTC. p99 on the sessions endpoint went from 180ms to 1.4s. grafana: https://grafana.tallyrail.internal/d/api-latency?from=now-3h",
        {
          key: "pay-canon-04-root",
          files: ["Screenshot 2026-10-06 at 14.01.12.png"],
        }
      ),
      t.reply(
        "pay-canon-04-root",
        "mia",
        "10-06 14:05",
        "vague",
        "which key? is it a test key at least"
      ),
      t.reply(
        "pay-canon-04-root",
        "sam",
        "10-06 14:07",
        "none",
        "live key, Loopmarket. looks like a retry loop on their side"
      ),
      t.reply(
        "pay-canon-04-root",
        "dan",
        "10-06 14:15",
        "none",
        "I'll reach out to Loopmarket's dev contact now."
      ),
      t.ticket("PAY-302", "mia", "10-06 14:20", "paraphrase", {
        title: "Rate limit POST /v1/checkout/sessions per API key",
        text: "Today one key hit 40 rps and degraded p99 for everyone. Add a token bucket per key (default 25 rps burst 50), return 429 with Retry-After.",
        assignee: "sam",
        priority: "High",
        labels: ["api", "reliability"],
      }),
      t.reply(
        "pay-canon-04-root",
        "mia",
        "10-06 14:21",
        "id",
        "made PAY-302 for a proper per-key limit"
      ),
      t.pr(902, "sam", "10-07 11:12", "id", {
        title: "PAY-302: token bucket rate limit on checkout session create",
        body: "Redis token bucket keyed by api key id. Defaults 25/s burst 50, override per account in `rate_limit_overrides`. Returns 429 + Retry-After.",
        branch: "sam/pay-302-checkout-rate-limit",
        files: 6,
        adds: 211,
        dels: 4,
        commits: 4,
        reviewers: ["raj"],
      }),
      t.review(
        902,
        "raj",
        "10-07 13:40",
        "approved",
        "lua script looks right. can we emit a metric when we 429 so we see who's hitting it"
      ),
      t.push(
        902,
        "sam",
        "10-07 14:02",
        "emit rate_limited counter with account tag",
        ["src/middleware/rate-limit.ts"]
      ),
      t.merge(902, "sam", "10-07 14:30"),
      t.move("PAY-302", "linear-github", "10-07 14:30", "Done"),
      t.deploy([902], "github-actions[bot]", "10-07 15:01"),
    ]
  ),
  story(
    {
      id: "pay-canon-05",
      org: "tallyrail",
      title: "Payout status filter chips on dashboard",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      t.ticket("DASH-101", "fatima", "10-13 09:30", "none", {
        title:
          "Payouts list: filter chips for status (pending / in transit / paid / failed)",
        text: "Figma: https://figma.com/file/Tq83/Payouts?node-id=412-88\n\nReplace the status dropdown with chips, multi-select, persisted in URL.",
        assignee: "yuki",
        priority: "Low",
        labels: ["dashboard", "design"],
      }),
      t.move("DASH-101", "yuki", "10-14 01:10", "In Progress"),
      t.pr("dash#401", "yuki", "10-15 02:22", "id", {
        title: "DASH-101 payout status filter chips",
        body: "1. chips replace the select\n2. state lives in `?status=pending,failed`\n3. empty selection = all\n\nScreenshots in thread. Not done: keyboard nav between chips (follow up?)",
        branch: "yuki/DASH-101-status-chips",
        files: 5,
        adds: 160,
        dels: 72,
        commits: 3,
        reviewers: ["tomas", "fatima"],
      }),
      t.remark(
        "dash#401",
        "fatima",
        "10-15 09:44",
        "none",
        "Looks great. Can the 'failed' chip use the neutral style when unselected? Red everywhere is a bit loud."
      ),
      t.push(
        "dash#401",
        "yuki",
        "10-16 01:05",
        "neutral chip style when unselected",
        ["src/payouts/StatusChips.tsx"]
      ),
      t.review("dash#401", "tomas", "10-16 08:30", "approved", "🚀"),
      t.merge("dash#401", "tomas", "10-16 08:31"),
      t.move("DASH-101", "linear-github", "10-16 08:31", "Done"),
    ]
  ),
  story(
    {
      id: "pay-canon-06",
      org: "tallyrail",
      title: "Raise KYC document upload limit to 25MB",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      t.ticket("PAY-303", "priya", "11-03 15:12", "none", {
        title: "KYC uploads fail for scanned PDFs over 10MB",
        text: "Two onboarding merchants got 'upload failed' with no reason. Their bank statements are 14-18MB scans. Raise limit + show a real error.",
        assignee: "oscar",
        priority: "High",
        labels: ["onboarding"],
      }),
      t.say(
        "eng",
        "oscar",
        "11-03 16:01",
        "id",
        "picking up PAY-303. the 10MB cap is in nginx `client_max_body_size` AND in multer, so need to bump both i think? @sam is the nginx one in the helm chart",
        { key: "pay-canon-06-root" }
      ),
      t.reply(
        "pay-canon-06-root",
        "sam",
        "11-03 16:20",
        "none",
        "yes, charts/api/values.yaml ingress annotations. bump to 30m so there's headroom"
      ),
      t.pr(903, "oscar", "11-04 10:05", "id", {
        title:
          "Raise KYC upload limit to 25MB + return 413 with message (PAY-303)",
        body: "- multer limit 25MB\n- ingress `proxy-body-size: 30m`\n- 413 now returns `{ error: 'file_too_large', max_bytes: 26214400 }` instead of empty 500\n\nsorry this touches the chart too, @sam pls check",
        branch: "oscar/pay-303-kyc-upload-limit",
        files: 3,
        adds: 38,
        dels: 9,
        commits: 2,
        reviewers: ["sam", "raj"],
      }),
      t.review(903, "sam", "11-04 11:30", "approved"),
      t.merge(903, "oscar", "11-04 12:02"),
      t.move("PAY-303", "linear-github", "11-04 12:02", "Done"),
      t.reply(
        "pay-canon-06-root",
        "oscar",
        "11-04 12:10",
        "vague",
        "merged, thanks sam :)"
      ),
      t.deploy([903], "github-actions[bot]", "11-04 13:15"),
    ]
  ),
  story(
    {
      id: "frg-canon-01",
      org: "forgeline",
      title: "forge cache prune --older-than",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      f.ticket("FRG-500", "kofi", "09-03 10:00", "none", {
        title: "`forge cache prune --older-than <duration>`",
        text: "Local cache dir grows unbounded (one user at 41GB). Add prune with `--older-than 7d` and `--dry-run`. Use atime where available, mtime otherwise.",
        assignee: "kofi",
        priority: "Medium",
        labels: ["cli", "cache"],
      }),
      f.pr(2000, "kofi", "09-04 15:20", "id", {
        title: "cli: add `forge cache prune` (FRG-500)",
        body: "closes FRG-500\n\n```\n$ forge cache prune --older-than 14d --dry-run\nwould remove 1,284 entries (9.3 GiB)\n```\n\nfwiw atime is unreliable on macOS with noatime mounts so we fall back to mtime.",
        branch: "kofi/frg-500-cache-prune",
        files: 5,
        adds: 233,
        dels: 2,
        commits: 4,
        reviewers: ["jess"],
        labels: ["cli"],
      }),
      f.say(
        "dev",
        "kofi",
        "09-04 15:22",
        "id",
        "prune is up {{pr:2000}} — jess you know the cache layout best"
      ),
      f.review(
        2000,
        "jess",
        "09-04 18:10",
        "changes_requested",
        "two things:\n- entries are content-addressed and referenced from `index.db`, deleting the blob without removing the index row leaves dangling refs and the next build errors with `ENOENT .forge/cache/ab/abcd...`\n- prune should take the cache lock, otherwise a concurrent build can write while we delete"
      ),
      f.push(
        2000,
        "kofi",
        "09-07 09:44",
        "prune: remove index rows in same txn and hold cache lock",
        ["crates/cli/src/cache/prune.rs", "crates/cli/src/cache/index.rs"]
      ),
      f.review(2000, "jess", "09-07 17:01", "approved"),
      f.merge(2000, "kofi", "09-08 08:30"),
      f.move("FRG-500", "linear-github", "09-08 08:30", "Done"),
    ]
  ),
  story(
    {
      id: "frg-canon-02",
      org: "forgeline",
      title: "Configurable preview environment TTL",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      f.ticket("FRG-501", "ana", "09-16 16:30", "none", {
        title: "Preview env TTL configurable per project",
        text: "Harbor Labs wants previews to live 14d (they do long QA cycles). Currently hardcoded 72h in reaper.",
        assignee: "vik",
        priority: "High",
        labels: ["previews"],
      }),
      f.say(
        "dev",
        "vik",
        "09-17 05:12",
        "id",
        "FRG-501 q: ttl per project or per branch pattern? per project is easy, branch patterns need a new table",
        { key: "frg-canon-02-q" }
      ),
      f.reply(
        "frg-canon-02-q",
        "ana",
        "09-17 13:40",
        "none",
        "per project. keep it simple"
      ),
      f.reply("frg-canon-02-q", "vik", "09-17 13:44", "none", "k thx"),
      f.pr(2001, "vik", "09-18 06:30", "id", {
        title: "previews: per-project ttl (FRG-501)",
        body: "adds `preview_ttl_hours` to projects (default 72, max 720). reaper reads it. migration is additive.",
        branch: "vik/frg-501-preview-ttl",
        files: 7,
        adds: 140,
        dels: 18,
        commits: 2,
        reviewers: ["greg"],
      }),
      f.review(
        2001,
        "greg",
        "09-18 19:55",
        "approved",
        "As I mentioned when we built the reaper, it runs every 10 minutes and takes a row lock per project. With the per-project TTL that is still fine. Approving; consider an index on (expires_at) if the table grows."
      ),
      f.merge(2001, "vik", "09-19 04:10"),
      f.move("FRG-501", "linear-github", "09-19 04:10", "Done"),
      f.deploy([2001], "noah", "09-19 09:00"),
    ]
  ),
  story(
    {
      id: "frg-canon-03",
      org: "forgeline",
      title: "Lifecycle rule for remote cache bucket",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      f.ticket("OPS-40", "noah", "10-01 08:15", "none", {
        title:
          "S3 lifecycle rule for forge-remote-cache-prod (30d expire noncurrent)",
        text: "bucket is 38TB, 60% are noncurrent versions. add lifecycle + abort incomplete multipart after 2d",
        assignee: "noah",
        priority: "Medium",
        labels: ["infra", "cost"],
      }),
      f.pr(2002, "noah", "10-01 09:40", "id", {
        title: "OPS-40 terraform lifecycle for remote cache bucket",
        body: 'terraform plan output:\n```\n~ aws_s3_bucket_lifecycle_configuration.remote_cache\n  + rule { id = "expire-noncurrent" noncurrent_version_expiration { noncurrent_days = 30 } }\n  + rule { id = "abort-mpu" abort_incomplete_multipart_upload { days_after_initiation = 2 } }\n```',
        branch: "noah/ops-40-cache-lifecycle",
        files: 1,
        adds: 24,
        dels: 0,
        commits: 1,
        reviewers: ["greg"],
      }),
      f.say(
        "dev",
        "noah",
        "10-01 09:41",
        "paraphrase",
        "cache bucket lifecycle pr up, saves ~$1.9k/mo if my math is rigt"
      ),
      f.review(2002, "greg", "10-01 15:12", "approved"),
      f.merge(2002, "noah", "10-01 15:30"),
      f.move("OPS-40", "noah", "10-01 15:31", "Done"),
      f.comment(
        "OPS-40",
        "noah",
        "10-03 08:02",
        "vague",
        "applied, bucket size already down 4TB"
      ),
    ]
  ),
  story(
    {
      id: "frg-canon-04",
      org: "forgeline",
      title: "Cache hit ratio on usage page",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      f.ticket("FRG-502", "ana", "10-08 17:05", "none", {
        title: "Usage page: show cache hit ratio per day",
        text: "Customers keep asking 'is the cache working'. Simple bar chart of hit % per day for last 30d.",
        assignee: "ines",
        priority: "Medium",
        labels: ["web"],
      }),
      f.say(
        "dev",
        "ines",
        "10-09 09:20",
        "id",
        "for FRG-502 is there an endpoint that gives hits/misses per day already? :pray:",
        { key: "frg-canon-04-q" }
      ),
      f.reply(
        "frg-canon-04-q",
        "vik",
        "10-09 09:31",
        "paraphrase",
        "/v1/projects/:id/cache/stats?bucket=day returns hits, misses, bytes. undocumented but stable"
      ),
      f.reply(
        "frg-canon-04-q",
        "ines",
        "10-09 09:33",
        "none",
        "perfect ty!! :sparkles:"
      ),
      f.pr("web#600", "ines", "10-10 14:12", "id", {
        title: "Usage: cache hit ratio chart (FRG-502)",
        body: "Tiny thing: adds a 30 day bar chart under the minutes graph. Empty state when no builds.",
        branch: "ines/frg-502-hit-ratio",
        files: 4,
        adds: 132,
        dels: 3,
        commits: 3,
        reviewers: ["greg"],
      }),
      f.review(
        "web#600",
        "greg",
        "10-10 17:40",
        "approved",
        "Ratio should be hits / (hits + misses), not hits / builds — fixed in your second commit, I see. LGTM."
      ),
      f.merge("web#600", "ines", "10-11 08:02"),
      f.move("FRG-502", "linear-github", "10-11 08:02", "Done"),
    ]
  ),
  story(
    {
      id: "frg-canon-05",
      org: "forgeline",
      title: "Device code login for forge CLI",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit", "multi-pr"],
    },
    [
      f.ticket("FRG-503", "kofi", "10-20 11:00", "none", {
        title: "`forge login` via OAuth device code (for SSH / headless boxes)",
        text: "Today login opens a browser on localhost:7878 callback which doesn't work over ssh. Device flow: print code + URL, poll token endpoint.",
        assignee: "marta",
        priority: "Medium",
        labels: ["cli", "auth"],
      }),
      f.say(
        "dev",
        "marta",
        "10-21 10:15",
        "id",
        "started FRG-503 :) first time touching the auth code, kofi do we have a server endpoint for device codes or do i add it too?",
        { key: "frg-canon-05-q" }
      ),
      f.reply(
        "frg-canon-05-q",
        "kofi",
        "10-21 10:40",
        "none",
        "you add it. `server/src/auth/device.ts`, store codes in redis with 10 min ttl"
      ),
      f.pr(2003, "marta", "10-23 13:30", "id", {
        title: "server: device authorization endpoints (FRG-503)",
        body: "part 1 of FRG-503. POST /oauth/device/code and POST /oauth/token with grant_type device_code. ptal!",
        branch: "marta/frg-503-device-server",
        files: 5,
        adds: 190,
        dels: 0,
        commits: 5,
        reviewers: ["kofi"],
      }),
      f.review(
        2003,
        "kofi",
        "10-23 16:20",
        "approved",
        "slow_down response when polling faster than interval, otherwise good"
      ),
      f.merge(2003, "marta", "10-24 08:00"),
      f.pr(2004, "marta", "10-26 12:10", "id", {
        title: "cli: forge login --device (FRG-503)",
        body: "part 2. prints:\n```\nOpen https://forgeline.dev/activate and enter WDJB-MJHT\n```\npolls respecting `interval` and `slow_down`.",
        branch: "marta/frg-503-device-cli",
        files: 3,
        adds: 121,
        dels: 6,
        commits: 2,
        reviewers: ["kofi"],
      }),
      f.review(2004, "kofi", "10-26 15:00", "approved"),
      f.merge(2004, "marta", "10-26 15:05"),
      f.move("FRG-503", "linear-github", "10-26 15:05", "Done"),
      f.reply(
        "frg-canon-05-q",
        "marta",
        "10-26 15:08",
        "vague",
        "both halves merged! thanks for the help everyone"
      ),
    ]
  ),
  story(
    {
      id: "frg-canon-06",
      org: "forgeline",
      title: "Document FORGE_TOKEN scopes",
      family: "canonical",
      explicitness: "id",
      hardness: ["explicit"],
    },
    [
      f.ticket("FRG-504", "hana", "11-09 10:45", "none", {
        title: "Docs: FORGE_TOKEN scopes table",
        text: "Forum thread 'which scopes does CI need' has 30 replies. Add a table: cache:read, cache:write, previews:deploy, org:admin, with the minimum for CI.",
        assignee: "hana",
        priority: "Low",
        labels: ["docs"],
      }),
      f.pr("web#601", "hana", "11-10 09:30", "id", {
        title: "docs: token scopes reference (FRG-504)",
        body: "Adds /docs/reference/tokens with the scopes table and a 'minimum for CI' callout. Wording reviewed with Kofi.",
        branch: "hana/frg-504-token-scopes",
        files: 2,
        adds: 88,
        dels: 4,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review(
        "web#601",
        "kofi",
        "11-10 11:02",
        "approved",
        "`previews:deploy` also implies `cache:read` server side, worth a footnote"
      ),
      f.push(
        "web#601",
        "hana",
        "11-10 11:30",
        "footnote on implied cache:read",
        ["content/docs/reference/tokens.mdx"]
      ),
      f.merge("web#601", "hana", "11-10 11:45"),
      f.move("FRG-504", "linear-github", "11-10 11:45", "Done"),
      f.say(
        "dev",
        "hana",
        "11-10 11:50",
        "paraphrase",
        "token scopes page is live, I replied on the forum thread with the link"
      ),
    ]
  ),
];
