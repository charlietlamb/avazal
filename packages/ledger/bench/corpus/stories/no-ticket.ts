import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const noTicket = [
  story(
    {
      id: "pay-noticket-01",
      org: "tallyrail",
      title: "FX conversion rounding moved to settlement",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "paraphrase-only", "typos"],
    },
    [
      t.ticket("PAY-320", "raj", "09-05 10:12", "none", {
        title: "Round FX conversions at settlement instead of at quote time",
        text: "We round to minor units when we create the quote, then again when we settle. On JPY->EUR this drifts by 1 cent on ~0.4% of payouts. Round once, at settlement, with banker's rounding.",
        assignee: "lena",
        priority: "Medium",
        labels: ["fx", "payouts"],
      }),
      t.pr(920, "lena", "09-11 13:48", "paraphrase", {
        title: "settle fx with half-even rounding, keep quote unrounded",
        body: "quote now stores the rate + unrounded amount as a decimal string. settlement does the one rounding step (half even). backfill not needed, only affects new quotes",
        branch: "lena/fx-settlement-rounding",
        files: 6,
        adds: 97,
        dels: 41,
        commits: 2,
        reviewers: ["raj"],
        labels: ["fx"],
      }),
      t.say(
        "eng",
        "lena",
        "09-11 13:50",
        "vague",
        "pushed the thing for the jpy cents drift, raj can u look when u have a sec"
      ),
      t.review(
        920,
        "raj",
        "09-11 16:05",
        "changes_requested",
        "decimal.js `ROUND_HALF_EVEN` is 6 not 4, check the constant. otherwise this is the right shape"
      ),
      t.push(
        920,
        "lena",
        "09-11 16:30",
        "use ROUND_HALF_EVEN constant not magic number",
        ["src/fx/settle.ts"]
      ),
      t.review(920, "raj", "09-11 17:00", "approved"),
      t.merge(920, "lena", "09-12 08:10"),
      t.move("PAY-320", "raj", "09-15 09:00", "Done"),
    ]
  ),
  story(
    {
      id: "pay-noticket-02",
      org: "tallyrail",
      title: "Disputes page empty state",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "no-slack"],
    },
    [
      t.ticket("DASH-110", "fatima", "09-22 11:30", "none", {
        title: "Disputes: empty state when account has never had a dispute",
        text: "Right now it's a blank table with headers. Use the illustration from the design kit + one line: 'No disputes yet. When a customer disputes a payment it shows up here.'",
        assignee: "tomas",
        priority: "Low",
        labels: ["dashboard", "design"],
      }),
      t.pr("dash#410", "tomas", "09-24 15:10", "paraphrase", {
        title: "disputes empty state ✨",
        body: "illustration + copy from figma",
        branch: "tomas/disputes-empty",
        files: 2,
        adds: 41,
        dels: 2,
        commits: 1,
        reviewers: ["fatima"],
      }),
      t.review("dash#410", "fatima", "09-24 16:22", "approved", "Perfect"),
      t.merge("dash#410", "tomas", "09-24 16:25"),
      t.move("DASH-110", "tomas", "09-29 10:02", "Done"),
    ]
  ),
  story(
    {
      id: "pay-noticket-03",
      org: "tallyrail",
      title: "Statement descriptor length 22",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "long-gap"],
    },
    [
      t.ticket("PAY-321", "dan", "10-02 14:40", "none", {
        title: "Statement descriptor cut off at 18 characters",
        text: "Nimbus Rentals says their customers' bank statements show 'NIMBUS RENTALS LIS' instead of 'NIMBUS RENTALS LISBON'. They are disputing charges because they don't recognise them.",
        priority: "Medium",
        labels: ["support"],
      }),
      t.assign("PAY-321", "mia", "10-03 09:10", "raj"),
      t.pr(921, "oscar", "10-08 09:12", "paraphrase", {
        title: "Allow 22 char statement descriptors for card networks",
        body: "Visa/MC allow 22. We had 18 from an old ACH rule. ACH stays 16 via its own validator. Sorry, I didn't find a ticket for this, found it while reading the validator code",
        branch: "fix/descriptor-len",
        files: 3,
        adds: 22,
        dels: 8,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(921, "raj", "10-08 11:50", "approved", "good catch"),
      t.merge(921, "oscar", "10-08 12:00"),
      t.comment(
        "PAY-321",
        "mia",
        "10-20 10:31",
        "vague",
        "i think oscar fixed this a while ago? 22 chars now"
      ),
      t.move("PAY-321", "mia", "10-20 10:31", "Done"),
    ]
  ),
  story(
    {
      id: "pay-noticket-04",
      org: "tallyrail",
      title: "Reconciliation job on its own queue",
      family: "relative-ref",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "relative-ref"],
    },
    [
      t.pr(922, "mia", "10-28 17:15", "none", {
        title: "Move reconciliation to a dedicated BullMQ queue",
        body: "Recon shares the `default` queue with webhook delivery. At month-end it runs for ~40 min and webhook latency spikes. Separate queue + concurrency 2.",
        branch: "mia/recon-queue",
        files: 5,
        adds: 64,
        dels: 21,
        commits: 1,
        reviewers: ["ben", "sam"],
      }),
      t.say(
        "eng",
        "ben",
        "10-29 06:02",
        "vague",
        "the one mia opened yesterday — safe to merge before month-end close or wait till nov 2?",
        { key: "pay-noticket-04-q" }
      ),
      t.reply(
        "pay-noticket-04-q",
        "sam",
        "10-29 13:20",
        "none",
        "id rather have it before. last month webhooks were 9 min behind on the 31st"
      ),
      t.reply(
        "pay-noticket-04-q",
        "mia",
        "10-29 13:25",
        "none",
        "agree, merging after lunch"
      ),
      t.review(922, "sam", "10-29 13:30", "approved"),
      t.merge(922, "mia", "10-29 14:40"),
      t.deploy([922], "github-actions[bot]", "10-29 15:02"),
    ]
  ),
  story(
    {
      id: "pay-noticket-05",
      org: "tallyrail",
      title: "Safari date range picker off by one",
      family: "relative-ref",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "relative-ref"],
    },
    [
      t.ticket("DASH-111", "fatima", "11-11 10:00", "none", {
        title: "Date range picker selects the previous day on Safari",
        text: "Pick Nov 1 – Nov 7, Safari shows Oct 31 – Nov 6. Chrome fine. Probably `new Date('2026-11-01')` parsing as UTC.",
        assignee: "yuki",
        priority: "High",
        labels: ["dashboard", "bug"],
      }),
      t.pr("dash#411", "yuki", "11-12 00:40", "paraphrase", {
        title: "Parse picker dates as local calendar dates",
        body: "1. replace `new Date(str)` with `parseISO` + `startOfDay`\n2. add a test with TZ=America/Los_Angeles",
        branch: "yuki/picker-local-dates",
        files: 2,
        adds: 30,
        dels: 6,
        commits: 1,
        reviewers: ["tomas"],
      }),
      t.review("dash#411", "tomas", "11-12 08:10", "approved"),
      t.merge("dash#411", "tomas", "11-12 08:12"),
      t.deploy(["dash#411"], "github-actions[bot]", "11-12 08:30", {
        env: "staging",
      }),
      t.say(
        "eng",
        "fatima",
        "11-12 10:15",
        "vague",
        "is yuki's fix from last night on staging? want to recheck in safari before I close it"
      ),
      t.say(
        "eng",
        "tomas",
        "11-12 10:17",
        "vague",
        "yep staging has it since 8:30"
      ),
      t.move("DASH-111", "fatima", "11-12 10:40", "Done"),
    ]
  ),
  story(
    {
      id: "frg-noticket-01",
      org: "forgeline",
      title: "Respect .forgeignore when hashing task inputs",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "branch-only"],
    },
    [
      f.ticket("FRG-520", "jess", "09-09 18:20", "none", {
        title: "Task input hash includes files listed in .forgeignore",
        text: "Repro: add `coverage/` to .forgeignore, run tests twice → second run is a cache miss because coverage/lcov.info changed. Hasher walks the tree with only .gitignore rules.",
        assignee: "kofi",
        priority: "High",
        labels: ["cache", "bug"],
      }),
      f.pr(2020, "kofi", "09-10 11:05", "paraphrase", {
        title: "hash: honour .forgeignore when computing task inputs",
        body: "Walker now stacks .gitignore and .forgeignore matchers. Added fixture repo `tests/fixtures/ignored-coverage`.",
        branch: "kofi/forgeignore-hash",
        files: 4,
        adds: 87,
        dels: 12,
        commits: 2,
        reviewers: ["jess"],
      }),
      f.review(
        2020,
        "jess",
        "09-10 16:40",
        "approved",
        "yes!! this was so annoying. one thought: negations (`!coverage/keep.txt`) — the ignore crate handles them but we should have a test"
      ),
      f.push(
        2020,
        "kofi",
        "09-11 09:00",
        "test negated patterns in .forgeignore",
        ["crates/cli/tests/hash_ignore.rs"]
      ),
      f.merge(2020, "kofi", "09-11 09:15"),
      f.move("FRG-520", "kofi", "09-11 09:20", "Done"),
    ]
  ),
  story(
    {
      id: "frg-noticket-02",
      org: "forgeline",
      title: "Postgres connection storms during deploy",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "typos"],
    },
    [
      f.ticket("OPS-50", "greg", "09-23 15:00", "none", {
        title: "API pods exhaust Postgres connections during rolling deploy",
        text: "During the 14:10 deploy we hit `FATAL: sorry, too many clients already` for ~90s. Each pod opens a pool of 20, new pods come up before old ones drain. RDS max_connections is 400.",
        assignee: "noah",
        priority: "Urgent",
        labels: ["infra", "incident"],
      }),
      f.say(
        "dev",
        "noah",
        "09-24 09:10",
        "paraphrase",
        "im going with pgbouncer in transaction mode instead of shrinking pools, pr in a bit"
      ),
      f.pr(2021, "noah", "09-24 11:30", "paraphrase", {
        title: "pgbouncer sidecar for api",
        body: "transaction pooling, default_pool_size 30. prisma needs `?pgbouncer=true` so i set that in the env. tested on staging w 3 deploys in a row no errors",
        branch: "noah/pgbouncer",
        files: 4,
        adds: 71,
        dels: 3,
        commits: 3,
        reviewers: ["greg"],
      }),
      f.review(
        2021,
        "greg",
        "09-24 14:00",
        "approved",
        "Prepared statements are the usual trap with transaction pooling; the pgbouncer=true flag disables them on the Prisma side, so we're fine. Approved."
      ),
      f.merge(2021, "noah", "09-24 14:20"),
      f.deploy([2021], "noah", "09-24 14:45"),
      f.say(
        "dev",
        "noah",
        "09-24 15:10",
        "vague",
        "deployed twice since, no too many clients. closing it"
      ),
      f.move("OPS-50", "noah", "09-24 15:11", "Done"),
    ]
  ),
  story(
    {
      id: "frg-noticket-03",
      org: "forgeline",
      title: "forge why: explain cache misses",
      family: "pr-no-ticket",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "paraphrase-only"],
    },
    [
      f.ticket("FRG-521", "ana", "10-05 12:00", "none", {
        title: "Show users which input caused a cache miss",
        text: "Top support question. Even a list of changed input files would help.",
        priority: "High",
        labels: ["cache", "cli"],
      }),
      f.pr(2022, "jess", "10-12 20:30", "paraphrase", {
        title:
          "`forge why <task>`: diff the input manifest against the last hit",
        body: "Okay so this ended up bigger than planned:\n\n- every cache write now also stores the input manifest (paths + hashes, ~4KB gzipped)\n- `forge why build` loads the manifest for the most recent hit on this branch and diffs it\n- output groups by: files changed, env vars changed, dependency task changed\n\n```\n$ forge why build\nmiss because 2 inputs changed since a1f9c3 (main, 3h ago):\n  M src/lib/date.ts\n  env NODE_ENV: production -> development\n```\n\nThe manifest storage is behind `cache.store_manifests` (default on). Open to bikeshedding the name.",
        branch: "jess/forge-why",
        files: 11,
        adds: 640,
        dels: 35,
        commits: 9,
        reviewers: ["kofi", "greg"],
      }),
      f.assign("FRG-521", "ana", "10-06 09:00", "jess"),
      f.comment(
        "FRG-521",
        "ana",
        "10-13 08:15",
        "vague",
        "is this what jess's new command does? if so link it pls"
      ),
      f.review(
        2022,
        "kofi",
        "10-13 10:20",
        "commented",
        "`forge why` reads nicely. can we print 'no previous hit on this branch, comparing to main' when falling back"
      ),
      f.review(
        2022,
        "greg",
        "10-14 18:00",
        "approved",
        "This is the feature we've talked about since the first customer call. The manifest format should get a version byte though."
      ),
      f.push(
        2022,
        "jess",
        "10-15 17:12",
        "manifest v1 header byte + fallback message",
        ["crates/cli/src/why.rs", "crates/cache/src/manifest.rs"]
      ),
      f.merge(2022, "jess", "10-15 17:30"),
      f.move("FRG-521", "ana", "10-16 09:00", "Done"),
    ]
  ),
  story(
    {
      id: "frg-noticket-04",
      org: "forgeline",
      title: "Seat count shown next to plan on billing page",
      family: "relative-ref",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "relative-ref"],
    },
    [
      f.pr("web#610", "ines", "11-03 10:30", "none", {
        title: "Billing: seats used / included next to plan name",
        body: "Shows `7 / 10 seats` with a link to members. :sparkles:",
        branch: "ines/billing-seats",
        files: 3,
        adds: 52,
        dels: 4,
        commits: 1,
        reviewers: ["vik"],
      }),
      f.review(
        "web#610",
        "vik",
        "11-03 12:00",
        "approved",
        "lgtm, seats endpoint is cached 60s fyi"
      ),
      f.merge("web#610", "ines", "11-04 09:10"),
      f.say(
        "dev",
        "ana",
        "11-05 15:22",
        "vague",
        "did the thing ines opened tuesday go out? Pendant asked how many seats they're using",
        { key: "frg-noticket-04-q" }
      ),
      f.reply(
        "frg-noticket-04-q",
        "ines",
        "11-05 15:30",
        "vague",
        "yes! live since yesterday, it's on the billing page now"
      ),
      f.reply("frg-noticket-04-q", "ana", "11-05 15:31", "none", "ty"),
    ]
  ),
  story(
    {
      id: "frg-noticket-05",
      org: "forgeline",
      title: "Retry remote cache PUT on S3 SlowDown",
      family: "relative-ref",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "relative-ref", "no-slack"],
    },
    [
      f.pr(2023, "vik", "11-17 05:40", "none", {
        title: "cache: retry PUT w/ jitter on 503 SlowDown",
        body: "seeing SlowDown on big monorepo uploads (1k+ objs in parallel). exp backoff base 100ms, full jitter. no max yet",
        branch: "vik/s3-slowdown-retry",
        files: 2,
        adds: 48,
        dels: 5,
        commits: 1,
        reviewers: ["jess"],
      }),
      f.remark(
        2023,
        "greg",
        "11-17 16:30",
        "none",
        "I'd cap retries at 5 and surface the final error with the object key; unbounded retries turned a 2 minute S3 blip into a 40 minute hung build for us at my last job."
      ),
      f.say(
        "dev",
        "jess",
        "11-17 17:02",
        "vague",
        "+1 to greg's comment on vik's pr from this morning, otherwise good to go"
      ),
      f.push(
        2023,
        "vik",
        "11-18 04:55",
        "cap retries at 5, include key in error",
        ["crates/cache/src/remote.rs"]
      ),
      f.review(2023, "jess", "11-18 16:00", "approved"),
      f.merge(2023, "vik", "11-18 16:30"),
    ]
  ),
];
