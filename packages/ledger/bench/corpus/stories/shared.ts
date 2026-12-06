import { shared } from "../kit";
import { forge as f, tally as t } from "../orgs";
import type { Shared } from "../types";

export const shareds: readonly Shared[] = [
  shared(
    {
      id: "shared/pay-standup-raj-0916",
      org: "tallyrail",
      kind: "standup",
      touches: ["pay-canon-03", "pay-many-01", "pay-regress-01"],
    },
    t.say(
      "eng",
      "raj",
      "09-16 08:55",
      "paraphrase",
      "y: wrote up the webhook signing ticket, answered oscar's raw body question. fx cache is behaving since the fixing-time change\nt: multi currency schema pr, then start on signing impl"
    )
  ),
  shared(
    {
      id: "shared/pay-standup-mia-0926",
      org: "tallyrail",
      kind: "standup",
      touches: ["pay-hotfix-03", "pay-cross-01", "pay-many-01"],
    },
    t.say(
      "eng",
      "mia",
      "09-26 16:00",
      "vague",
      "end of week: refund amounts hotfix out (lena), the double email thing is gone, raj's ledger posting change merged. quiet weekend pls 🙏"
    )
  ),
  shared(
    {
      id: "shared/pay-deploy-1007",
      org: "tallyrail",
      kind: "deploy-digest",
      touches: ["pay-canon-04", "pay-many-01", "pay-late-01"],
    },
    t.say(
      "deploys",
      "shipbot",
      "10-07 15:05",
      "id",
      "Production deploy finished (api 4c1d9e2, dashboard 81aa07f)\n• tallyrail/api#1003 GET /v1/balance returns an array of currency balances — raj\n• tallyrail/api#902 PAY-302: token bucket rate limit on checkout session create — sam\n• tallyrail/dashboard#430 DASH-130 export all payout statuses, failed in own section — yuki"
    )
  ),
  shared(
    {
      id: "shared/pay-deploy-1014",
      org: "tallyrail",
      kind: "deploy-digest",
      touches: ["pay-agent-03", "pay-regress-02", "pay-agent-02"],
    },
    t.say(
      "deploys",
      "shipbot",
      "10-14 16:00",
      "id",
      "Production deploy finished (api 9be03f1)\n• tallyrail/api#1062 PAY-461 estimated_arrival_date for SEPA, FPS, ACH — raj\n• tallyrail/api#982 Deliver webhooks in batches of up to 20 per endpoint — sam\n• tallyrail/api#1061 Remove unused FX helpers — patchwork-agent[bot]"
    )
  ),
  shared(
    {
      id: "shared/pay-weekly-priya-1024",
      org: "tallyrail",
      kind: "weekly-summary",
      touches: ["pay-vague-03", "pay-look-01a", "pay-look-01b", "pay-cross-02"],
    },
    t.say(
      "eng",
      "priya",
      "10-24 17:30",
      "paraphrase",
      "weekly notes for the board update, correct me if wrong:\n- holds now auto-release for verified accounts\n- both rounding bugs fixed (checkout tax + invoice pdf)\n- audit log table partitioned, ~380GB back\n- webhook ordering issue from last week resolved, Kettle happy again"
    )
  ),
  shared(
    {
      id: "shared/pay-deploy-1106",
      org: "tallyrail",
      kind: "deploy-digest",
      touches: ["pay-hotfix-06", "pay-cust-04", "pay-cross-03"],
    },
    t.say(
      "deploys",
      "shipbot",
      "11-06 18:30",
      "id",
      "Production deploy finished (api e07b2c4)\n• tallyrail/api#942 Hosted checkout: display amount_total instead of recomputing — raj\n• tallyrail/api#1042 Store and send phone numbers in E.164 — raj\n• tallyrail/api#1082 invoice pdf: de, fr, es translations — lena"
    )
  ),
  shared(
    {
      id: "shared/pay-standup-lena-1113",
      org: "tallyrail",
      kind: "standup",
      touches: ["pay-look-02b", "pay-look-02a", "pay-many-01"],
    },
    t.say(
      "eng",
      "lena",
      "11-13 08:50",
      "vague",
      "y: reviewed oscars retry thing (left changes), looked at a multi currency edge case w negative balances. t: sams backoff pr if nobody grabbed it"
    )
  ),
  shared(
    {
      id: "shared/pay-standup-yuki-1118",
      org: "tallyrail",
      kind: "standup",
      touches: ["pay-many-02", "pay-cust-05", "pay-regress-03"],
    },
    t.say(
      "eng",
      "yuki",
      "11-18 01:30",
      "paraphrase",
      "Yesterday:\n1. a11y labels on checkout settings merged\n2. Apple Pay domains PR up\nToday:\n1. contrast fix\n2. look at whether customer search needs the same unaccent treatment on emails"
    )
  ),
  shared(
    {
      id: "shared/frg-release-0320",
      org: "forgeline",
      kind: "deploy-digest",
      touches: ["frg-two-01", "frg-agent-01", "frg-revert-01"],
    },
    f.say(
      "releases",
      "relbot",
      "09-30 16:00",
      "id",
      'forge v0.32.0 released\n• run: --json summary, exit 1 when any task skipped by failure (#2100)\n• Bump clap to 4.5 and resolve deprecations (#2160)\n• Revert "hash inputs in parallel with rayon" (#2081)'
    )
  ),
  shared(
    {
      id: "shared/frg-standup-kofi-1021",
      org: "forgeline",
      kind: "standup",
      touches: ["frg-dup-01", "frg-canon-05", "frg-late-01"],
    },
    f.say(
      "dev",
      "kofi",
      "10-21 10:00",
      "paraphrase",
      "y: ctrl+c during uploads fix, reviewed marta's device code endpoints\nt: catalog: protocol support, then reviews"
    )
  ),
  shared(
    {
      id: "shared/frg-weekly-ana-1017",
      org: "forgeline",
      kind: "weekly-summary",
      touches: [
        "frg-noticket-03",
        "frg-late-01",
        "frg-agent-02",
        "frg-regress-01",
      ],
    },
    f.say(
      "dev",
      "ana",
      "10-17 18:00",
      "paraphrase",
      "week: cache miss explainer landed (huge, ty jess). pnpm catalogs next week. bot did the zsh completions. preview slugs shipped + redirect for old links. good week"
    )
  ),
  shared(
    {
      id: "shared/frg-standup-noah-1030",
      org: "forgeline",
      kind: "standup",
      touches: ["frg-look-01b", "frg-hotfix-04", "frg-look-01a"],
    },
    f.say(
      "dev",
      "noah",
      "10-30 09:00",
      "vague",
      "y dns sweeper + reviewed vik's teardown thing, this morning the worker oom. t sleep lol"
    )
  ),
  shared(
    {
      id: "shared/frg-standup-vik-1105",
      org: "forgeline",
      kind: "standup",
      touches: ["frg-cust-04", "frg-cross-02", "frg-vague-03"],
    },
    f.say(
      "dev",
      "vik",
      "11-05 05:30",
      "paraphrase",
      "y: preview basic auth live, minutes double count fixed. t: start on azure sso ticket"
    )
  ),
  shared(
    {
      id: "shared/frg-release-0341",
      org: "forgeline",
      kind: "deploy-digest",
      touches: [
        "frg-regress-03",
        "frg-hotfix-05",
        "frg-look-02a",
        "frg-look-02b",
      ],
    },
    f.say(
      "releases",
      "relbot",
      "11-20 16:00",
      "id",
      "forge v0.34.1 released\n• cache: include encoding in artifact key, fall back to gzip for old clients (#2087)\n• hash: normalize path separators before hashing inputs (#2043)\n• cache key: include lockfile for install-like tasks (FRG-621) (#2122)\n• include package path in task cache key (#2123)"
    )
  ),
];
