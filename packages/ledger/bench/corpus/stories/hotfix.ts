import { story } from "../kit";
import { forge as f, tally as t } from "../orgs";

export const hotfix = [
  story(
    {
      id: "pay-hotfix-01",
      org: "tallyrail",
      title: "500s on payout detail for legacy payouts",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "vague-reply"],
    },
    [
      t.say(
        "eng",
        "sam",
        "09-03 10:09",
        "none",
        ":rotating_light: 500s on GET /v1/payouts/:id since 10:02, ~3% of requests\n```\nTypeError: Cannot read properties of undefined (reading 'currency')\n    at serializePayout (src/payouts/serialize.ts:44:31)\n    at /app/src/routes/payouts.ts:88:18\n```",
        { key: "pay-hotfix-01-root" }
      ),
      t.reply("pay-hotfix-01-root", "raj", "09-03 10:12", "vague", "looking"),
      t.reply(
        "pay-hotfix-01-root",
        "raj",
        "09-03 10:19",
        "paraphrase",
        "it's payouts created before march, they don't have `destination` populated, only `bank_account_id`. the serializer change yesterday assumed destination. hotfix coming"
      ),
      t.pr(940, "raj", "09-03 10:31", "paraphrase", {
        title:
          "Fall back to bank_account_id when payout destination is missing",
        body: "Legacy payouts (pre 2026-03) have no `destination` row. Serializer now reads `bank_account.currency` in that case. Added fixture for a legacy payout.",
        branch: "raj/hotfix-legacy-payout-serialize",
        files: 2,
        adds: 27,
        dels: 3,
        commits: 1,
        reviewers: ["mia"],
        labels: ["hotfix"],
      }),
      t.review(940, "mia", "09-03 10:35", "approved"),
      t.merge(940, "raj", "09-03 10:36"),
      t.deploy([940], "github-actions[bot]", "09-03 10:49"),
      t.reply(
        "pay-hotfix-01-root",
        "sam",
        "09-03 10:55",
        "none",
        "error rate back to 0"
      ),
      t.reply("pay-hotfix-01-root", "mia", "09-03 10:56", "none", ":pray:"),
    ]
  ),
  story(
    {
      id: "pay-hotfix-02",
      org: "tallyrail",
      title: "SSO login loop for Brightcart",
      family: "slack-hotfix",
      explicitness: "none",
      hardness: ["no-ticket-ref", "vague-reply", "customer"],
    },
    [
      t.say(
        "support",
        "dan",
        "09-17 15:03",
        "none",
        "Brightcart says three of their finance people can't get into the dashboard this afternoon. After the Okta screen they land on a white page and it keeps reloading. Their admin can still log in with a password.",
        { key: "pay-hotfix-02-root" }
      ),
      t.reply(
        "pay-hotfix-02-root",
        "tomas",
        "09-17 15:20",
        "none",
        "can they send a HAR file? or even just the URL they end up on"
      ),
      t.reply(
        "pay-hotfix-02-root",
        "dan",
        "09-17 15:41",
        "none",
        "They sent this: https://dashboard.tallyrail.com/auth/saml/callback?RelayState= (it flickers between that and /login)"
      ),
      t.reply(
        "pay-hotfix-02-root",
        "tomas",
        "09-17 15:44",
        "none",
        "empty RelayState! ok i know what it is 😅"
      ),
      t.pr("dash#420", "tomas", "09-17 16:10", "none", {
        title: "Default redirect when SAML RelayState is empty",
        body: "IdP-initiated logins from Okta tiles send an empty RelayState, we were redirecting to `''` → reload → loop. Now defaults to `/`.",
        branch: "tomas/saml-relaystate",
        files: 1,
        adds: 9,
        dels: 2,
        commits: 1,
        reviewers: ["ben"],
      }),
      t.review(
        "dash#420",
        "ben",
        "09-17 16:30",
        "approved",
        "also validate it's a relative path while you're there. open redirect otherwise"
      ),
      t.push(
        "dash#420",
        "tomas",
        "09-17 16:42",
        "only accept relative RelayState paths",
        ["src/auth/saml-callback.ts"]
      ),
      t.merge("dash#420", "tomas", "09-17 16:50"),
      t.deploy(["dash#420"], "github-actions[bot]", "09-17 17:05"),
      t.reply(
        "pay-hotfix-02-root",
        "tomas",
        "09-17 17:07",
        "vague",
        "should work now, can you ask them to try again from the okta tile?"
      ),
      t.reply(
        "pay-hotfix-02-root",
        "dan",
        "09-17 17:30",
        "vague",
        "Confirmed working, thank you Tomás!"
      ),
    ]
  ),
  story(
    {
      id: "pay-hotfix-03",
      org: "tallyrail",
      title: "Refund webhook amount in major units",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "typos"],
    },
    [
      t.say(
        "eng",
        "lena",
        "09-26 11:22",
        "paraphrase",
        "refund.created webhooks are sending amount in major units since tues 🤦 so 1999 cents goes out as 19.99. prob my serializer refactor. fixing rn",
        { key: "pay-hotfix-03-root" }
      ),
      t.reply(
        "pay-hotfix-03-root",
        "mia",
        "09-26 11:24",
        "none",
        "how many merchants consume refund webhooks?"
      ),
      t.reply(
        "pay-hotfix-03-root",
        "raj",
        "09-26 11:31",
        "none",
        "select count(distinct account_id) from webhook_endpoints where 'refund.created' = any(events) and disabled_at is null;\n→ 23"
      ),
      t.pr(941, "lena", "09-26 11:40", "paraphrase", {
        title: "refund events: amount back to integer minor units",
        body: "regression from the serializer refactor, refunds went through `toMajor()` by accident. added contract test that diffs event payload against the openapi schema",
        branch: "lena/refund-amount-minor",
        files: 3,
        adds: 55,
        dels: 4,
        commits: 1,
        reviewers: ["raj"],
      }),
      t.review(941, "raj", "09-26 11:52", "approved"),
      t.merge(941, "lena", "09-26 11:53"),
      t.deploy([941], "github-actions[bot]", "09-26 12:08"),
      t.reply(
        "pay-hotfix-03-root",
        "lena",
        "09-26 12:10",
        "vague",
        "fixd. dan we prob need to email the 23 about tue-fri"
      ),
      t.reply(
        "pay-hotfix-03-root",
        "dan",
        "09-26 12:35",
        "none",
        "Drafting it now, will share before sending."
      ),
    ]
  ),
  story(
    {
      id: "pay-hotfix-04",
      org: "tallyrail",
      title: "Non-idempotent migration breaks deploy",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "no-slack"],
    },
    [
      t.say(
        "deploys",
        "sam",
        "10-09 09:14",
        "none",
        'deploy blocked, migrate job failing:\n```\nerror: relation "payout_holds" already exists\n    at 0142_payout_holds.sql\n```\nit was half-applied on the 3am run',
        { key: "pay-hotfix-04-root" }
      ),
      t.reply(
        "pay-hotfix-04-root",
        "raj",
        "10-09 09:20",
        "vague",
        "mine, sorry. the index create failed after the table create, and we're not in a transaction because of CONCURRENTLY"
      ),
      t.pushMain(
        "api",
        "sam",
        "10-09 09:31",
        "paraphrase",
        "make 0142 payout_holds migration idempotent\n\nCREATE TABLE IF NOT EXISTS / CREATE INDEX CONCURRENTLY IF NOT EXISTS",
        ["migrations/0142_payout_holds.sql"]
      ),
      t.reply(
        "pay-hotfix-04-root",
        "sam",
        "10-09 09:44",
        "vague",
        "pushed straight to main, deploy green"
      ),
    ]
  ),
  story(
    {
      id: "pay-hotfix-05",
      org: "tallyrail",
      title: "Balance card shows NaN for new accounts",
      family: "slack-hotfix",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply", "long-gap"],
    },
    [
      t.say(
        "eng",
        "yuki",
        "10-16 23:50",
        "none",
        "Balances card shows `€NaN` for accounts that have never had a payout. Screenshot attached. I can look tomorrow (my) morning unless someone in EU wants it.",
        { key: "pay-hotfix-05-root", files: ["image.png"] }
      ),
      t.reply(
        "pay-hotfix-05-root",
        "tomas",
        "10-17 08:05",
        "vague",
        "i'll grab it ☕"
      ),
      t.pr("dash#421", "tomas", "10-17 08:40", "none", {
        title: "sum() of empty list returns 0",
        body: "`reduce` without initial value on [] throws/NaNs, we had a try/catch swallowing it",
        branch: "tomas/empty-sum",
        files: 2,
        adds: 8,
        dels: 5,
        commits: 1,
        reviewers: ["yuki"],
      }),
      t.review("dash#421", "yuki", "10-17 08:58", "approved", "Thanks!"),
      t.merge("dash#421", "tomas", "10-17 09:00"),
      t.reply("pay-hotfix-05-root", "tomas", "10-17 09:02", "vague", "done"),
    ]
  ),
  story(
    {
      id: "pay-hotfix-06",
      org: "tallyrail",
      title: "Checkout shows zero total with discount codes",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "customer"],
    },
    [
      t.say(
        "eng",
        "priya",
        "11-06 16:20",
        "none",
        "Loopmarket just pinged me, their checkout page says 'Pay €0.00' when a promo code is applied but then charges the right amount?? pls someone look, they have a campaign tmrw",
        { key: "pay-hotfix-06-root" }
      ),
      t.reply(
        "pay-hotfix-06-root",
        "raj",
        "11-06 16:34",
        "paraphrase",
        "the hosted page renders `amount_subtotal - amount_discount` but for percent coupons amount_discount is null until finalize, and null coerces to... wait no, it shows 0 because we use `amount_subtotal` from the *line items* which is 0 for their bundle SKU. ugh. looking"
      ),
      t.reply(
        "pay-hotfix-06-root",
        "raj",
        "11-06 17:05",
        "paraphrase",
        "ok it should just display `amount_total`, which is already correct server-side"
      ),
      t.pr(942, "raj", "11-06 17:20", "paraphrase", {
        title: "Hosted checkout: display amount_total instead of recomputing",
        body: "The page was recomputing the total from line items. For bundle SKUs line item subtotal is 0 and the price sits on the bundle. Use the server-computed `amount_total`.",
        branch: "raj/checkout-display-total",
        files: 2,
        adds: 12,
        dels: 19,
        commits: 1,
        reviewers: ["tomas"],
      }),
      t.review(942, "tomas", "11-06 17:31", "approved"),
      t.merge(942, "raj", "11-06 17:35"),
      t.deploy([942], "github-actions[bot]", "11-06 17:52"),
      t.reply(
        "pay-hotfix-06-root",
        "priya",
        "11-06 18:01",
        "vague",
        "they confirmed it looks right now, thank u raj"
      ),
    ]
  ),
  story(
    {
      id: "frg-hotfix-01",
      org: "forgeline",
      title: "Panic on workspaces with zero packages",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "customer"],
    },
    [
      f.say(
        "help",
        "leo",
        "09-08 14:30",
        "none",
        "Quillstack reports `forge run build` crashing on a fresh repo:\n```\nthread 'main' panicked at 'index out of bounds: the len is 0 but the index is 0', crates/cli/src/graph.rs:212:18\nnote: run with `RUST_BACKTRACE=1` environment variable to display a backtrace\n```\nthey're on 0.31.2, macOS arm64. their forge.toml has `workspaces = [\"packages/*\"]` but packages/ is empty right now",
        { key: "frg-hotfix-01-root" }
      ),
      f.reply(
        "frg-hotfix-01-root",
        "kofi",
        "09-08 14:41",
        "paraphrase",
        "yep, we index `roots[0]` assuming at least one package. easy fix, and we should print a warning instead"
      ),
      f.pr(2040, "kofi", "09-08 15:12", "paraphrase", {
        title: "graph: don't panic when workspace globs match nothing",
        body: 'warn: `workspaces glob "packages/*" matched no packages` and run root tasks only.',
        branch: "kofi/empty-workspace-panic",
        files: 2,
        adds: 34,
        dels: 3,
        commits: 1,
        reviewers: ["marta"],
      }),
      f.review(
        2040,
        "marta",
        "09-08 15:30",
        "approved",
        "lgtm! learned something about globset today"
      ),
      f.merge(2040, "kofi", "09-08 15:40"),
      f.say(
        "releases",
        "relbot",
        "09-08 16:05",
        "paraphrase",
        "forge v0.31.3 released\n• graph: don't panic when workspace globs match nothing (#2040)"
      ),
      f.reply(
        "frg-hotfix-01-root",
        "leo",
        "09-08 16:20",
        "vague",
        "told them to `forge self-update`, they're unblocked 👍"
      ),
    ]
  ),
  story(
    {
      id: "frg-hotfix-02",
      org: "forgeline",
      title: "Expiring TLS cert on cache endpoint",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "typos"],
    },
    [
      f.say(
        "dev",
        "noah",
        "09-29 07:50",
        "paraphrase",
        "cert on cache.forgeline.dev expires in 2 days, cert-manager hasnt renewed\n```\nkubectl describe certificate cache-tls -n edge\n  Reason: Failed  Message: Issuing certificate as Secret does not exist\n  ... dns01 challenge: solver not found for domain\n```\nlooking",
        { key: "frg-hotfix-02-root" }
      ),
      f.reply(
        "frg-hotfix-02-root",
        "greg",
        "09-29 08:30",
        "none",
        "That issuer was renamed when we moved DNS to Cloudflare in July, I'd bet the Certificate still points at the old Route53 ClusterIssuer."
      ),
      f.reply(
        "frg-hotfix-02-root",
        "noah",
        "09-29 08:44",
        "vague",
        "ya thats it"
      ),
      f.pr(2041, "noah", "09-29 09:02", "paraphrase", {
        title: "edge: point cache-tls at cloudflare dns01 issuer",
        branch: "noah/cache-tls-issuer",
        files: 1,
        adds: 2,
        dels: 2,
        commits: 1,
      }),
      f.merge(2041, "noah", "09-29 09:05"),
      f.reply(
        "frg-hotfix-02-root",
        "noah",
        "09-29 09:40",
        "vague",
        "renewed, valid till dec 28"
      ),
    ]
  ),
  story(
    {
      id: "frg-hotfix-03",
      org: "forgeline",
      title: "Login page 404 after Next upgrade",
      family: "slack-hotfix",
      explicitness: "vague",
      hardness: ["no-ticket-ref", "vague-reply"],
    },
    [
      f.say(
        "dev",
        "ines",
        "10-14 17:12",
        "none",
        "uhh /login is 404ing on prod?? :scream:",
        { key: "frg-hotfix-03-root" }
      ),
      f.reply("frg-hotfix-03-root", "vik", "10-14 17:13", "none", "since when"),
      f.reply(
        "frg-hotfix-03-root",
        "ines",
        "10-14 17:14",
        "none",
        "last deploy, 16:50. the middleware matcher changed in next 15.2 i think"
      ),
      f.pr("web#620", "ines", "10-14 17:25", "none", {
        title: "middleware: explicit matcher for auth routes",
        body: "Next 15.2 no longer matches `/(login|signup)` the old way.",
        branch: "ines/fix-auth-matcher",
        files: 1,
        adds: 4,
        dels: 1,
        commits: 1,
        reviewers: ["vik"],
      }),
      f.review("web#620", "vik", "10-14 17:27", "approved"),
      f.merge("web#620", "ines", "10-14 17:28"),
      f.deploy(["web#620"], "github-actions[bot]", "10-14 17:36"),
      f.reply(
        "frg-hotfix-03-root",
        "ines",
        "10-14 17:37",
        "vague",
        "back :pray: sorry"
      ),
    ]
  ),
  story(
    {
      id: "frg-hotfix-04",
      org: "forgeline",
      title: "Preview worker OOM on large tarballs",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref"],
    },
    [
      f.say(
        "dev",
        "vik",
        "10-30 06:10",
        "none",
        "previews stuck in queued. worker pods OOMKilled, restarting every ~2min",
        { key: "frg-hotfix-04-root" }
      ),
      f.reply(
        "frg-hotfix-04-root",
        "vik",
        "10-30 06:12",
        "none",
        "one project uploads 1.8GB tarballs (their node_modules is in there lol)"
      ),
      f.reply(
        "frg-hotfix-04-root",
        "vik",
        "10-30 06:13",
        "paraphrase",
        "we buffer the whole tarball b4 extracting. switching to streaming"
      ),
      f.pr(2042, "vik", "10-30 07:20", "paraphrase", {
        title: "preview worker: stream tar extraction from S3",
        body: "pipe S3 GetObject stream → gunzip → tar extract. mem flat at ~120MB on the 1.8GB upload. also reject uploads > 2GB with a clear error",
        branch: "vik/stream-preview-tarball",
        files: 3,
        adds: 66,
        dels: 29,
        commits: 2,
        reviewers: ["noah"],
      }),
      f.review(2042, "noah", "10-30 08:01", "approved", "k"),
      f.merge(2042, "vik", "10-30 08:03"),
      f.deploy([2042], "noah", "10-30 08:20"),
      f.reply(
        "frg-hotfix-04-root",
        "noah",
        "10-30 08:25",
        "none",
        "queue drained"
      ),
    ]
  ),
  story(
    {
      id: "frg-hotfix-05",
      org: "forgeline",
      title: "Windows path separators split cache keys",
      family: "slack-hotfix",
      explicitness: "paraphrase",
      hardness: ["no-ticket-ref", "cross-channel"],
    },
    [
      f.say(
        "help",
        "hana",
        "11-19 13:10",
        "paraphrase",
        "Forum post from a Windows user: 'CI on Linux and local on Windows never share cache hits even with identical sources'. They attached two `forge why` outputs and every input path differs only by `\\` vs `/`.",
        { key: "frg-hotfix-05-root" }
      ),
      f.say(
        "dev",
        "kofi",
        "11-19 13:40",
        "paraphrase",
        "we hash the os path string, not a normalized one. windows users have been getting zero cross-platform hits forever i guess"
      ),
      f.pr(2043, "kofi", "11-19 15:00", "paraphrase", {
        title: "hash: normalize path separators before hashing inputs",
        body: "Inputs are now hashed with forward slashes. This changes every key on Windows (one-time miss), unchanged on unix.",
        branch: "kofi/normalize-sep",
        files: 2,
        adds: 18,
        dels: 4,
        commits: 1,
        reviewers: ["jess"],
      }),
      f.review(
        2043,
        "jess",
        "11-19 17:45",
        "approved",
        "one-time miss is fine, put it in the changelog"
      ),
      f.merge(2043, "kofi", "11-20 09:00"),
      f.reply(
        "frg-hotfix-05-root",
        "hana",
        "11-20 11:00",
        "vague",
        "Replied on the forum, fix will be in the next release."
      ),
    ]
  ),
];
