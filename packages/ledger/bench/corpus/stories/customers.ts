import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const customers = [
  story(
    {
      id: "pay-cust-01",
      org: "tallyrail",
      title: "Payout report grouped by store location",
      family: "customer-relay",
      explicitness: "paraphrase",
      hardness: ["customer", "cross-channel", "no-ticket-ref"],
    },
    [
      t.say(
        "support",
        "dan",
        "09-10 16:00",
        "paraphrase",
        "Brightcart asked on our call: they run 6 physical stores and put `store_id` in charge metadata. They'd love the payout report broken down by that field so each store manager sees their own numbers. Not urgent but they mentioned it twice.",
        { key: "pay-cust-01-root" }
      ),
      t.reply(
        "pay-cust-01-root",
        "priya",
        "09-10 16:30",
        "vague",
        "makes sense, others will want it too. I'll write it up"
      ),
      t.ticket("DASH-170", "priya", "09-10 16:45", "paraphrase", {
        title: "Payout report: group by a charge metadata key",
        text: "Let users pick a metadata key (e.g. store_id) and get subtotals per value. First ask: Brightcart.",
        assignee: "tomas",
        priority: "Medium",
        labels: ["dashboard", "reports", "customer-request"],
      }),
      t.pr("dash#470", "tomas", "09-18 14:00", "paraphrase", {
        title: "payout report: group by metadata key",
        body: "dropdown lists metadata keys seen in the period (top 20). subtotals per value + '(none)' bucket",
        branch: "tomas/report-group-by-metadata",
        files: 5,
        adds: 190,
        dels: 15,
        commits: 4,
        reviewers: ["yuki", "fatima"],
      }),
      t.review(
        "dash#470",
        "fatima",
        "09-18 17:00",
        "approved",
        "Can we call the bucket 'No value' instead of '(none)'?"
      ),
      t.push(
        "dash#470",
        "tomas",
        "09-19 08:00",
        "rename (none) bucket to No value",
        ["src/reports/payouts/GroupBy.tsx"]
      ),
      t.merge("dash#470", "tomas", "09-19 08:30"),
      t.move("DASH-170", "tomas", "09-19 08:31", "Done"),
      t.reply(
        "pay-cust-01-root",
        "dan",
        "09-19 14:20",
        "vague",
        "Shipped and told Brightcart, they're thrilled. Their ops lead is sending store managers a how-to today."
      ),
    ]
  ),
  story(
    {
      id: "pay-cust-02",
      org: "tallyrail",
      title: "Refunds fail on partially captured charges",
      family: "customer-relay",
      explicitness: "id",
      hardness: ["customer"],
    },
    [
      t.say(
        "support",
        "dan",
        "10-08 13:30",
        "none",
        "Nimbus Rentals can't refund a deposit. They authorised €500, captured €320 for damages, and now want to refund €100 of that. API returns `amount_exceeds_captured`. They're sure €100 < €320.",
        { key: "pay-cust-02-root" }
      ),
      t.reply(
        "pay-cust-02-root",
        "lena",
        "10-08 13:50",
        "paraphrase",
        "we compare refund amount against `amount` (authorized, 500) minus `amount_refunded`... no wait we compare against `amount_captured - amount_refunded` but amount_refunded includes the 180 auto-released remainder. so 320-180=140... and they already refunded 50 earlier = 90 left. its a bug, released auth != refund"
      ),
      t.ticket("PAY-440", "lena", "10-08 14:00", "paraphrase", {
        title: "Released authorization remainder counted as refunded",
        text: "When capturing less than authorized we write the remainder to amount_refunded. It should be amount_released. Blocks refunds for Nimbus Rentals.",
        assignee: "lena",
        priority: "High",
        labels: ["payments", "bug", "customer-request"],
      }),
      t.pr(1040, "lena", "10-09 10:00", "id", {
        title: "PAY-440 separate amount_released from amount_refunded",
        body: "new column, backfill moves the released portion for partially captured charges (~3.1k rows). refund validation uses captured - refunded only",
        branch: "lena/pay-440-amount-released",
        files: 5,
        adds: 120,
        dels: 18,
        commits: 3,
        reviewers: ["raj"],
      }),
      t.review(
        1040,
        "raj",
        "10-09 14:00",
        "approved",
        "backfill in batches of 500 pls, the charges table is hot"
      ),
      t.merge(1040, "lena", "10-09 15:00"),
      t.move("PAY-440", "linear-github", "10-09 15:00", "Done"),
      t.reply(
        "pay-cust-02-root",
        "dan",
        "10-10 09:00",
        "vague",
        "Nimbus confirmed the refund went through this morning. Thanks Lena!"
      ),
    ]
  ),
  story(
    {
      id: "pay-cust-03",
      org: "tallyrail",
      title: "failure_code on payout.failed webhook",
      family: "customer-relay",
      explicitness: "paraphrase",
      hardness: ["customer", "no-ticket-ref"],
    },
    [
      t.say(
        "support",
        "dan",
        "10-22 15:10",
        "paraphrase",
        "Loopmarket's dev asks: when a payout fails, the webhook only says `status: failed`. They have to call the API to find out why. Could the event include the failure reason?",
        { key: "pay-cust-03-root" }
      ),
      t.ticket("PAY-441", "mia", "10-23 09:00", "paraphrase", {
        title:
          "Include failure_code and failure_message in payout.failed events",
        assignee: "oscar",
        priority: "Low",
        labels: ["webhooks", "customer-request"],
      }),
      t.pr(1041, "oscar", "10-27 10:00", "paraphrase", {
        title:
          "Add failure_code and failure_message to payout webhook payloads",
        body: "Fields already exist on the payout object, the event serializer used a reduced view. Also added them to the OpenAPI schema for `payout.failed`.",
        branch: "oscar/payout-failed-reason",
        files: 3,
        adds: 26,
        dels: 2,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(1041, "raj", "10-27 12:00", "approved"),
      t.merge(1041, "oscar", "10-27 12:10"),
      t.deploy([1041], "github-actions[bot]", "10-27 12:30"),
      t.move("PAY-441", "oscar", "10-27 13:00", "Done"),
      t.reply(
        "pay-cust-03-root",
        "oscar",
        "10-27 13:02",
        "vague",
        "this is live now @dan 🙂"
      ),
      t.reply(
        "pay-cust-03-root",
        "dan",
        "10-27 13:40",
        "none",
        "Told them, thanks Oscar."
      ),
    ]
  ),
  story(
    {
      id: "pay-cust-04",
      org: "tallyrail",
      title: "2FA SMS not delivered to UK numbers with leading zero",
      family: "customer-relay",
      explicitness: "none",
      hardness: ["customer", "no-ticket-ref", "vague-reply"],
    },
    [
      t.say(
        "support",
        "dan",
        "11-05 11:00",
        "none",
        "Two users at Kettle & Co never receive their login code by text. Both are UK mobiles. One entered it as 07700 900123.",
        { key: "pay-cust-04-root" }
      ),
      t.reply(
        "pay-cust-04-root",
        "raj",
        "11-05 11:25",
        "none",
        "we send +4407700900123, the 0 should be dropped after the country code. twilio accepts it and then the carrier drops it silently 🙃"
      ),
      t.ticket("PAY-442", "raj", "11-05 11:30", "none", {
        title: "Normalize phone numbers to E.164 with libphonenumber",
        assignee: "raj",
        priority: "High",
        labels: ["auth", "customer-request"],
      }),
      t.pr(1042, "raj", "11-05 15:00", "none", {
        title: "Store and send phone numbers in E.164",
        body: "Parse with libphonenumber-js using the account country as default region. Migration normalizes 2,341 existing numbers; 12 unparseable ones are flagged for support.",
        branch: "raj/e164-phones",
        files: 4,
        adds: 85,
        dels: 12,
        commits: 2,
        reviewers: ["oscar"],
      }),
      t.review(
        1042,
        "oscar",
        "11-05 16:00",
        "approved",
        "TIL about trunk prefixes"
      ),
      t.merge(1042, "raj", "11-05 16:10"),
      t.move("PAY-442", "raj", "11-05 16:20", "Done"),
      t.reply(
        "pay-cust-04-root",
        "raj",
        "11-05 16:21",
        "vague",
        "fixed for them, both numbers normalized"
      ),
      t.reply(
        "pay-cust-04-root",
        "dan",
        "11-05 17:00",
        "vague",
        "Shipped, told the customer. Both got their codes."
      ),
    ]
  ),
  story(
    {
      id: "pay-cust-05",
      org: "tallyrail",
      title: "Apple Pay domain verification self-serve",
      family: "customer-relay",
      explicitness: "id",
      hardness: ["customer", "long-gap"],
    },
    [
      t.say(
        "support",
        "dan",
        "11-13 10:00",
        "paraphrase",
        "Orchard Supply (trial) wants to enable Apple Pay on their own checkout domain. Right now we email them the verification file manually. Can the dashboard do that?",
        { key: "pay-cust-05-root" }
      ),
      t.ticket("DASH-171", "fatima", "11-13 14:00", "paraphrase", {
        title: "Apple Pay: register domain + download verification file",
        assignee: "yuki",
        priority: "Medium",
        labels: ["dashboard", "customer-request"],
      }),
      t.reply("pay-cust-05-root", "fatima", "11-13 14:01", "id", "DASH-171"),
      t.pr("dash#471", "yuki", "11-18 01:00", "id", {
        title: "DASH-171 Apple Pay domains",
        body: "1. add domain form\n2. download `apple-developer-merchantid-domain-association`\n3. 'Verify' calls the existing API endpoint and shows status",
        branch: "yuki/dash-171-apple-pay-domains",
        files: 4,
        adds: 150,
        dels: 0,
        commits: 3,
        reviewers: ["tomas"],
      }),
      t.review("dash#471", "tomas", "11-18 09:00", "approved"),
      t.merge("dash#471", "tomas", "11-18 09:05"),
      t.move("DASH-171", "linear-github", "11-18 09:05", "Done"),
      t.reply(
        "pay-cust-05-root",
        "dan",
        "11-24 15:00",
        "vague",
        "Orchard verified their domain themselves this morning, no email needed 🎉"
      ),
    ]
  ),
  story(
    {
      id: "frg-cust-01",
      org: "forgeline",
      title: "Ignore env vars when hashing",
      family: "customer-relay",
      explicitness: "id",
      hardness: ["customer"],
    },
    [
      f.say(
        "help",
        "leo",
        "09-11 14:00",
        "paraphrase",
        "Quillstack: their CI sets `BUILD_ID` and `CI_JOB_URL` in every job, and forge hashes all env by default, so they never get hits across jobs. They want an ignore list for env vars.",
        { key: "frg-cust-01-root" }
      ),
      f.reply(
        "frg-cust-01-root",
        "kofi",
        "09-11 14:20",
        "none",
        'we only hash `env` listed in the task config... unless they use `env = "*"`. ask them?'
      ),
      f.reply(
        "frg-cust-01-root",
        "leo",
        "09-11 15:00",
        "none",
        'yes, `env = "*"` because they have 40+ vars they care about'
      ),
      f.ticket("FRG-640", "kofi", "09-11 15:10", "paraphrase", {
        title: '`env_ignore` patterns when env = "*"',
        assignee: "kofi",
        priority: "Medium",
        labels: ["cache", "customer-request"],
      }),
      f.pr(2140, "kofi", "09-14 10:00", "id", {
        title: "task config: env_ignore globs (FRG-640)",
        body: '`env_ignore = ["CI_*", "BUILD_ID"]`. Common CI vars ignored by default when env = "*".',
        branch: "kofi/frg-640-env-ignore",
        files: 3,
        adds: 64,
        dels: 4,
        commits: 1,
        reviewers: ["jess"],
      }),
      f.review(2140, "jess", "09-14 17:00", "approved"),
      f.merge(2140, "kofi", "09-15 08:00"),
      f.move("FRG-640", "linear-github", "09-15 08:00", "Done"),
      f.reply(
        "frg-cust-01-root",
        "leo",
        "09-16 13:00",
        "vague",
        "shipped in 0.31.5, told Quillstack. their hit rate went 3% → 71% overnight"
      ),
    ]
  ),
  story(
    {
      id: "frg-cust-02",
      org: "forgeline",
      title: "GitHub check shows 0% cache hits",
      family: "customer-relay",
      explicitness: "paraphrase",
      hardness: ["customer", "no-ticket-ref"],
    },
    [
      f.say(
        "help",
        "leo",
        "10-06 17:00",
        "none",
        "Harbor Labs: the Forgeline check on their PRs always says 'cache: 0% (0/38)' even though the logs show `HIT` for most tasks. Screenshot from them.",
        { key: "frg-cust-02-root", files: ["harbor-check.png"] }
      ),
      f.ticket("FRG-641", "vik", "10-07 04:30", "paraphrase", {
        title: "Check run summary counts remote hits as misses",
        text: "Summary only counts local hits. Harbor uses remote cache exclusively.",
        assignee: "vik",
        priority: "Medium",
        labels: ["github-app", "customer-request"],
      }),
      f.pr(2141, "vik", "10-07 06:00", "paraphrase", {
        title: "check summary: count remote + local hits",
        branch: "vik/check-summary-remote-hits",
        files: 2,
        adds: 12,
        dels: 5,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.review(2141, "kofi", "10-07 09:00", "approved"),
      f.merge(2141, "vik", "10-07 09:10"),
      f.move("FRG-641", "vik", "10-07 09:11", "Done"),
      f.reply(
        "frg-cust-02-root",
        "leo",
        "10-07 15:00",
        "vague",
        "fixed, told Harbor. now shows 34/38 on their latest pr"
      ),
    ]
  ),
  story(
    {
      id: "frg-cust-03",
      org: "forgeline",
      title: "Audit log export for SOC 2",
      family: "customer-relay",
      explicitness: "id",
      hardness: ["customer", "multi-pr", "long-gap"],
    },
    [
      f.say(
        "help",
        "leo",
        "10-13 15:00",
        "paraphrase",
        "Pendant's security team needs an audit log export (who changed tokens, members, project settings) for their SOC 2 audit in November. Is that something we have?",
        { key: "frg-cust-03-root" }
      ),
      f.reply(
        "frg-cust-03-root",
        "ana",
        "10-13 15:30",
        "none",
        "we log it but there's no export. making a ticket, we need this for enterprise anyway"
      ),
      f.ticket("FRG-642", "ana", "10-13 15:35", "paraphrase", {
        title: "Audit log: API + CSV export",
        text: "Pendant (SOC 2 audit, Nov). Events: token create/revoke, member add/remove/role, project settings.",
        assignee: "vik",
        priority: "High",
        project: "Enterprise",
        labels: ["enterprise", "customer-request"],
      }),
      f.pr(2142, "vik", "10-20 06:00", "id", {
        title: "audit log api: GET /v1/orgs/:id/audit-events (FRG-642)",
        body: "cursor pagination, filter by actor/type/date. csv via `Accept: text/csv`",
        branch: "vik/frg-642-audit-api",
        files: 6,
        adds: 240,
        dels: 10,
        commits: 4,
        reviewers: ["greg"],
      }),
      f.review(2142, "greg", "10-21 17:00", "approved"),
      f.merge(2142, "vik", "10-22 05:00"),
      f.pr("web#670", "ines", "10-23 10:00", "paraphrase", {
        title: "Org settings: audit log table + export button",
        branch: "ines/audit-log-ui",
        files: 4,
        adds: 170,
        dels: 0,
        commits: 2,
        reviewers: ["vik"],
      }),
      f.review("web#670", "vik", "10-23 12:00", "approved"),
      f.merge("web#670", "ines", "10-23 13:00"),
      f.move("FRG-642", "ana", "10-24 09:00", "Done"),
      f.reply(
        "frg-cust-03-root",
        "leo",
        "10-24 16:00",
        "vague",
        "sent Pendant the docs link, they exported 90 days and said that's exactly what the auditor wants"
      ),
    ]
  ),
  story(
    {
      id: "frg-cust-04",
      org: "forgeline",
      title: "Basic auth on preview environments",
      family: "customer-relay",
      explicitness: "id",
      hardness: ["customer", "chatter-in-thread"],
    },
    [
      f.say(
        "help",
        "leo",
        "11-02 16:00",
        "paraphrase",
        "Harbor Labs wants previews password protected. Their client demos happen on previews and someone found one via a search engine 😬",
        { key: "frg-cust-04-root" }
      ),
      f.ticket("FRG-643", "ana", "11-02 18:00", "paraphrase", {
        title: "Preview protection: basic auth per project",
        text: "Also add `X-Robots-Tag: noindex` on all previews regardless.",
        assignee: "vik",
        priority: "High",
        labels: ["previews", "customer-request"],
      }),
      f.pr(2143, "vik", "11-04 05:00", "id", {
        title: "previews: basic auth + noindex header (FRG-643)",
        branch: "vik/frg-643-preview-auth",
        files: 5,
        adds: 110,
        dels: 4,
        commits: 2,
        reviewers: ["noah"],
      }),
      f.review(2143, "noah", "11-04 09:00", "approved"),
      f.merge(2143, "vik", "11-04 09:20"),
      f.move("FRG-643", "linear-github", "11-04 09:20", "Done"),
      f.reply(
        "frg-cust-04-root",
        "leo",
        "11-04 14:00",
        "vague",
        "out now, Harbor turned it on for all 3 projects"
      ),
    ]
  ),
  story(
    {
      id: "frg-cust-05",
      org: "forgeline",
      title: "Install script fails on Alpine (musl)",
      family: "customer-relay",
      explicitness: "paraphrase",
      hardness: ["customer", "no-ticket-ref", "typos"],
    },
    [
      f.say(
        "help",
        "leo",
        "11-21 14:00",
        "none",
        "Quillstack moved their CI images to Alpine and `curl -fsSL https://get.forgeline.dev | sh` now fails:\n```\n/usr/local/bin/forge: not found\n```\nthe file is there, so I'm guessing a libc thing?",
        { key: "frg-cust-05-root" }
      ),
      f.reply(
        "frg-cust-05-root",
        "noah",
        "11-21 14:20",
        "paraphrase",
        "ya glibc binary on musl. we dont publish musl builds"
      ),
      f.ticket("OPS-110", "noah", "11-21 14:30", "paraphrase", {
        title: "publish x86_64/aarch64 musl builds + detect in install script",
        assignee: "noah",
        priority: "High",
        labels: ["release", "customer-request"],
      }),
      f.pr(2144, "noah", "11-23 10:00", "paraphrase", {
        title: "release: static musl targets, install.sh picks musl on alpine",
        body: "cross via cargo-zigbuild. install.sh checks `ldd --version 2>&1 | grep -q musl`",
        branch: "noah/musl-release",
        files: 3,
        adds: 58,
        dels: 6,
        commits: 2,
        reviewers: ["kofi"],
      }),
      f.review(2144, "kofi", "11-23 12:00", "approved"),
      f.merge(2144, "noah", "11-23 12:30"),
      f.move("OPS-110", "noah", "11-23 12:31", "Done"),
      f.reply(
        "frg-cust-05-root",
        "leo",
        "11-24 15:00",
        "vague",
        "shipped, told the customer. alpine install works for them now"
      ),
    ]
  ),
];
