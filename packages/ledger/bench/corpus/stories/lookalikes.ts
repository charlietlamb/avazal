import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const lookalikes = [
  story(
    {
      id: "pay-look-01a",
      org: "tallyrail",
      title: "Checkout tax rounding per line item",
      family: "lookalike",
      explicitness: "paraphrase",
      hardness: ["lookalike", "vague-reply", "no-ticket-ref"],
    },
    [
      t.ticket("PAY-420", "priya", "10-19 17:00", "none", {
        title: "Checkout: tax rounded per line instead of on the total",
        text: "Brightcart's 3-item cart with 19% VAT shows €0.01 more tax than their ERP. We round each line's tax then sum; they sum then round.",
        assignee: "raj",
        priority: "Medium",
        labels: ["checkout", "tax"],
      }),
      t.say(
        "eng",
        "raj",
        "10-20 10:00",
        "paraphrase",
        "on the checkout rounding: do we want round-then-sum or sum-then-round as the default? EU invoices legally can go either way, but merchants' ERPs mostly sum first",
        { key: "pay-look-01a-q" }
      ),
      t.reply(
        "pay-look-01a-q",
        "priya",
        "10-20 13:10",
        "vague",
        "sum first, and make it a setting if anyone complains"
      ),
      t.pr(1020, "raj", "10-21 11:00", "paraphrase", {
        title: "Checkout sessions: compute tax on the cart total, then round",
        body: "Line items keep an unrounded tax amount for display; the session total rounds once. Account setting `tax_rounding: 'total' | 'line'` defaults to total for new accounts, line for existing ones until they opt in.",
        branch: "raj/checkout-tax-round-total",
        files: 5,
        adds: 130,
        dels: 40,
        commits: 3,
        reviewers: ["lena"],
      }),
      t.review(1020, "lena", "10-21 15:00", "approved"),
      t.merge(1020, "raj", "10-21 15:30"),
      t.reply(
        "pay-look-01a-q",
        "raj",
        "10-21 15:31",
        "vague",
        "merged, existing accounts unchanged unless they flip it"
      ),
      t.move("PAY-420", "raj", "10-21 15:40", "Done"),
    ]
  ),
  story(
    {
      id: "pay-look-01b",
      org: "tallyrail",
      title: "Invoice PDF totals off by a cent",
      family: "lookalike",
      explicitness: "paraphrase",
      hardness: ["lookalike", "vague-reply", "typos", "no-ticket-ref"],
    },
    [
      t.ticket("PAY-421", "dan", "10-20 09:30", "none", {
        title: "Invoice PDF subtotal + tax doesn't equal total",
        text: "Kettle & Co's accountant flagged invoice INV-2026-0912: subtotal 84.03 + tax 15.97 = 100.00 but PDF says 99.99.",
        assignee: "lena",
        priority: "Medium",
        labels: ["invoicing"],
      }),
      t.say(
        "eng",
        "lena",
        "10-20 11:15",
        "paraphrase",
        "the invoice rounding one is diffrent from raj's btw. pdf renderer formats each number with toFixed(2) from floats, total is computed from the unrounded floats. so its a display bug not a calc bug",
        { key: "pay-look-01b-q" }
      ),
      t.reply(
        "pay-look-01b-q",
        "raj",
        "10-20 11:20",
        "none",
        "ah ok, yeah keep them separate"
      ),
      t.pr(1021, "lena", "10-20 16:40", "paraphrase", {
        title: "invoice pdf: render from integer minor units",
        body: "pdf template got floats from `amount / 100`. now passes minor units and formats w Intl.NumberFormat. total = sum of rendered lines",
        branch: "lena/invoice-pdf-minor-units",
        files: 3,
        adds: 45,
        dels: 30,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(1021, "raj", "10-21 09:00", "approved"),
      t.merge(1021, "lena", "10-21 09:20"),
      t.reply("pay-look-01b-q", "lena", "10-21 09:21", "vague", "merged mine"),
      t.move("PAY-421", "lena", "10-21 09:22", "Done"),
    ]
  ),
  story(
    {
      id: "pay-look-02a",
      org: "tallyrail",
      title: "Webhook retry backoff schedule",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike"],
    },
    [
      t.ticket("PAY-422", "sam", "11-09 10:00", "none", {
        title: "Webhook retries: exponential backoff up to 3 days",
        text: "Today: 5 retries 1 min apart, then give up. Endpoints down for an hour lose events. New: 16 attempts, backoff 2^n min capped at 6h, total ~3 days.",
        assignee: "sam",
        priority: "High",
        labels: ["webhooks", "reliability"],
      }),
      t.pr(1022, "sam", "11-10 14:00", "id", {
        title: "PAY-422 webhook retry schedule",
        body: "attempt n waits min(2^n minutes, 6h) + 10% jitter. Endpoint is auto-disabled after the last failure with an email to the account owner.",
        branch: "sam/pay-422-webhook-backoff",
        files: 4,
        adds: 90,
        dels: 20,
        commits: 2,
        reviewers: ["raj"],
      }),
      t.say(
        "eng",
        "sam",
        "11-10 14:05",
        "vague",
        "retry pr up for whoever has a minute. the webhook one, not oscar's"
      ),
      t.review(1022, "raj", "11-11 10:00", "approved"),
      t.merge(1022, "sam", "11-11 10:20"),
      t.move("PAY-422", "linear-github", "11-11 10:20", "Done"),
    ]
  ),
  story(
    {
      id: "pay-look-02b",
      org: "tallyrail",
      title: "Retry payouts after bank rejection",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike", "vague-reply"],
    },
    [
      t.ticket("PAY-423", "mia", "11-09 11:30", "none", {
        title: "Retry payout once after soft bank rejection (R01 / AC04)",
        text: "Some rejections are temporary (insufficient funds at the intermediary, account temporarily blocked). Retry once after 24h for these codes only.",
        assignee: "oscar",
        priority: "Medium",
        labels: ["payouts"],
      }),
      t.say(
        "eng",
        "oscar",
        "11-10 09:00",
        "id",
        "for PAY-423, which return codes count as soft? I have R01 and AC04 from the ticket, is MS03 one too?",
        { key: "pay-look-02b-q" }
      ),
      t.reply(
        "pay-look-02b-q",
        "lena",
        "11-10 09:20",
        "none",
        "MS03 is 'reason not specified', i wouldnt retry that. R01 + AC04 + AM04 imo"
      ),
      t.reply(
        "pay-look-02b-q",
        "mia",
        "11-10 09:30",
        "none",
        "go with lena's list"
      ),
      t.pr(1023, "oscar", "11-12 13:00", "paraphrase", {
        title: "Retry payouts once after soft bank return codes",
        body: "Codes: R01, AC04, AM04. Retry is scheduled 24h later, only once, and only if the bank account hasn't changed in the meantime.",
        branch: "oscar/payout-soft-reject-retry",
        files: 4,
        adds: 102,
        dels: 6,
        commits: 3,
        reviewers: ["lena"],
      }),
      t.review(
        1023,
        "lena",
        "11-12 16:00",
        "changes_requested",
        "if the acct was updated we should notify instead of silently not retrying"
      ),
      t.push(
        1023,
        "oscar",
        "11-13 09:30",
        "send payout.retry_skipped event when bank account changed",
        ["src/payouts/retry.ts"]
      ),
      t.review(1023, "lena", "11-13 11:00", "approved"),
      t.merge(1023, "oscar", "11-13 11:15"),
      t.reply(
        "pay-look-02b-q",
        "oscar",
        "11-13 11:16",
        "vague",
        "merged, thanks both!"
      ),
      t.move("PAY-423", "oscar", "11-13 11:20", "Done"),
    ]
  ),
  story(
    {
      id: "pay-look-03a",
      org: "tallyrail",
      title: "Disputes CSV export",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike", "relative-ref"],
    },
    [
      t.ticket("DASH-160", "priya", "09-28 14:00", "none", {
        title: "Export disputes to CSV",
        text: "Risk team at Loopmarket wants a monthly export of disputes with reason code and evidence due date.",
        assignee: "tomas",
        priority: "Medium",
        labels: ["dashboard", "exports"],
      }),
      t.pr("dash#460", "tomas", "09-30 15:00", "id", {
        title: "disputes CSV export (DASH-160)",
        body: "reuses the export button from payouts. columns: id, charge, amount, reason, status, evidence_due_by",
        branch: "tomas/dash-160-disputes-export",
        files: 3,
        adds: 60,
        dels: 2,
        commits: 1,
        reviewers: ["yuki"],
      }),
      t.say(
        "eng",
        "yuki",
        "10-01 00:50",
        "vague",
        "Tomás, your export PR from yesterday and mine both add an `ExportButton` variant. Should we merge yours first and I rebase?",
        { key: "pay-look-03-q" }
      ),
      t.reply(
        "pay-look-03-q",
        "tomas",
        "10-01 08:10",
        "vague",
        "yes mine's tiny, merging now"
      ),
      t.review("dash#460", "yuki", "10-01 08:00", "approved"),
      t.merge("dash#460", "tomas", "10-01 08:12"),
      t.move("DASH-160", "linear-github", "10-01 08:12", "Done"),
    ]
  ),
  story(
    {
      id: "pay-look-03b",
      org: "tallyrail",
      title: "Customers CSV export",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike", "chatter-in-thread"],
    },
    [
      t.ticket("DASH-161", "fatima", "09-29 09:00", "none", {
        title: "Export customers list to CSV",
        assignee: "yuki",
        priority: "Low",
        labels: ["dashboard", "exports"],
      }),
      t.pr("dash#461", "yuki", "09-30 02:00", "id", {
        title: "DASH-161 customers export",
        body: "1. export button on customers page\n2. columns: id, name, email, created, total spend\n3. respects current search filter",
        branch: "yuki/dash-161-customers-export",
        files: 3,
        adds: 70,
        dels: 4,
        commits: 2,
        reviewers: ["tomas"],
      }),
      t.reply(
        "pay-look-03-q",
        "yuki",
        "10-01 08:30",
        "vague",
        "rebased mine on top, conflicts were only in ExportButton"
      ),
      t.review("dash#461", "tomas", "10-01 09:30", "approved"),
      t.merge("dash#461", "yuki", "10-02 00:30"),
      t.move("DASH-161", "linear-github", "10-02 00:30", "Done"),
    ]
  ),
  story(
    {
      id: "frg-look-01a",
      org: "forgeline",
      title: "Delete preview environments when PR closes",
      family: "lookalike",
      explicitness: "paraphrase",
      hardness: ["lookalike", "no-ticket-ref"],
    },
    [
      f.ticket("FRG-620", "ana", "10-26 15:00", "none", {
        title: "Tear down preview env when the PR is closed or merged",
        text: "Right now they wait for TTL. Customers pay for idle previews.",
        assignee: "vik",
        priority: "High",
        labels: ["previews", "billing"],
      }),
      f.pr(2120, "vik", "10-28 06:00", "paraphrase", {
        title: "previews: teardown on pull_request.closed webhook",
        body: "handles closed + merged. idempotent, re-delivery safe. keeps logs 7d",
        branch: "vik/preview-teardown-on-close",
        files: 4,
        adds: 88,
        dels: 3,
        commits: 2,
        reviewers: ["noah"],
      }),
      f.say(
        "dev",
        "vik",
        "10-28 06:05",
        "vague",
        "preview cleanup pr up. noah this one is the app-side one, not your dns thing"
      ),
      f.review(2120, "noah", "10-28 09:00", "approved"),
      f.merge(2120, "vik", "10-28 09:30"),
      f.move("FRG-620", "vik", "10-28 09:35", "Done"),
    ]
  ),
  story(
    {
      id: "frg-look-01b",
      org: "forgeline",
      title: "Orphaned preview DNS records cleanup",
      family: "lookalike",
      explicitness: "paraphrase",
      hardness: ["lookalike", "typos", "no-ticket-ref"],
    },
    [
      f.ticket("OPS-100", "noah", "10-27 08:00", "none", {
        title: "orphaned preview dns records in cloudflare",
        text: "~11k CNAMEs under preview.forgeline.dev point to deleted envs. we're near the zone record limit",
        assignee: "noah",
        priority: "High",
        labels: ["infra"],
      }),
      f.say(
        "dev",
        "noah",
        "10-27 08:10",
        "paraphrase",
        "preview cleanup on the dns side: we never delete the cname when env is reaped. writing a sweeper + fixing the reaper",
        { key: "frg-look-01b-root" }
      ),
      f.reply(
        "frg-look-01b-root",
        "greg",
        "10-27 14:00",
        "none",
        "Use the Cloudflare batch API, the per-record delete will hit rate limits at 11k."
      ),
      f.pr(2121, "noah", "10-29 09:00", "paraphrase", {
        title: "reaper deletes cname, one-off sweeper for orphans",
        branch: "noah/preview-dns-cleanup",
        files: 3,
        adds: 70,
        dels: 2,
        commits: 2,
        reviewers: ["greg"],
      }),
      f.review(2121, "greg", "10-29 16:00", "approved"),
      f.merge(2121, "noah", "10-29 16:10"),
      f.reply(
        "frg-look-01b-root",
        "noah",
        "10-30 08:00",
        "vague",
        "sweeper done, 11,204 recrods deleted"
      ),
      f.move("OPS-100", "noah", "10-30 08:01", "Done"),
    ]
  ),
  story(
    {
      id: "frg-look-02a",
      org: "forgeline",
      title: "Lockfile in cache key for install tasks",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike"],
    },
    [
      f.ticket("FRG-621", "jess", "11-04 18:00", "none", {
        title: "Cache key for `install` tasks should include the lockfile hash",
        text: "We hash package.json only. Bumping a transitive dep in pnpm-lock.yaml restores a stale node_modules.",
        assignee: "jess",
        priority: "High",
        labels: ["cache", "bug"],
      }),
      f.pr(2122, "jess", "11-05 20:00", "id", {
        title: "cache key: include lockfile for install-like tasks (FRG-621)",
        body: "Detects pnpm-lock.yaml / package-lock.json / yarn.lock / bun.lock in the package or workspace root.",
        branch: "jess/frg-621-lockfile-key",
        files: 3,
        adds: 50,
        dels: 6,
        commits: 1,
        reviewers: ["kofi"],
      }),
      f.say(
        "dev",
        "jess",
        "11-05 20:05",
        "vague",
        "cache key pr #1 of the two (the lockfile one). kofi pls"
      ),
      f.review(2122, "kofi", "11-06 09:00", "approved"),
      f.merge(2122, "jess", "11-06 16:00"),
      f.move("FRG-621", "linear-github", "11-06 16:00", "Done"),
    ]
  ),
  story(
    {
      id: "frg-look-02b",
      org: "forgeline",
      title: "Cache key collision for same task name across packages",
      family: "lookalike",
      explicitness: "id",
      hardness: ["lookalike", "vague-reply"],
    },
    [
      f.ticket("FRG-622", "kofi", "11-05 10:00", "none", {
        title:
          "Cache key collision: `build` in packages/a and packages/b share a key when inputs are identical",
        text: "Two packages with identical sources (generated clients) restore each other's outputs into the wrong dir.",
        assignee: "marta",
        priority: "High",
        labels: ["cache", "bug"],
      }),
      f.pr(2123, "marta", "11-06 11:00", "paraphrase", {
        title: "include package path in task cache key",
        body: "ptal — one line in the key builder plus a test with two identical packages",
        branch: "marta/task-key-package-path",
        files: 2,
        adds: 30,
        dels: 1,
        commits: 1,
        reviewers: ["kofi", "jess"],
      }),
      f.say(
        "dev",
        "marta",
        "11-06 11:02",
        "vague",
        "my cache key one is up too! it'll conflict with jess's in keys.rs probably",
        { key: "frg-look-02b-root" }
      ),
      f.reply(
        "frg-look-02b-root",
        "jess",
        "11-06 16:10",
        "vague",
        "merged mine, rebase and you're good"
      ),
      f.review(2123, "kofi", "11-07 09:00", "approved"),
      f.merge(2123, "marta", "11-07 09:30"),
      f.move("FRG-622", "marta", "11-07 09:31", "Done"),
    ]
  ),
];
