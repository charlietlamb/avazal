import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const crossChannel = [
  story(
    {
      id: "pay-cross-01",
      org: "tallyrail",
      title: "Duplicate payout paid emails",
      family: "cross-channel",
      explicitness: "none",
      hardness: ["cross-channel", "no-ticket-ref", "customer"],
    },
    [
      t.say(
        "support",
        "dan",
        "09-24 10:00",
        "none",
        "Brightcart's finance inbox gets two 'Your payout has arrived' emails for every payout since Monday. Same payout ID in both.",
        { key: "pay-cross-01-support" }
      ),
      t.reply(
        "pay-cross-01-support",
        "dan",
        "09-24 10:01",
        "none",
        "Forwarded one of them to eng@ with headers."
      ),
      t.say(
        "eng",
        "lena",
        "09-25 09:10",
        "paraphrase",
        "why does the paid notification job run twice? the nightly cron still sends paid emails AND we now send on the payout.paid event since last week. one of them has to go",
        { key: "pay-cross-01-eng" }
      ),
      t.reply(
        "pay-cross-01-eng",
        "mia",
        "09-25 09:20",
        "vague",
        "kill the cron path, event is the source of truth"
      ),
      t.pr(1080, "lena", "09-25 11:00", "paraphrase", {
        title: "notifications: send payout paid email from event handler only",
        body: "removes the cron sender. dedupe key on (payout_id, template) as belt and braces",
        branch: "lena/payout-email-dedupe",
        files: 3,
        adds: 22,
        dels: 60,
        commits: 1,
        reviewers: ["mia"],
      }),
      t.review(1080, "mia", "09-25 11:30", "approved"),
      t.merge(1080, "lena", "09-25 11:31"),
      t.deploy([1080], "github-actions[bot]", "09-25 11:50"),
    ]
  ),
  story(
    {
      id: "pay-cross-02",
      org: "tallyrail",
      title: "Partition audit_events table",
      family: "cross-channel",
      explicitness: "paraphrase",
      hardness: ["cross-channel", "long-gap", "no-ticket-ref"],
    },
    [
      t.say(
        "eng",
        "sam",
        "10-10 15:00",
        "paraphrase",
        "primary disk at 82%. audit_events is 410GB of it, never pruned, no partitions. we have ~3 weeks",
        { key: "pay-cross-02-eng" }
      ),
      t.reply(
        "pay-cross-02-eng",
        "ben",
        "10-10 17:00",
        "vague",
        "partition by month and detach anything older than 13 months to S3. compliance needs 12."
      ),
      t.ticket("PAY-480", "sam", "10-11 09:00", "paraphrase", {
        title: "Partition audit_events by month, archive > 13 months to S3",
        assignee: "sam",
        priority: "High",
        labels: ["db", "infra"],
      }),
      t.pr(1081, "sam", "10-20 14:00", "paraphrase", {
        title: "audit events: monthly partitions + archiver job",
        body: "New partitioned table, dual write, backfill in 1-day chunks, swap via rename. Archiver exports detached partitions as parquet.",
        branch: "sam/audit-partitions",
        files: 6,
        adds: 260,
        dels: 12,
        commits: 5,
        reviewers: ["raj", "ben"],
      }),
      t.review(1081, "raj", "10-21 11:00", "approved"),
      t.merge(1081, "sam", "10-21 14:00"),
      t.say(
        "deploys",
        "sam",
        "10-22 21:00",
        "paraphrase",
        "starting the audit backfill now, expect replica lag up to a few minutes until ~02:00 utc"
      ),
      t.say(
        "deploys",
        "sam",
        "10-23 08:30",
        "vague",
        "backfill done, swap done. 380GB freed after detaching old partitions"
      ),
      t.move("PAY-480", "sam", "10-23 08:35", "Done"),
    ]
  ),
  story(
    {
      id: "pay-cross-03",
      org: "tallyrail",
      title: "Localized invoice PDFs",
      family: "cross-channel",
      explicitness: "paraphrase",
      hardness: ["cross-channel", "customer", "no-ticket-ref"],
    },
    [
      t.say(
        "support",
        "dan",
        "10-29 14:00",
        "paraphrase",
        "Kettle & Co's German customers want invoices in German. Is that possible? They'd also take French for their Belgian stores."
      ),
      t.say(
        "eng",
        "fatima",
        "10-30 10:00",
        "paraphrase",
        "Is the invoice PDF template translatable at all, or is the copy hardcoded in English? Thinking about de/fr/es.",
        { key: "pay-cross-03-eng" }
      ),
      t.reply(
        "pay-cross-03-eng",
        "lena",
        "10-30 10:30",
        "paraphrase",
        "hardcoded :( but its like 25 strings. i can pull them into a messages file and pick locale from customer.preferred_locales"
      ),
      t.pr(1082, "lena", "11-02 16:00", "paraphrase", {
        title: "invoice pdf: de, fr, es translations",
        body: "strings moved to `src/invoices/pdf/messages/*.json`. locale = customer.preferred_locales[0] → account default → en. dates + numbers via Intl",
        branch: "lena/invoice-pdf-i18n",
        files: 6,
        adds: 180,
        dels: 40,
        commits: 2,
        reviewers: ["fatima", "raj"],
      }),
      t.review(
        1082,
        "fatima",
        "11-03 09:00",
        "approved",
        "Checked the German copy with a friend, two small wording changes pushed as suggestions."
      ),
      t.merge(1082, "lena", "11-03 11:00"),
      t.say(
        "support",
        "dan",
        "11-04 09:00",
        "vague",
        "German and French invoices are live, Kettle is setting preferred locale per customer now."
      ),
    ]
  ),
  story(
    {
      id: "pay-cross-04",
      org: "tallyrail",
      title: "Fee calculator used wrong rate",
      family: "cross-channel",
      explicitness: "paraphrase",
      hardness: ["cross-channel", "no-ticket-ref"],
    },
    [
      t.say(
        "eng",
        "priya",
        "11-08 19:00",
        "paraphrase",
        "pricing page says 1.4% + 25c, the fee calculator in the dashboard uses 1.5%. which one is right?? (1.4)",
        { key: "pay-cross-04-eng" }
      ),
      t.reply(
        "pay-cross-04-eng",
        "tomas",
        "11-09 08:30",
        "vague",
        "hardcoded constant from before the price change 🙈 fixing + reading it from the pricing api"
      ),
      t.pr("dash#490", "tomas", "11-09 10:00", "paraphrase", {
        title: "fee calculator reads rates from /v1/pricing",
        branch: "tomas/fee-calc-pricing-api",
        files: 2,
        adds: 25,
        dels: 8,
        commits: 1,
        reviewers: ["yuki"],
      }),
      t.review("dash#490", "yuki", "11-10 00:30", "approved"),
      t.merge("dash#490", "tomas", "11-10 08:00"),
      t.say(
        "support",
        "dan",
        "11-10 10:00",
        "paraphrase",
        "FYI in case anyone asks: the fee calculator in the dashboard showed 1.5% for a few weeks by mistake. Actual fees charged were always 1.4% + 25c. Fixed this morning."
      ),
    ]
  ),
  story(
    {
      id: "pay-cross-05",
      org: "tallyrail",
      title: "Rate limiter moved to dedicated Redis cluster",
      family: "cross-channel",
      explicitness: "vague",
      hardness: ["cross-channel", "no-ticket-ref", "vague-reply"],
    },
    [
      t.pr(1083, "sam", "11-17 14:00", "none", {
        title: "rate limiter: use REDIS_RL_URL",
        body: "Falls back to REDIS_URL if unset, so this is safe to merge before the cluster exists.",
        branch: "sam/redis-rl-url",
        files: 2,
        adds: 8,
        dels: 2,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(1083, "raj", "11-17 15:00", "approved"),
      t.merge(1083, "sam", "11-17 15:10"),
      t.say(
        "deploys",
        "sam",
        "11-18 20:30",
        "paraphrase",
        "switching the rate limiter to its own redis tonight at 22:00 utc. counters reset, so a few accounts might get a free burst"
      ),
      t.say(
        "eng",
        "sam",
        "11-19 09:00",
        "vague",
        "move went fine, old cluster only has sessions now. will downsize it friday"
      ),
    ]
  ),
  story(
    {
      id: "frg-cross-01",
      org: "forgeline",
      title: "bun.lock support",
      family: "cross-channel",
      explicitness: "paraphrase",
      hardness: ["cross-channel", "customer", "no-ticket-ref"],
    },
    [
      f.say(
        "help",
        "leo",
        "09-17 18:00",
        "paraphrase",
        "Pendant switched to Bun. Does forge read `bun.lock` for the dependency graph? They say install tasks never invalidate.",
        { key: "frg-cross-01-help" }
      ),
      f.say(
        "dev",
        "kofi",
        "09-19 10:00",
        "paraphrase",
        "adding bun.lock parsing. now that bun's lockfile is text (jsonc) it's straightforward, binary bun.lockb stays unsupported"
      ),
      f.pr(2180, "kofi", "09-19 15:00", "paraphrase", {
        title: "lockfiles: parse bun.lock (text format)",
        branch: "kofi/bun-lock",
        files: 3,
        adds: 95,
        dels: 2,
        commits: 2,
        reviewers: ["jess"],
      }),
      f.review(2180, "jess", "09-19 18:00", "approved"),
      f.merge(2180, "kofi", "09-20 09:00"),
      f.reply(
        "frg-cross-01-help",
        "leo",
        "09-22 14:00",
        "vague",
        "out in 0.31.6, Pendant confirmed installs invalidate now"
      ),
    ]
  ),
  story(
    {
      id: "frg-cross-02",
      org: "forgeline",
      title: "Retried jobs double-counted in build minutes",
      family: "cross-channel",
      explicitness: "id",
      hardness: ["cross-channel", "customer"],
    },
    [
      f.say(
        "help",
        "leo",
        "11-03 16:00",
        "none",
        "Harbor Labs' October invoice shows 2x the build minutes they see in their own CI dashboard. They're polite about it but want an explanation.",
        { key: "frg-cross-02-help" }
      ),
      f.say(
        "dev",
        "noah",
        "11-04 08:30",
        "paraphrase",
        "usage pipeline counts a retried job twice, the retry reuses the job id but gets a new attempt row and we sum attempts. found it while looking at billing exports",
        { key: "frg-cross-02-dev" }
      ),
      f.ticket("FRG-680", "ana", "11-04 09:00", "paraphrase", {
        title: "Build minutes: count only the final attempt of retried jobs",
        text: "Credit affected October invoices.",
        assignee: "vik",
        priority: "Urgent",
        labels: ["billing"],
      }),
      f.pr(2181, "vik", "11-04 12:00", "id", {
        title: "usage: bill final attempt only (FRG-680)",
        branch: "vik/frg-680-final-attempt",
        files: 3,
        adds: 40,
        dels: 12,
        commits: 1,
        reviewers: ["greg"],
      }),
      f.review(2181, "greg", "11-04 15:00", "approved"),
      f.merge(2181, "vik", "11-04 15:10"),
      f.move("FRG-680", "linear-github", "11-04 15:10", "Done"),
      f.reply(
        "frg-cross-02-help",
        "ana",
        "11-05 10:00",
        "vague",
        "credited them for october, apologised. fix is live"
      ),
    ]
  ),
  story(
    {
      id: "frg-cross-03",
      org: "forgeline",
      title: "forge ls parses forge.toml twice",
      family: "cross-channel",
      explicitness: "id",
      hardness: ["cross-channel", "no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "marta",
        "10-09 13:00",
        "paraphrase",
        "`forge ls` takes 4s on the quillstack-sized fixture, profiled it and we parse every forge.toml twice (once for the graph, once for task listing). can i fix it?",
        { key: "frg-cross-03-root" }
      ),
      f.reply("frg-cross-03-root", "kofi", "10-09 13:20", "none", "yes pls"),
      f.pr(2182, "marta", "10-10 11:00", "paraphrase", {
        title: "ls: reuse parsed workspace instead of re-reading configs",
        body: "4.1s → 0.6s on the large fixture. ptal",
        branch: "marta/ls-single-parse",
        files: 2,
        adds: 20,
        dels: 35,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review(2182, "kofi", "10-10 14:00", "approved"),
      f.merge(2182, "marta", "10-10 14:10"),
      f.say(
        "releases",
        "relbot",
        "10-13 16:00",
        "id",
        "forge v0.33.0 released\n• ls: reuse parsed workspace instead of re-reading configs (#2182)\n• run: `--affected` flag"
      ),
    ]
  ),
  story(
    {
      id: "frg-cross-04",
      org: "forgeline",
      title: "Docs build broken by MDX plugin",
      family: "cross-channel",
      explicitness: "vague",
      hardness: ["cross-channel", "no-ticket-ref", "vague-reply"],
    },
    [
      f.say(
        "dev",
        "hana",
        "11-25 10:00",
        "none",
        "Docs deploys have been failing since yesterday:\n```\nError: [next-mdx-remote] error compiling MDX:\nCannot read properties of undefined (reading 'inTable')\n```",
        { key: "frg-cross-04-root" }
      ),
      f.reply(
        "frg-cross-04-root",
        "ines",
        "11-25 10:20",
        "vague",
        "remark-gfm 4 + mdx 2 mismatch, pin it to 3.0.1"
      ),
      f.pr("web#690", "hana", "11-25 10:40", "none", {
        title: "pin remark-gfm 3.0.1",
        branch: "hana/pin-remark-gfm",
        files: 2,
        adds: 3,
        dels: 3,
        commits: 1,
        reviewers: ["ines"],
      }),
      f.review("web#690", "ines", "11-25 10:45", "approved"),
      f.merge("web#690", "hana", "11-25 10:50"),
      f.say(
        "releases",
        "hana",
        "11-25 11:30",
        "vague",
        "Docs are deploying normally again; yesterday's and today's edits are now live."
      ),
    ]
  ),
  story(
    {
      id: "frg-cross-05",
      org: "forgeline",
      title: "Token expiry warning emails",
      family: "cross-channel",
      explicitness: "id",
      hardness: ["cross-channel", "customer"],
    },
    [
      f.say(
        "help",
        "leo",
        "10-01 15:00",
        "none",
        "Quillstack's CI broke again with `401 token expired`. Third time this quarter. They didn't notice the token was about to expire.",
        { key: "frg-cross-05-help" }
      ),
      f.say(
        "dev",
        "vik",
        "10-02 05:00",
        "paraphrase",
        "should CI tokens just not expire, or do we warn before expiry? leaning to email 7d + 1d before",
        { key: "frg-cross-05-dev" }
      ),
      f.reply(
        "frg-cross-05-dev",
        "ana",
        "10-02 14:00",
        "none",
        "warn. non-expiring tokens will fail enterprise security reviews"
      ),
      f.ticket("FRG-681", "vik", "10-02 14:10", "paraphrase", {
        title: "Email org admins 7 days and 1 day before a token expires",
        assignee: "vik",
        priority: "Medium",
        labels: ["auth", "email"],
      }),
      f.pr(2183, "vik", "10-06 06:00", "id", {
        title: "token expiry reminders (FRG-681)",
        branch: "vik/frg-681-expiry-emails",
        files: 4,
        adds: 120,
        dels: 0,
        commits: 2,
        reviewers: ["greg"],
      }),
      f.review(2183, "greg", "10-06 17:00", "approved"),
      f.merge(2183, "vik", "10-07 05:00"),
      f.move("FRG-681", "linear-github", "10-07 05:00", "Done"),
    ]
  ),
];
