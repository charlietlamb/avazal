import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const regressions = [
  story(
    {
      id: "pay-regress-01",
      org: "tallyrail",
      title: "FX rate cache serves stale rate across ECB update",
      family: "regression",
      explicitness: "id",
      hardness: ["long-gap", "multi-pr", "multi-ticket"],
    },
    [
      t.ticket("PAY-380", "raj", "09-07 10:00", "none", {
        title: "Cache FX rates to cut provider calls",
        text: "We call the rates provider on every quote, ~1.1M calls/day, and they're about to start charging per call. Cache per currency pair.",
        assignee: "raj",
        priority: "Medium",
        labels: ["fx", "cost"],
      }),
      t.pr(980, "raj", "09-08 15:00", "id", {
        title: "PAY-380: in-memory FX rate cache, 60s TTL",
        body: "LRU keyed by pair, 60s TTL. Provider calls drop ~97% in staging replay.",
        branch: "raj/pay-380-fx-cache",
        files: 3,
        adds: 77,
        dels: 5,
        commits: 1,
        reviewers: ["lena"],
      }),
      t.review(980, "lena", "09-08 16:10", "approved"),
      t.merge(980, "raj", "09-08 16:20"),
      t.move("PAY-380", "linear-github", "09-08 16:20", "Done"),
      t.say(
        "eng",
        "sam",
        "09-10 16:12",
        "paraphrase",
        "seeing quote vs settlement mismatches spike right after 16:00 CET, ~0.3% off on EUR/GBP. only between 16:00 and 16:01. smells like a cache holding the pre-fixing rate",
        { key: "pay-regress-01-root" }
      ),
      t.reply(
        "pay-regress-01-root",
        "raj",
        "09-10 16:30",
        "vague",
        "that's mine. the TTL straddles the fixing, and each pod has its own cache so they disagree for up to a minute. will make it a follow-up"
      ),
      t.ticket("PAY-381", "raj", "09-10 16:35", "id", {
        title:
          "FX cache: invalidate at provider fixing time, share across pods",
        text: "Follow-up to PAY-380. Move to Redis, and expire all keys at the 16:00 CET fixing.",
        assignee: "raj",
        priority: "High",
        labels: ["fx", "bug"],
      }),
      t.pr(981, "raj", "09-11 11:30", "id", {
        title: "PAY-381 shared FX cache with fixing-time expiry",
        body: "Redis hash per pair, `EXPIREAT` next fixing boundary or 60s whichever is earlier. Removes the per-pod LRU from #980.",
        branch: "raj/pay-381-fx-cache-fixing",
        files: 4,
        adds: 95,
        dels: 60,
        commits: 2,
        reviewers: ["lena", "sam"],
      }),
      t.review(981, "sam", "09-11 13:00", "approved"),
      t.merge(981, "raj", "09-11 13:10"),
      t.move("PAY-381", "linear-github", "09-11 13:10", "Done"),
    ]
  ),
  story(
    {
      id: "pay-revert-01",
      org: "tallyrail",
      title: "Virtualized payouts table reverted",
      family: "revert",
      explicitness: "paraphrase",
      hardness: ["revert", "no-ticket-ref"],
    },
    [
      t.pr("dash#440", "tomas", "09-30 10:00", "none", {
        title: "Virtualize payouts table (react-virtual)",
        body: "Accounts with 20k+ payouts were rendering every row. Now ~40 DOM rows regardless 🚀",
        branch: "tomas/virtual-payouts",
        files: 3,
        adds: 120,
        dels: 64,
        commits: 2,
        reviewers: ["yuki"],
      }),
      t.review(
        "dash#440",
        "yuki",
        "10-01 00:30",
        "approved",
        "Works well in my testing. Sticky header might need a check."
      ),
      t.merge("dash#440", "tomas", "10-01 08:00"),
      t.say(
        "eng",
        "fatima",
        "10-01 14:20",
        "paraphrase",
        "The payouts list jumps back to the top when you scroll fast in Chrome, and row heights flicker. Video attached.",
        { key: "pay-revert-01-root", files: ["payouts-scroll.mov"] }
      ),
      t.reply(
        "pay-revert-01-root",
        "tomas",
        "10-01 14:25",
        "vague",
        "argh, dynamic row heights. reverting for now, will redo with fixed heights"
      ),
      t.pr("dash#441", "tomas", "10-01 14:31", "id", {
        title: 'Revert "Virtualize payouts table (react-virtual)"',
        body: "Reverts tallyrail/dashboard#440",
        branch: "revert-440-tomas/virtual-payouts",
        files: 3,
        adds: 64,
        dels: 120,
        commits: 1,
      }),
      t.merge("dash#441", "tomas", "10-01 14:33"),
      t.deploy(["dash#441"], "github-actions[bot]", "10-01 14:45"),
    ]
  ),
  story(
    {
      id: "pay-regress-02",
      org: "tallyrail",
      title: "Batched webhook delivery breaks ordering",
      family: "regression",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "multi-pr", "customer"],
    },
    [
      t.pr(982, "sam", "10-14 11:00", "none", {
        title: "Deliver webhooks in batches of up to 20 per endpoint",
        body: "Cuts worker CPU ~35%. Each event is still its own HTTP request, batching is on the dequeue side only.",
        branch: "sam/webhook-batch-dequeue",
        files: 4,
        adds: 102,
        dels: 48,
        commits: 3,
        reviewers: ["raj"],
      }),
      t.review(982, "raj", "10-14 14:00", "approved"),
      t.merge(982, "sam", "10-14 14:10"),
      t.deploy([982], "github-actions[bot]", "10-14 14:30"),
      t.say(
        "support",
        "dan",
        "10-16 10:05",
        "none",
        "Kettle & Co's integration is marking payments as refunded and then as succeeded again. Their logs show they receive `charge.refunded` before `charge.succeeded` for the same charge. Started this week.",
        { key: "pay-regress-02-root" }
      ),
      t.reply(
        "pay-regress-02-root",
        "raj",
        "10-16 10:40",
        "paraphrase",
        "batched dequeue sends the 20 in parallel. we used to be strictly serial per endpoint. @sam"
      ),
      t.reply(
        "pay-regress-02-root",
        "sam",
        "10-16 10:42",
        "vague",
        "yep that's on me, fixing"
      ),
      t.pr(983, "sam", "10-16 11:20", "paraphrase", {
        title: "Batched webhook delivery: send sequentially within an endpoint",
        body: "Keep batched dequeue, but await each delivery before the next for the same endpoint. Parallel across endpoints.",
        branch: "sam/webhook-batch-ordering",
        files: 1,
        adds: 9,
        dels: 4,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(983, "raj", "10-16 11:30", "approved"),
      t.merge(983, "sam", "10-16 11:32"),
      t.deploy([983], "github-actions[bot]", "10-16 11:50"),
      t.reply(
        "pay-regress-02-root",
        "dan",
        "10-16 14:00",
        "none",
        "Told Kettle, they'll replay from their side."
      ),
    ]
  ),
  story(
    {
      id: "pay-revert-02",
      org: "tallyrail",
      title: "pg driver upgrade reverted after connection resets",
      family: "revert",
      explicitness: "paraphrase",
      hardness: ["revert", "no-ticket-ref"],
    },
    [
      t.pr(984, "oscar", "10-23 09:30", "none", {
        title: "chore: bump pg from 8.11.3 to 8.13.1",
        body: "Needed for the `options` connection param. Changelog looks safe, no breaking changes listed.",
        branch: "oscar/bump-pg",
        files: 2,
        adds: 14,
        dels: 14,
        commits: 1,
        reviewers: ["sam"],
      }),
      t.review(984, "sam", "10-23 10:10", "approved"),
      t.merge(984, "oscar", "10-23 10:15"),
      t.deploy([984], "github-actions[bot]", "10-23 10:40"),
      t.say(
        "deploys",
        "sam",
        "10-23 11:05",
        "paraphrase",
        "seeing `Error: Connection terminated unexpectedly` from pgbouncer since the 10:40 deploy, ~50/min. only change was the pg bump. reverting",
        { key: "pay-revert-02-root" }
      ),
      t.pr(985, "sam", "10-23 11:08", "id", {
        title: 'Revert "chore: bump pg from 8.11.3 to 8.13.1"',
        body: "Reverts tallyrail/api#984",
        branch: "revert-984-oscar/bump-pg",
        files: 2,
        adds: 14,
        dels: 14,
        commits: 1,
      }),
      t.merge(985, "sam", "10-23 11:09"),
      t.deploy([985], "github-actions[bot]", "10-23 11:25"),
      t.reply(
        "pay-revert-02-root",
        "oscar",
        "10-23 11:30",
        "vague",
        "so sorry 😞 i'll find out what changed"
      ),
      t.reply(
        "pay-revert-02-root",
        "sam",
        "10-23 11:31",
        "none",
        "no worries, errors gone"
      ),
    ]
  ),
  story(
    {
      id: "pay-regress-03",
      org: "tallyrail",
      title: "Customer search ignores accents",
      family: "regression",
      explicitness: "id",
      hardness: ["multi-ticket", "multi-pr"],
    },
    [
      t.ticket("DASH-140", "priya", "11-02 15:00", "none", {
        title: "Customers page: search by name or email",
        assignee: "yuki",
        priority: "Medium",
        labels: ["dashboard"],
      }),
      t.pr("dash#442", "yuki", "11-04 01:20", "id", {
        title: "DASH-140 customer search",
        body: "Debounced input, server-side `ILIKE` on name and email.",
        branch: "yuki/dash-140-customer-search",
        files: 4,
        adds: 95,
        dels: 2,
        commits: 2,
        reviewers: ["tomas"],
      }),
      t.review("dash#442", "tomas", "11-04 08:00", "approved"),
      t.merge("dash#442", "tomas", "11-04 08:01"),
      t.move("DASH-140", "linear-github", "11-04 08:01", "Done"),
      t.ticket("DASH-141", "fatima", "11-06 11:00", "paraphrase", {
        title: "Customer search: 'jose' doesn't find 'José'",
        text: "Searching without accents returns nothing. Portuguese and Spanish names are a big share of customers.",
        assignee: "yuki",
        priority: "Medium",
        labels: ["dashboard", "bug"],
      }),
      t.pr(986, "yuki", "11-07 02:00", "id", {
        title: "unaccent customer search (DASH-141)",
        body: "Adds `unaccent` extension + functional index on `unaccent(lower(name))`. Migration is concurrent.",
        branch: "yuki/dash-141-unaccent",
        files: 3,
        adds: 31,
        dels: 4,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(
        986,
        "raj",
        "11-07 10:00",
        "approved",
        "unaccent isn't IMMUTABLE so the index needs a wrapper function, which you did. 👍"
      ),
      t.merge(986, "yuki", "11-07 10:30"),
      t.move("DASH-141", "linear-github", "11-07 10:30", "Done"),
    ]
  ),
  story(
    {
      id: "frg-revert-01",
      org: "forgeline",
      title: "Parallel hashing reverted on small runners",
      family: "revert",
      explicitness: "paraphrase",
      hardness: ["revert", "no-ticket-ref"],
    },
    [
      f.pr(2080, "jess", "09-21 19:00", "none", {
        title: "hash inputs in parallel with rayon",
        body: "On my M3 this takes hashing for the big fixture from 2.1s to 0.4s. Uses the global pool.",
        branch: "jess/parallel-hash",
        files: 2,
        adds: 40,
        dels: 22,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review(2080, "kofi", "09-22 09:00", "approved"),
      f.merge(2080, "jess", "09-22 09:10"),
      f.say(
        "dev",
        "kofi",
        "09-24 10:30",
        "paraphrase",
        "our own CI on the 2-core runners got ~40% slower since tuesday. profile shows rayon threads fighting the build for cpu during hashing. reverting the parallel hash for now?",
        { key: "frg-revert-01-root" }
      ),
      f.reply(
        "frg-revert-01-root",
        "jess",
        "09-24 11:00",
        "vague",
        "ugh yes revert, I'll redo it with a bounded pool sized to cores/2"
      ),
      f.pr(2081, "kofi", "09-24 11:10", "id", {
        title: 'Revert "hash inputs in parallel with rayon"',
        body: "Reverts forgeline/forge#2080",
        branch: "revert-2080-jess/parallel-hash",
        files: 2,
        adds: 22,
        dels: 40,
        commits: 1,
      }),
      f.merge(2081, "kofi", "09-24 11:12"),
    ]
  ),
  story(
    {
      id: "frg-regress-01",
      org: "forgeline",
      title: "Old preview URLs 404 after slug change",
      family: "regression",
      explicitness: "id",
      hardness: ["multi-ticket", "multi-pr", "customer", "cross-channel"],
    },
    [
      f.ticket("FRG-580", "ana", "10-12 13:00", "none", {
        title: "Preview URLs should use project slug instead of numeric id",
        text: "`p-4821-feat-x.preview.forgeline.dev` → `quillstack-web-feat-x.preview.forgeline.dev`",
        assignee: "vik",
        priority: "Low",
        labels: ["previews"],
      }),
      f.pr(2082, "vik", "10-14 06:00", "id", {
        title: "previews: slug based hostnames (FRG-580)",
        branch: "vik/frg-580-slug-hosts",
        files: 5,
        adds: 70,
        dels: 30,
        commits: 2,
        reviewers: ["noah"],
      }),
      f.review(2082, "noah", "10-14 09:00", "approved"),
      f.merge(2082, "vik", "10-14 09:30"),
      f.move("FRG-580", "linear-github", "10-14 09:30", "Done"),
      f.say(
        "help",
        "leo",
        "10-15 16:00",
        "paraphrase",
        "Quillstack: preview links pasted in their PRs from last week all 404 now. They have a lot of those in review threads. Is there a way to keep the old ones working?"
      ),
      f.ticket("FRG-581", "vik", "10-16 05:30", "id", {
        title: "Redirect numeric-id preview hostnames to slug hostnames",
        text: "Regression from FRG-580. Old links in customer PRs break.",
        assignee: "vik",
        priority: "High",
        labels: ["previews", "bug"],
      }),
      f.pr(2083, "vik", "10-16 06:40", "id", {
        title: "previews: 301 legacy p-<id> hosts to slug hosts (FRG-581)",
        branch: "vik/frg-581-legacy-redirect",
        files: 2,
        adds: 35,
        dels: 0,
        commits: 1,
        reviewers: ["noah"],
      }),
      f.review(2083, "noah", "10-16 08:00", "approved"),
      f.merge(2083, "vik", "10-16 08:10"),
      f.move("FRG-581", "linear-github", "10-16 08:10", "Done"),
    ]
  ),
  story(
    {
      id: "frg-regress-02",
      org: "forgeline",
      title: "Settings unreachable on mobile after nav redesign",
      family: "regression",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply", "multi-pr"],
    },
    [
      f.pr("web#640", "ines", "11-02 10:00", "none", {
        title: "New sidebar navigation :sparkles:",
        body: "Collapsible sidebar replaces the top tabs. Screenshots in the PR.",
        branch: "ines/sidebar-nav",
        files: 14,
        adds: 420,
        dels: 300,
        commits: 6,
        reviewers: ["ana", "greg"],
      }),
      f.review("web#640", "ana", "11-02 18:00", "approved", "love it"),
      f.merge("web#640", "ines", "11-03 09:00"),
      f.say(
        "dev",
        "ana",
        "11-04 20:15",
        "vague",
        "on my phone I can't get to settings anymore since the new nav. hamburger shows projects only",
        { key: "frg-regress-02-root" }
      ),
      f.reply(
        "frg-regress-02-root",
        "ines",
        "11-05 08:30",
        "vague",
        "oh no, the settings group is hidden under `md:` breakpoint. fixing"
      ),
      f.pr("web#641", "ines", "11-05 09:00", "none", {
        title: "show settings group in mobile drawer",
        branch: "ines/mobile-settings",
        files: 1,
        adds: 3,
        dels: 1,
        commits: 1,
        reviewers: ["vik"],
      }),
      f.review("web#641", "vik", "11-05 09:10", "approved"),
      f.merge("web#641", "ines", "11-05 09:12"),
    ]
  ),
  story(
    {
      id: "frg-revert-02",
      org: "forgeline",
      title: "AL2023 node group upgrade rolled back",
      family: "revert",
      explicitness: "id",
      hardness: ["revert", "typos"],
    },
    [
      f.ticket("OPS-80", "noah", "11-05 08:00", "none", {
        title: "Move EKS node groups to AL2023",
        text: "AL2 EOL. start with the build-workers group",
        assignee: "noah",
        priority: "Medium",
        labels: ["infra"],
      }),
      f.pr(2084, "noah", "11-06 09:00", "id", {
        title: "OPS-80 build-workers on al2023",
        branch: "noah/ops-80-al2023",
        files: 2,
        adds: 18,
        dels: 12,
        commits: 1,
        reviewers: ["greg"],
      }),
      f.review(2084, "greg", "11-06 12:00", "approved"),
      f.merge(2084, "noah", "11-06 12:30"),
      f.say(
        "dev",
        "noah",
        "11-06 14:10",
        "paraphrase",
        "build workers on the new nodes cant resolve internal dns, `getaddrinfo EAI_AGAIN cache.internal`. rolling back the node group",
        { key: "frg-revert-02-root" }
      ),
      f.pr(2085, "noah", "11-06 14:15", "id", {
        title: 'Revert "OPS-80 build-workers on al2023"',
        body: "Reverts forgeline/forge#2084",
        branch: "revert-2084-noah/ops-80-al2023",
        files: 2,
        adds: 12,
        dels: 18,
        commits: 1,
      }),
      f.merge(2085, "noah", "11-06 14:16"),
      f.comment(
        "OPS-80",
        "noah",
        "11-06 15:00",
        "paraphrase",
        "rolled back. al2023 uses systemd-resolved and our coredns stub config assumed /etc/resolv.conf from dhcp. need nodeadm config for clusterDNS first"
      ),
      f.reply(
        "frg-revert-02-root",
        "greg",
        "11-06 15:20",
        "none",
        "Good call rolling back first, investigating second."
      ),
    ]
  ),
  story(
    {
      id: "frg-regress-03",
      org: "forgeline",
      title: "zstd cache artifacts break old CLIs",
      family: "regression",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "customer", "cross-channel", "multi-pr"],
    },
    [
      f.pr(2086, "jess", "11-16 18:00", "none", {
        title: "cache: zstd for artifacts (level 3)",
        body: "~28% smaller and 2x faster to decompress than gzip on our benchmark corpus. The server stores whatever the client sends; new CLIs send zstd.",
        branch: "jess/zstd-artifacts",
        files: 5,
        adds: 90,
        dels: 20,
        commits: 3,
        reviewers: ["kofi"],
      }),
      f.review(2086, "kofi", "11-17 09:00", "approved"),
      f.merge(2086, "jess", "11-17 10:00"),
      f.say(
        "help",
        "leo",
        "11-19 17:30",
        "none",
        "Harbor Labs: half their CI jobs fail with `error: invalid gzip header` when restoring from cache. Some runners pinned forge 0.33, others use latest.",
        { key: "frg-regress-03-root" }
      ),
      f.say(
        "dev",
        "jess",
        "11-19 18:00",
        "paraphrase",
        "the harbor thing is the zstd change. a newer client uploads zstd, an old client downloads it and expects gzip. need the server to transcode or keep separate keys per encoding"
      ),
      f.pr(2087, "jess", "11-19 21:00", "paraphrase", {
        title:
          "cache: include encoding in artifact key, fall back to gzip for old clients",
        body: "Clients < 0.34 don't send `Accept-Encoding: zstd`, so they get a miss instead of an undecodable blob.",
        branch: "jess/encoding-aware-keys",
        files: 3,
        adds: 44,
        dels: 6,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review(2087, "kofi", "11-20 09:00", "approved"),
      f.merge(2087, "jess", "11-20 09:10"),
      f.reply(
        "frg-regress-03-root",
        "leo",
        "11-20 12:00",
        "vague",
        "they confirmed green builds after the fix 👍"
      ),
    ]
  ),
];
