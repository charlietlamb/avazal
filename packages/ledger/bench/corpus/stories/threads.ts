import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const threads = [
  story(
    {
      id: "pay-vague-01",
      org: "tallyrail",
      title: "Flaky payouts e2e test",
      family: "vague-replies",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply"],
    },
    [
      t.say(
        "eng",
        "tomas",
        "09-04 09:12",
        "paraphrase",
        "can someone look at the flaky test in payouts.e2e? fails like 1 in 5 on main, `expected status 'paid' received 'in_transit'`",
        { key: "pay-vague-01-root" }
      ),
      t.reply(
        "pay-vague-01-root",
        "oscar",
        "09-04 09:30",
        "vague",
        "I can take it! it's probably a race with the webhook simulator"
      ),
      t.pr(960, "oscar", "09-04 15:02", "paraphrase", {
        title:
          "Stabilize payouts e2e: wait for payout.paid event before asserting",
        body: "The test asserted right after advancing the clock but the simulator delivers `payout.paid` async. Now polls the event log with a 5s timeout. Ran it 50x locally, 0 failures.",
        branch: "oscar/stabilize-payouts-e2e",
        files: 1,
        adds: 19,
        dels: 4,
        commits: 1,
        reviewers: ["tomas"],
      }),
      t.reply(
        "pay-vague-01-root",
        "oscar",
        "09-04 15:03",
        "vague",
        "should be less flaky now, pr is up"
      ),
      t.review(960, "tomas", "09-04 15:40", "approved", "🙌"),
      t.reply(
        "pay-vague-01-root",
        "tomas",
        "09-04 15:41",
        "vague",
        "lgtm, shipping"
      ),
      t.merge(960, "tomas", "09-04 15:42"),
      t.reply("pay-vague-01-root", "oscar", "09-04 15:43", "none", "ok merged"),
    ]
  ),
  story(
    {
      id: "pay-vague-02",
      org: "tallyrail",
      title: "Ledger CSV export times out for large accounts",
      family: "vague-replies",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply", "long-gap"],
    },
    [
      t.ticket("PAY-360", "priya", "09-21 18:02", "none", {
        title: "Ledger export times out for accounts with >200k entries",
        text: "Kettle & Co can't export September. Request dies at 30s.",
        assignee: "raj",
        priority: "High",
        labels: ["exports"],
      }),
      t.pr(961, "raj", "09-25 12:40", "paraphrase", {
        title: "Stream ledger exports with a server-side cursor",
        body: "Replaces the single `SELECT ... ORDER BY created_at` with `DECLARE CURSOR` + 5k row batches written straight to the response. Memory flat at ~60MB for a 1.2M row account (was OOM at ~800k). Export > 50k rows now goes through the async job + email link.",
        branch: "raj/streamed-ledger-export",
        files: 7,
        adds: 280,
        dels: 96,
        commits: 6,
        reviewers: ["ben"],
      }),
      t.review(
        961,
        "ben",
        "09-30 05:40",
        "commented",
        "nit: batch size const should live in config. bigger q: do we hold a txn open for the whole stream? that blocks vacuum on a busy table"
      ),
      t.remark(
        961,
        "raj",
        "09-30 09:10",
        "none",
        "Yes, the cursor needs the txn. For the 1.2M account it's ~40s. The async path uses a read replica so the primary is untouched for the big ones."
      ),
      t.say(
        "eng",
        "ben",
        "10-01 04:30",
        "vague",
        "@raj the export pr, anything blocking?",
        { key: "pay-vague-02-q" }
      ),
      t.reply(
        "pay-vague-02-q",
        "raj",
        "10-01 09:05",
        "vague",
        "nope, shipping that one after lunch"
      ),
      t.review(961, "ben", "10-01 09:30", "approved"),
      t.merge(961, "raj", "10-01 13:20"),
      t.move("PAY-360", "raj", "10-01 13:25", "Done"),
    ]
  ),
  story(
    {
      id: "pay-topic-01a",
      org: "tallyrail",
      title: "Staging webhook delivery delayed",
      family: "topic-switch",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "topic-switch"],
    },
    [
      t.say(
        "eng",
        "mia",
        "10-05 10:02",
        "paraphrase",
        "anyone know why staging webhooks are 5-10 min late? testing the refund flow and it's painful",
        { key: "pay-topic-01-root" }
      ),
      t.reply(
        "pay-topic-01-root",
        "sam",
        "10-05 10:14",
        "paraphrase",
        "staging webhook worker is 1 replica and it's chewing through a backlog of 38k events from someone's load test lol"
      ),
      t.reply(
        "pay-topic-01-root",
        "sam",
        "10-05 10:15",
        "none",
        "i'll bump it and purge the load test endpoint"
      ),
      t.pr(962, "sam", "10-05 10:40", "paraphrase", {
        title: "staging: 3 webhook worker replicas, cap per-endpoint backlog",
        body: "Staging only. Also drops deliveries older than 1h for endpoints flagged `load_test=true`.",
        branch: "sam/staging-webhook-workers",
        files: 2,
        adds: 14,
        dels: 2,
        commits: 1,
      }),
      t.merge(962, "sam", "10-05 10:45"),
      t.reply(
        "pay-topic-01-root",
        "sam",
        "10-05 11:02",
        "vague",
        "backlog cleared, should be near realtime again"
      ),
    ]
  ),
  story(
    {
      id: "pay-topic-01b",
      org: "tallyrail",
      title: "Sandbox payout simulator delay option",
      family: "topic-switch",
      explicitness: "paraphrase",
      hardness: ["topic-switch", "paraphrase-only"],
    },
    [
      t.reply(
        "pay-topic-01-root",
        "lena",
        "10-05 11:10",
        "paraphrase",
        "unrelated but while ur all here, the sandbox payout simulator flips to paid instantly. merchants keep asking for a way to test the in_transit state. could we add a `simulate_delay` param?"
      ),
      t.reply(
        "pay-topic-01-root",
        "mia",
        "10-05 11:18",
        "vague",
        "yes pls. ticket it"
      ),
      t.ticket("PAY-361", "lena", "10-05 11:25", "paraphrase", {
        title: "Sandbox: optional delay before payout moves to paid",
        text: "`POST /v1/test_helpers/payouts/:id/advance` with `{ delay_seconds }`, max 3600. Stays in_transit until then.",
        assignee: "lena",
        priority: "Low",
        labels: ["sandbox"],
      }),
      t.pr(963, "lena", "10-12 14:50", "id", {
        title: "test helpers: delay_seconds on payout advance (PAY-361)",
        body: "schedules the transition via the delayed jobs queue. sandbox only, 400 on live keys",
        branch: "lena/sandbox-payout-delay",
        files: 4,
        adds: 73,
        dels: 2,
        commits: 2,
        reviewers: ["raj"],
      }),
      t.review(963, "raj", "10-12 16:00", "approved"),
      t.merge(963, "lena", "10-12 16:10"),
      t.move("PAY-361", "linear-github", "10-12 16:10", "Done"),
    ]
  ),
  story(
    {
      id: "pay-late-01",
      org: "tallyrail",
      title: "Failed payouts section in export",
      family: "late-answer",
      explicitness: "id",
      hardness: ["long-gap"],
    },
    [
      t.ticket("DASH-130", "fatima", "09-29 12:00", "none", {
        title: "Payouts export: include all statuses",
        text: "Users export to reconcile and are confused when totals don't match the list view.",
        assignee: "yuki",
        priority: "Medium",
        labels: ["dashboard", "exports"],
      }),
      t.say(
        "eng",
        "yuki",
        "10-01 01:30",
        "id",
        "Question on DASH-130:\n1. should failed payouts be in the same sheet as paid ones?\n2. should the total row include them?\n@fatima",
        { key: "pay-late-01-q" }
      ),
      t.reply(
        "pay-late-01-q",
        "fatima",
        "10-05 09:12",
        "vague",
        "Sorry, missed this! 1) Separate section at the bottom, titled 'Failed'. 2) No, total is paid + in transit only."
      ),
      t.reply(
        "pay-late-01-q",
        "yuki",
        "10-06 00:40",
        "none",
        "Thank you, clear."
      ),
      t.pr("dash#430", "yuki", "10-07 02:15", "id", {
        title: "DASH-130 export all payout statuses, failed in own section",
        body: "1. paid/in transit/pending in main table\n2. failed in a separate section below\n3. totals exclude failed",
        branch: "yuki/dash-130-export-statuses",
        files: 3,
        adds: 88,
        dels: 20,
        commits: 2,
        reviewers: ["tomas"],
      }),
      t.review("dash#430", "tomas", "10-07 08:30", "approved"),
      t.merge("dash#430", "tomas", "10-07 08:31"),
      t.move("DASH-130", "linear-github", "10-07 08:31", "Done"),
    ]
  ),
  story(
    {
      id: "pay-late-02",
      org: "tallyrail",
      title: "Payout schedule setting in dashboard",
      family: "late-answer",
      explicitness: "paraphrase",
      hardness: ["long-gap", "cross-channel", "no-ticket-ref"],
    },
    [
      t.say(
        "support",
        "dan",
        "09-12 14:00",
        "paraphrase",
        "Can merchants switch their payout schedule from weekly to daily themselves, or do we have to do it for them? Nimbus Rentals is asking.",
        { key: "pay-late-02-q" }
      ),
      t.reply(
        "pay-late-02-q",
        "raj",
        "09-19 10:20",
        "paraphrase",
        "sorry dan, only just saw this. not from the dashboard. it's `PATCH /v1/accounts/:id { payout_schedule: { interval: 'daily' } }` via api. we should really expose it in settings"
      ),
      t.reply(
        "pay-late-02-q",
        "dan",
        "09-19 10:31",
        "none",
        "Thanks! I'll send them the API call for now."
      ),
      t.ticket("DASH-131", "fatima", "09-22 09:40", "paraphrase", {
        title: "Settings: payout schedule (daily / weekly / monthly)",
        text: "Support gets asked this weekly. Radio group + weekday/monthday picker. API already supports it.",
        assignee: "tomas",
        priority: "Medium",
        labels: ["dashboard", "settings"],
      }),
      t.pr("dash#431", "tomas", "10-02 11:00", "paraphrase", {
        title: "payout schedule settings 📅",
        body: "radio group + day picker, calls PATCH accounts. optimistic update with rollback",
        branch: "tomas/payout-schedule-settings",
        files: 4,
        adds: 147,
        dels: 3,
        commits: 3,
        reviewers: ["fatima", "yuki"],
      }),
      t.review("dash#431", "yuki", "10-03 01:00", "approved"),
      t.merge("dash#431", "tomas", "10-03 08:15"),
      t.move("DASH-131", "tomas", "10-03 08:20", "Done"),
      t.reply(
        "pay-late-02-q",
        "tomas",
        "10-03 08:22",
        "vague",
        "@dan this is self-serve now btw, settings → payouts"
      ),
    ]
  ),
  story(
    {
      id: "pay-vague-03",
      org: "tallyrail",
      title: "Release payout holds for verified accounts",
      family: "vague-replies",
      explicitness: "id",
      hardness: ["vague-reply", "typos"],
    },
    [
      t.ticket("PAY-362", "mia", "10-19 09:00", "none", {
        title: "Auto-release payout holds after 7 days for verified accounts",
        text: "New accounts get a 7d hold. Once KYC is verified we still keep it until ops releases manually. Automate.",
        assignee: "lena",
        priority: "Medium",
        labels: ["payouts", "risk"],
      }),
      t.pr(964, "lena", "10-21 16:30", "id", {
        title: "auto release holds for verified accts",
        body: "closes PAY-362. nightly job, releases holds older than 7d where kyc_status=verified and no open disputes",
        branch: "lena/auto-release-holds",
        files: 3,
        adds: 92,
        dels: 0,
        commits: 2,
        reviewers: ["mia"],
      }),
      t.say(
        "eng",
        "lena",
        "10-21 16:32",
        "vague",
        "can i get a 👀 on the hold release one, want it in before the weekend"
      ),
      t.review(
        964,
        "mia",
        "10-22 08:20",
        "approved",
        "lgtm. log every release with account id pls, risk will ask"
      ),
      t.say("eng", "mia", "10-22 08:21", "vague", "approved lena's, ship it"),
      t.merge(964, "lena", "10-22 09:00"),
      t.move("PAY-362", "linear-github", "10-22 09:00", "Done"),
    ]
  ),
  story(
    {
      id: "frg-vague-01",
      org: "forgeline",
      title: "403 on remote cache uploads for some orgs",
      family: "vague-replies",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply"],
    },
    [
      f.say(
        "dev",
        "jess",
        "09-15 16:20",
        "paraphrase",
        "remote cache uploads are failing with 403 for some orgs since this morning. downloads are fine. it seems to be only orgs created after sept 1? still digging but if anyone touched presigned url generation lately pls shout",
        { key: "frg-vague-01-root" }
      ),
      f.reply(
        "frg-vague-01-root",
        "vik",
        "09-15 16:28",
        "vague",
        "me. the key rotation pr. new orgs get v2 signing keys and i only updated the GET path iirc"
      ),
      f.reply("frg-vague-01-root", "vik", "09-15 16:29", "none", "on it"),
      f.pr(2060, "vik", "09-15 17:05", "paraphrase", {
        title: "presign PUT with org signing key version",
        body: "PUT presigner ignored key_version, always used v1. GET was fixed in the rotation pr, PUT wasn't.",
        branch: "vik/presign-put-keyversion",
        files: 2,
        adds: 15,
        dels: 6,
        commits: 1,
        reviewers: ["jess"],
      }),
      f.review(2060, "jess", "09-15 17:10", "approved"),
      f.merge(2060, "vik", "09-15 17:12"),
      f.deploy([2060], "github-actions[bot]", "09-15 17:30"),
      f.reply(
        "frg-vague-01-root",
        "vik",
        "09-15 17:32",
        "vague",
        "it's fixed now"
      ),
      f.reply(
        "frg-vague-01-root",
        "jess",
        "09-15 17:40",
        "none",
        "confirmed, 0 403s in the last 5 min 🙏"
      ),
    ]
  ),
  story(
    {
      id: "frg-topic-01a",
      org: "forgeline",
      title: "Contributing docs: running server with cache emulator",
      family: "topic-switch",
      explicitness: "paraphrase",
      hardness: ["topic-switch", "no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "marta",
        "10-02 10:05",
        "paraphrase",
        "how do i run the server locally against the cache emulator? the readme mentions `make emu` but that target doesn't exist anymore",
        { key: "frg-topic-01-root" }
      ),
      f.reply(
        "frg-topic-01-root",
        "kofi",
        "10-02 10:20",
        "paraphrase",
        "`docker compose up minio` then `FORGE_CACHE_URL=http://localhost:9000 cargo run -p server`. the make target went away with the compose switch"
      ),
      f.reply(
        "frg-topic-01-root",
        "marta",
        "10-02 10:22",
        "vague",
        "ahh thanks! i'll update the readme"
      ),
      f.pr("web#630", "marta", "10-02 14:30", "paraphrase", {
        title: "contributing: local server + cache emulator setup",
        body: "removes `make emu`, documents docker compose + FORGE_CACHE_URL. ptal",
        branch: "marta/contributing-emulator",
        files: 1,
        adds: 21,
        dels: 9,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review("web#630", "kofi", "10-02 15:00", "approved"),
      f.merge("web#630", "marta", "10-02 15:05"),
    ]
  ),
  story(
    {
      id: "frg-topic-01b",
      org: "forgeline",
      title: "Cache emulator multipart support",
      family: "topic-switch",
      explicitness: "paraphrase",
      hardness: ["topic-switch", "no-ticket-ref"],
    },
    [
      f.reply(
        "frg-topic-01-root",
        "greg",
        "10-02 11:40",
        "paraphrase",
        "Speaking of the emulator: minio is fine, but our in-process fake used by the integration tests doesn't implement multipart uploads, which is why the >100MB artifact tests are skipped. I'll fix that this week."
      ),
      f.pr(2061, "greg", "10-06 21:10", "paraphrase", {
        title: "test fake: implement S3 multipart upload",
        body: "CreateMultipartUpload / UploadPart / CompleteMultipartUpload / Abort, in memory. Un-skips the large artifact tests (4 of them). As I noted in Slack, these had been skipped since the original cache PR in February.",
        branch: "gholt/fake-s3-multipart",
        files: 3,
        adds: 210,
        dels: 8,
        commits: 3,
        reviewers: ["jess"],
      }),
      f.review(
        2061,
        "jess",
        "10-07 10:00",
        "approved",
        "omg the skipped tests. thank you"
      ),
      f.merge(2061, "greg", "10-07 14:00"),
    ]
  ),
  story(
    {
      id: "frg-late-01",
      org: "forgeline",
      title: "pnpm catalog support",
      family: "late-answer",
      explicitness: "id",
      hardness: ["long-gap", "customer"],
    },
    [
      f.say(
        "help",
        "leo",
        "10-02 18:10",
        "paraphrase",
        "does forge understand pnpm workspace catalogs (`catalog:` versions in package.json)? Harbor Labs says their dependency graph looks wrong since they adopted them",
        { key: "frg-late-01-q" }
      ),
      f.reply(
        "frg-late-01-q",
        "kofi",
        "10-09 09:15",
        "id",
        "sorry leo, missed this. no, we parse `catalog:` as a literal version so the lockfile hash ignores catalog changes. filed FRG-560"
      ),
      f.ticket("FRG-560", "kofi", "10-09 09:14", "paraphrase", {
        title:
          "Resolve pnpm `catalog:` versions when building dependency graph",
        text: "Read `catalog` / `catalogs` from pnpm-workspace.yaml and substitute before hashing. Customer: Harbor Labs.",
        assignee: "kofi",
        priority: "Medium",
        labels: ["cli", "pnpm"],
      }),
      f.pr(2062, "kofi", "10-22 13:00", "id", {
        title: "pnpm: resolve catalog: protocol (FRG-560)",
        body: "Default + named catalogs. Changing a catalog entry now invalidates tasks of packages using it.",
        branch: "kofi/frg-560-pnpm-catalogs",
        files: 4,
        adds: 120,
        dels: 10,
        commits: 2,
        reviewers: ["jess"],
      }),
      f.review(2062, "jess", "10-22 18:30", "approved"),
      f.merge(2062, "kofi", "10-23 08:40"),
      f.move("FRG-560", "linear-github", "10-23 08:40", "Done"),
      f.reply(
        "frg-late-01-q",
        "leo",
        "10-23 15:00",
        "vague",
        "let Harbor know it's in the next release"
      ),
    ]
  ),
  story(
    {
      id: "frg-vague-02",
      org: "forgeline",
      title: "Docs search index wiped by crawler",
      family: "vague-replies",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply"],
    },
    [
      f.say(
        "dev",
        "ines",
        "10-27 11:05",
        "none",
        "anyone else getting zero results in the docs search? even 'install' returns nothing",
        { key: "frg-vague-02-root" }
      ),
      f.reply(
        "frg-vague-02-root",
        "hana",
        "10-27 11:30",
        "paraphrase",
        "Yes, my fault. The Algolia crawler config change on Friday made partial crawls replace the index instead of merging. The overnight crawl only hit /blog."
      ),
      f.pr("web#631", "hana", "10-27 12:10", "paraphrase", {
        title:
          "algolia: use replica swap so partial crawls never clear the index",
        branch: "hana/algolia-safe-reindex",
        files: 1,
        adds: 11,
        dels: 3,
        commits: 1,
        reviewers: ["ines"],
      }),
      f.review("web#631", "ines", "10-27 12:15", "approved"),
      f.merge("web#631", "hana", "10-27 12:20"),
      f.reply(
        "frg-vague-02-root",
        "hana",
        "10-27 12:50",
        "vague",
        "Re-crawled, should be back."
      ),
      f.reply("frg-vague-02-root", "ines", "10-27 12:52", "none", "works 🎉"),
    ]
  ),
  story(
    {
      id: "frg-vague-03",
      org: "forgeline",
      title: "Azure AD SAML assertions without signed response",
      family: "vague-replies",
      explicitness: "vague",
      hardness: ["vague-reply", "customer", "no-ticket-ref"],
    },
    [
      f.ticket("FRG-561", "ana", "11-12 14:00", "none", {
        title: "SSO: Pendant's Azure AD login fails with 'response not signed'",
        text: "Azure signs the assertion but not the response by default. We require both.",
        assignee: "vik",
        priority: "Urgent",
        labels: ["sso", "customer"],
      }),
      f.pr(2063, "vik", "11-13 05:20", "paraphrase", {
        title: "saml: accept signed assertion when response is unsigned",
        body: "still require at least one of response/assertion signed. test fixtures from an azure tenant",
        branch: "vik/saml-assertion-only",
        files: 3,
        adds: 61,
        dels: 12,
        commits: 1,
        reviewers: ["greg"],
      }),
      f.say("dev", "ana", "11-13 15:00", "vague", "status on the sso thing?", {
        key: "frg-vague-03-q",
      }),
      f.reply(
        "frg-vague-03-q",
        "vik",
        "11-13 15:05",
        "vague",
        "pr's up, waiting on greg"
      ),
      f.reply(
        "frg-vague-03-q",
        "greg",
        "11-13 15:40",
        "none",
        "Looking tonight."
      ),
      f.review(
        2063,
        "greg",
        "11-14 02:10",
        "approved",
        "Checked we still reject when neither is signed and when the assertion signature covers a different element (XSW). Good."
      ),
      f.merge(2063, "vik", "11-14 05:00"),
      f.move("FRG-561", "vik", "11-14 05:02", "Done"),
      f.reply(
        "frg-vague-03-q",
        "vik",
        "11-14 05:03",
        "vague",
        "merged, deploying w the 10am train"
      ),
    ]
  ),
];
