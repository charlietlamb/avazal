import { PULLS, pullUrl } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { huddle } from "./shared";

export const TEAM_THREADS: readonly SeedThread[] = [
  huddle(
    "Dashboard copy: final sign-off",
    ["charlie", "maya", "priya"],
    [
      [
        "maya",
        "35 minutes",
        'Priya\'s final pass on the dashboard copy is in the canvas. Can you sign off before Thursday\'s review? The only open question is whether we say "credits" or "usage credits" in the header.',
      ],
    ],
    { unread: true }
  ),
  huddle(
    "Lisbon offsite: flights and rooms",
    ["charlie", "tom", "maya", "daniel", "priya", "sarah"],
    [
      [
        "tom",
        "2 days",
        "Flights are booked for everyone, confirmations in your inbox. Rooms are at the same place as last year. Agenda draft to follow.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Postmortem: proration double charge",
    ["charlie", "daniel", "tom"],
    [
      [
        "daniel",
        "30 hours",
        `Write-up for last week's double charge on mid-cycle upgrades. Root cause was the proration line being applied twice when a plan changed inside the billing period. Fixed in ${pullUrl(PULLS.proration.number)}, refunds went out on the same day.`,
      ],
      [
        "charlie",
        "29 hours",
        "Thanks, this is a clear write-up. Let's add a regression test for plan changes at period boundaries.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Shopify expanded: summary for the board",
    ["charlie", "sarah", "tom"],
    [
      [
        "sarah",
        "20 hours",
        "Shopify signed the expansion. Two years, 30% more committed credits than last year. Marcus was full of praise for the support team, and Nina wants to join our next customer panel.",
      ],
      [
        "tom",
        "19 hours",
        "Great news. That takes us past the plan for Q4. I'll update the forecast tonight.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Weekly priorities: SCIM, audit log and residency",
    ["charlie", "tom", "daniel", "maya"],
    [
      [
        "tom",
        "3 days",
        `This week: SCIM review for NVIDIA (${pullUrl(PULLS.scim.number)}), audit log API (${pullUrl(PULLS.auditLog.number)}) and the EU residency work (${pullUrl(PULLS.residency.number)}). Bulk export is waiting on Ingrid's sample.`,
      ],
      [
        "daniel",
        "3 days",
        "SCIM is in review and passing. Audit log needs the retention decision before I can finish the schema.",
      ],
      [
        "charlie",
        "2 days",
        "Retention decision: seven years, configurable down. Go ahead.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "On-call handover",
    ["charlie", "daniel", "tom"],
    [
      [
        "daniel",
        "1 day",
        "Handing over on-call to Tom. Open items: one flaky ingestion alert that fires around 03:00 UTC, and the Datadog log volume change. Runbook updated.",
      ],
      [
        "tom",
        "1 day",
        "Got it. I'll watch the 03:00 alert and write up what I find.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Customer call notes: NVIDIA weekly",
    ["charlie", "sarah", "maya"],
    [
      [
        "sarah",
        "2 days",
        "Notes from today's call. Ana is happy with the dashboard beta, Olive wants cost-centre drawdown by month-end, and Keiko is waiting on the audit log field list.",
      ],
      [
        "maya",
        "2 days",
        "I'll send Olive the cost-centre mockups on Thursday. Anything else visual I should prepare?",
      ],
      [
        "sarah",
        "2 days",
        "Just the alert states for centres at 80% of budget. Thanks.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Invoice layout v3: review notes",
    ["charlie", "priya", "maya"],
    [
      [
        "priya",
        "1 day",
        `Ready for review in ${pullUrl(PULLS.invoiceV3.number)}. The per-group subtotals read well, and Ben's team asked for the PO number in the header, which is in.`,
      ],
      [
        "maya",
        "1 day",
        "Looks good. One spacing issue on the totals row when the currency symbol is wide, but I'll fix it in a follow-up.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Pricing page: new credit tiers",
    ["charlie", "maya", "sarah"],
    [
      [
        "sarah",
        "4 days",
        "Three customers asked whether the credit tiers on the pricing page are final. Can we confirm before I answer them?",
      ],
      [
        "charlie",
        "4 days",
        "Tiers are final until January. I'll write up the reasoning for the pricing doc.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Security questionnaire: who owns what",
    ["charlie", "tom", "daniel"],
    [
      [
        "charlie",
        "7 days",
        "Apple's supplier questionnaire has 212 questions. I'll take policies and legal, Tom takes infrastructure, Daniel takes application security.",
      ],
      [
        "tom",
        "7 days",
        "On it. Most infrastructure answers are in the SOC 2 report.",
      ],
      [
        "daniel",
        "6 days",
        "Application security answers are drafted. A few questions about key rotation need your input, Charlie.",
      ],
    ],
    { tab: "other" }
  ),
];
