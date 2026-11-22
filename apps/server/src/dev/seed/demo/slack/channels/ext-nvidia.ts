import { docLink } from "../cards";
import type { Entry } from "../script";

export const extNvidia: readonly Entry[] = [
  [
    14,
    "15:00",
    "charlie",
    "Welcome to the shared channel, everyone. @ana @olive @raj @keiko, this is where we'll cover rollout questions for your 40 teams. Sarah is your day-to-day contact, Daniel and Tom are engineering.",
    {
      pin: true,
      rx: [
        ["wave", "ana", "olive", "raj", "keiko"],
        ["rocket", "sarah"],
      ],
    },
  ],
  [
    14,
    "15:20",
    "ana",
    "Thanks Charlie. Our priorities for the next six weeks: SSO + SCIM for the pilot teams, an audit trail Keiko's compliance team can sign off, and a cleaner drawdown story for finance.",
    { rx: [["pushpin", "sarah"]] },
  ],
  [
    14,
    "15:35",
    "sarah",
    "Perfect. I'll keep a live list of all three in our request tracker and share status here weekly.",
  ],
  [
    13,
    "10:10",
    "keiko",
    "Quick question on SCIM: do you support group push for nested groups? Our Okta groups are three levels deep for some org units.",
    {
      replies: [
        [
          4,
          "daniel",
          "We flatten nested groups when mapping to billing roles, and we resolve membership at provisioning time.",
        ],
        [
          9,
          "keiko",
          "That's good enough as long as the flatten order is deterministic.",
        ],
        [13, "daniel", "It is, ordered by group id. I'll document it."],
      ],
    },
  ],
  [
    13,
    "11:30",
    "raj",
    "From the billing engineering side we'd like to see usage events and credit grants queryable by cost centre. Is that in the plan?",
  ],
  [
    13,
    "11:55",
    "tom",
    "Cost-centre drawdown is on the list, behind SCIM and the audit log. Olive raised the finance side of it.",
  ],
  [
    12,
    "09:45",
    "olive",
    "Finance perspective: we commit $1.2M annually across 40 teams. We need each team to see its own burn and get alerts before it hits its allocation.",
    { rx: [["+1", "ana", "raj"]] },
  ],
  [
    12,
    "10:05",
    "sarah",
    "That maps to per-cost-centre sub-allocations with their own alert thresholds. I'll write it up as a request item with you as requester.",
  ],
  [
    12,
    "14:20",
    "ana",
    "Heads up that our procurement refresh is in December. A signed audit log story will help us renew the commitment.",
  ],
  [
    11,
    "10:30",
    "daniel",
    "SCIM update: Users and Groups endpoints are in review. We should have a staging build with Okta on Thursday.",
    { rx: [["rocket", "keiko", "ana"]] },
  ],
  [
    11,
    "10:50",
    "keiko",
    "Great. I'll provision a sandbox Okta org. Can you share the SCIM base URL and auth requirements?",
  ],
  [
    11,
    "11:05",
    "daniel",
    "Base URL and bearer token format are in the setup guide.",
    {
      attachments: [
        docLink(
          "scim",
          "Configure SCIM provisioning",
          "Connect Okta or Entra ID so seats are created and removed automatically."
        ),
      ],
    },
  ],
  [
    11,
    "16:20",
    "keiko",
    "Okta is connected. Provisioned 2 test users successfully.",
    { rx: [["tada", "daniel", "sarah", "charlie"]] },
  ],
  [
    10,
    "09:50",
    "raj",
    "One bug: when I deactivate a user in Okta, their seat disappears but their API keys still work for a few minutes.",
  ],
  [
    10,
    "10:10",
    "daniel",
    "Good catch. The fix is revoking owned keys on deprovision. It's already in review and will land today.",
    {
      replies: [
        [
          18,
          "daniel",
          "Merged. Deprovision now revokes keys immediately and writes an audit event.",
        ],
        [26, "raj", "Confirmed in my test org."],
      ],
    },
  ],
  [
    10,
    "14:00",
    "olive",
    "I need a one-pager for our CFO on how the audit log supports SOX controls. Can you draft one?",
  ],
  [
    10,
    "14:20",
    "tom",
    "Yes. Hash-chained events, a daily published head hash, and a verification script. I'll have a draft in two days.",
  ],
  [
    9,
    "10:40",
    "ana",
    "Reminder that we have our quarterly architecture review next Wednesday. Would be great to demo SCIM there.",
  ],
  [
    9,
    "10:55",
    "charlie",
    "We'll be there. Daniel will demo, I'll join to answer the commercial questions.",
  ],
  [
    9,
    "15:10",
    "keiko",
    "Our security team ran an initial scan of the SCIM endpoints. No criticals, 2 mediums (verbose error messages, missing rate limit on /Groups).",
  ],
  [
    9,
    "15:30",
    "daniel",
    "Both fixed by tomorrow. Which rate limit would you consider acceptable?",
  ],
  [9, "15:40", "keiko", "100 req/min per token is plenty for our use."],
  [
    8,
    "09:30",
    "daniel",
    "Fixes are merged. Rate limit is 120 req/min per token with a burst of 20.",
  ],
  [
    8,
    "13:20",
    "raj",
    "Is there a bulk deprovision endpoint? We'll be offboarding 400 contractors at the end of the quarter.",
  ],
  [
    8,
    "13:40",
    "daniel",
    "Not yet, but SCIM supports it via many parallel requests, and a PATCH on Groups removes them all in one call.",
  ],
  [
    7,
    "10:00",
    "ana",
    "Okta rollout plan: week 1 pilot with 3 teams, week 2 the next 10, week 4 everyone. Will that work for you?",
  ],
  [
    7,
    "10:25",
    "sarah",
    "Works. I'll schedule weekly check-ins and a Slack-first escalation path here.",
    { rx: [["handshake", "ana"]] },
  ],
  [
    7,
    "16:00",
    "olive",
    "Draft of the audit log one-pager looks good. Can we add a section on retention? Our policy is 7 years.",
  ],
  [
    7,
    "16:30",
    "tom",
    "Retention is configurable per tenant, up to 10 years. Adding it.",
  ],
  [
    6,
    "09:55",
    "keiko",
    "I read through the audit log API design. We need `actor`, `target`, `before`, `after` and `reason` fields. Does it have all five?",
    {
      replies: [
        [
          8,
          "tom",
          "Four of five. `reason` is not there, but we can add it as a free-text field on mutating calls.",
        ],
        [12, "keiko", "That would help us with SOX evidence."],
        [24, "tom", "Added to the spec. Thanks, this is a better design."],
      ],
    },
  ],
  [
    6,
    "14:15",
    "raj",
    "Provisioned 38 of 40 pilot users. The 2 failures are a duplicate email in our directory, not a bug on your side.",
  ],
  [
    5,
    "10:20",
    "ana",
    "Wanted to share how happy our teams are. One engineering director said: 'Seat management finally stopped being a ticket.'",
    {
      rx: [
        ["heart", "charlie", "daniel", "sarah", "tom", "maya"],
        ["tada", "daniel"],
      ],
    },
  ],
  [5, "10:45", "charlie", "That's the sentence I wanted. Thank you, Ana."],
  [
    5,
    "15:00",
    "olive",
    "Procurement asked for a vendor risk summary. Do you have a standard template?",
  ],
  [5, "15:20", "sarah", "Yes, sending today with the SOC 2 report and DPA."],
  [
    4,
    "09:30",
    "daniel",
    "Pen test scope request: which endpoints will Keiko's team test? We'd like to watch the logs during their run.",
  ],
  [
    4,
    "09:50",
    "keiko",
    "SCIM Users and Groups plus the auth flow. Next Tuesday, 10:00 to 16:00 Pacific.",
  ],
  [
    4,
    "14:40",
    "tom",
    "On our side, we'll have Daniel on call during the pen test and the audit log in debug mode.",
  ],
  [
    3,
    "10:00",
    "ana",
    "Something I should flag: our new year budget freeze begins on the 1st. Anything we want to expand must be signed before then.",
  ],
  [
    3,
    "10:20",
    "charlie",
    "Understood. Olive, can we talk about the committed spend expansion this week?",
  ],
  [3, "10:35", "olive", "Yes, Thursday works."],
  [
    3,
    "15:20",
    "raj",
    "Cost centre drawdown prototype: do you have a design we could comment on?",
  ],
  [
    3,
    "15:40",
    "maya",
    "Yes, Raj, I'll share the mock in the channel tomorrow.",
  ],
  [
    2,
    "10:15",
    "maya",
    "Cost-centre drawdown mock: per-team burn bars with a shared commitment bar on top. Feedback welcome.",
    {
      attachments: [
        docLink(
          "cost-centres",
          "Committed-spend drawdown",
          "Allocate one enterprise commitment across cost centres with alerts per team."
        ),
      ],
      rx: [
        ["art", "olive"],
        ["eyes", "raj", "ana"],
      ],
    },
  ],
  [
    2,
    "10:50",
    "olive",
    "The shared bar is useful. Can we have a monthly forecast on it, not only actuals?",
  ],
  [
    2,
    "11:10",
    "maya",
    "Yes, a dotted projection line. Added to the next iteration.",
  ],
  [
    2,
    "16:00",
    "keiko",
    "Pen test day 1 summary: no critical findings. One medium about verbose pagination errors on the audit log, already patched by your team in staging. Impressed.",
  ],
  [2, "16:20", "daniel", "Thanks Keiko, patching production tonight."],
  [
    1,
    "09:20",
    "ana",
    "Okta rollout week 1 done: 3 teams, 41 users, zero tickets. Our IT team said they did not need to talk to us once.",
  ],
  [
    1,
    "09:35",
    "sarah",
    "That's the dream. I'll share the rollout numbers with the team.",
    { rx: [["rocket", "daniel", "tom"]] },
  ],
  [
    1,
    "14:00",
    "olive",
    "Finance confirms: we're moving ahead with the commitment expansion. I'll send the PO by end of week.",
    {
      rx: [
        ["moneybag", "charlie", "sarah", "tom"],
        ["tada", "maya"],
      ],
    },
  ],
  [1, "14:12", "charlie", "Thank you, Olive. This means a lot to the team."],
  [
    1,
    "16:40",
    "raj",
    "Quick one: is the audit log API stable enough for us to build our compliance dashboard against it?",
  ],
  [
    1,
    "16:55",
    "tom",
    "The query API is stable, and the field set won't change. The write path is still behind a flag until the final review.",
  ],
  [
    0,
    "08:40",
    "keiko",
    "Pen test final report arriving today. Overall: very good. I'll send a summary with the 2 low findings.",
  ],
  [
    0,
    "09:00",
    "daniel",
    "Perfect. We'll fix both this week.",
    { rx: [["pray", "keiko"]] },
  ],
];
