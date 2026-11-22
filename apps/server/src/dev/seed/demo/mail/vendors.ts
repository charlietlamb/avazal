import { external } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const VENDOR_THREADS: readonly SeedThread[] = [
  convo(
    external.mei,
    "Vercel renewal: Enterprise plan",
    [
      [
        "in",
        "10 days",
        "Your Vercel contract renews on the 15th. Based on your build minutes and bandwidth, I'd recommend moving to Enterprise, which adds SSO, audit logs and a 99.99% SLA.",
      ],
      [
        "out",
        "9 days",
        "SSO and audit logs matter, because enterprise customers ask about them. What does the uplift look like versus Pro?",
      ],
      [
        "in",
        "8 days",
        "About 2.4 times your current spend. I can offer a first-year discount of 20% if you sign before the renewal date.",
      ],
      [
        "out",
        "2 days",
        "We'll take Enterprise with the 20% discount. Tom will send the signed order form tomorrow.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.jonah,
    "Preview deployments failing on the dashboard repo",
    [
      [
        "out",
        "6 days",
        "Preview deployments on the dashboard project fail intermittently with a build timeout. Production deploys are fine. Can you take a look?",
      ],
      [
        "in",
        "5 days",
        "Found it. A cache restore was timing out on the larger build image. I've raised the limit and enabled the remote cache for your project.",
      ],
      ["out", "5 days", "Previews are building in 90 seconds now. Thank you."],
    ],
    { tab: "other" }
  ),
  convo(
    external.aaron,
    "Datadog contract: log volume overage",
    [
      [
        "in",
        "5 days",
        "Your log ingestion is 35% above the committed volume this month. I'd like to help you avoid on-demand pricing. Can we review log retention and sampling?",
      ],
      [
        "out",
        "4 days",
        "Happy to. Daniel can review which services produce the most volume.",
      ],
      [
        "in",
        "3 hours",
        "Thanks. I've run the numbers. Dropping debug logs from the ingest service would save about 28%. Want me to draft a revised commitment?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Aaron, please do. Daniel will confirm the debug log change this week, so base the revised commitment on the lower volume and send it over for Tom to approve.",
      },
    }
  ),
  convo(
    external.ellie,
    "Datadog onboarding: dashboards for billing pipelines",
    [
      [
        "in",
        "12 days",
        "To help your team see the health of the billing pipeline, I've built template dashboards for ingestion lag, invoice generation time and webhook delivery. Want a walkthrough?",
      ],
      [
        "daniel",
        "11 days",
        "These are exactly what we need. Could we also alert on ingestion lag over 30 seconds?",
      ],
      [
        "in",
        "10 days",
        "Added a monitor for that threshold and routed it to your on-call channel.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.noor,
    "Linear: workspace seats and Enterprise features",
    [
      [
        "in",
        "9 days",
        "You've grown to 18 seats on Linear. If you move to Enterprise, you'd get SAML, SCIM and a dedicated account contact. Interested in a quote?",
      ],
      [
        "out",
        "8 days",
        "Interested in SCIM, since it's something our customers use too. Tom will join a call.",
      ],
      ["in", "6 days", "I'll send a quote and a time suggestion for Thursday."],
    ],
    { tab: "other" }
  ),
  convo(
    external.zoe,
    "Ramp: spend limits for the offsite",
    [
      [
        "in",
        "15 days",
        "Setting up virtual cards for the Lisbon offsite. Could you confirm a total budget and who should hold the cards?",
      ],
      [
        "out",
        "15 days",
        "Budget is $18,000 in total. Tom holds the card for travel and Priya for the venue.",
      ],
      [
        "in",
        "14 days",
        "Cards created with those limits. They'll expire the day after the offsite.",
      ],
    ],
    { tab: "other", archived: true }
  ),
  convo(
    external.zoe,
    "Ramp: October close and missing receipts",
    [
      [
        "in",
        "3 days",
        "Your books close on Friday and 11 transactions are missing receipts. I've listed them in the attachment. Could the team upload them by Thursday?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Zoe, thanks for the list. I've asked the team to upload the 11 receipts by Thursday morning and I'll confirm once they're done.",
      },
    }
  ),
  convo(
    external.isaac,
    "Brex: treasury account and yield",
    [
      [
        "in",
        "13 days",
        "Brindle holds a large cash balance for its size. Our treasury account would earn a higher yield than a standard business account. Could I show you the numbers?",
      ],
      [
        "out",
        "12 days",
        "Yes, send the numbers. Tom will review them with me.",
      ],
      [
        "in",
        "10 days",
        "Attached. At your balance the annual difference is roughly $48,000.",
      ],
      [
        "out",
        "8 days",
        "That's meaningful. We're staying with our current bank until the Series B closes, but I'd like to revisit afterwards.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.isaac,
    "Brex card programme: confirm limits",
    [
      [
        "in",
        "1 day",
        "Before next month's statement, could you confirm whether you'd like to raise the company card limit from $60,000 to $90,000?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Isaac, we'd like to raise the limit to {{gap:1}}. Please send the confirmation to me and Tom before the statement date.",
        gaps: [
          {
            id: 1,
            label: "New card limit",
            question: "What company card limit should Brindle confirm?",
          },
        ],
      },
    }
  ),
  convo(
    external.mei,
    "Vercel: spend management and alerts",
    [
      [
        "in",
        "4 days",
        "Brindle's spend on edge requests has doubled this month. Would you like to set a spend limit and notifications?",
      ],
      [
        "daniel",
        "4 days",
        "Yes please. A soft alert at $2,000 and a hard limit at $3,000 would help us.",
      ],
    ],
    { tab: "other" }
  ),
];
