import { external } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const MISC_THREADS: readonly SeedThread[] = [
  convo(
    external.ben,
    "Overage pricing for Figma",
    [
      [
        "in",
        "1 day",
        "We're about to triple our inference volume and our current plan's overage pricing would make that painful. Is there a committed-use option?",
      ],
      [
        "out",
        "22 hours",
        "There is. Committed credits come in at a lower unit rate. Sarah is copied and can share numbers.",
      ],
      [
        "in",
        "95 minutes",
        "Thanks both. Could we get on a call tomorrow afternoon? I'll bring our forecast for the next two quarters.",
      ],
    ],
    {
      cc: [],
      draft: {
        _tag: "Ready",
        body: "Hi Ben, tomorrow afternoon works. I've sent an invite for 15:00 with Sarah. Bring the forecast and we'll come with committed-use pricing for both quarters.",
      },
    }
  ),
  convo(
    external.nina,
    "Shopify renewal: order form",
    [
      [
        "in",
        "1 day",
        "Signed order form attached. Two more years, very happy with how the team has supported us. One thing: invoices should now go to our new entity, Shopify Operations Ltd. Can you update that before the next run?",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Nina, thank you, and we're really glad to keep working together. Sarah will move invoicing to Shopify Operations Ltd today, so the next run goes to the new entity.",
      },
    }
  ),
  convo(
    external.chloe,
    "AI credits: can we gift them to design teams?",
    [
      [
        "in",
        "9 hours",
        "Is there a way to let a workspace admin gift credits to a team without raising a ticket with you?",
      ],
    ],
    { unread: true }
  ),
  convo(
    external.ingrid,
    "Sample Parquet files received",
    [
      [
        "in",
        "7 hours",
        "The sample files arrived in our test bucket. Our loader parsed them without changes. Thank you for turning it around so quickly.",
      ],
    ],
    { unread: true, tab: "other" }
  ),
  convo(
    external.marcus,
    "Customer panel on December 4",
    [
      [
        "in",
        "4 days",
        "Nina mentioned a customer panel. I can join on the 4th if the format is short remarks plus Q&A.",
      ],
      [
        "out",
        "3 days",
        "That's the format. Thank you, Marcus, we're delighted you'll join.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.samir,
    "Co-selling note for Azure customers",
    [
      [
        "in",
        "2 days",
        "I'd like to include Brindle in our partner newsletter. Could you send a 50-word description and a logo?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Samir, thanks for including us. The description and logo are attached: Brindle is billing infrastructure for AI startups, with usage meters, credits and invoices in one place.",
      },
    }
  ),
  convo(
    external.leo,
    "Pilot for the AI add-on: kickoff",
    [
      [
        "out",
        "8 days",
        "Welcome aboard. Daniel will send SDK instructions and Sarah will run the kickoff call on Tuesday.",
      ],
      [
        "in",
        "7 days",
        "Kickoff scheduled with the team. We'll start with five workspaces and expand if the first week goes well.",
      ],
      [
        "in",
        "2 days",
        "First week went well. Usage events flowing, invoices matching our own counts to within 0.1%.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.ellie,
    "Datadog quarterly business review",
    [
      [
        "in",
        "6 days",
        "Time for our quarterly review. I can present how your monitors, logs and spend have trended and propose next steps. Does next Thursday work?",
      ],
      ["out", "5 days", "Thursday works. Tom and Daniel will join."],
    ],
    { tab: "other" }
  ),
  convo(
    external.keiko,
    "Penetration test summary",
    [
      [
        "in",
        "3 days",
        "As part of the security review, please share your most recent penetration test summary and remediation status.",
      ],
      [
        "out",
        "3 days",
        "Attached is the summary from September. All high and medium findings were fixed, and the retest report is included.",
      ],
      [
        "in",
        "1 day",
        "Thank you. This answers the last open item on our checklist.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.grace,
    "Re: startup credit programme draft",
    [
      [
        "in",
        "5 hours",
        "The credit programme draft is with our legal team. They suggested raising the per-startup cap from $5,000 to $7,500. Would that work for you?",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Grace, $7,500 per startup works for us. Please send the updated draft and we'll confirm within a day.",
      },
    }
  ),
  convo(
    external.owen,
    "Webhook payload schema for spend alerts",
    [
      [
        "in",
        "40 minutes",
        "Following up on the alerts. Could you also include the customer's plan and billing period in the payload? That saves us a lookup.",
      ],
    ],
    { unread: true }
  ),
  convo(
    external.hannah,
    "Quarterly business review: agenda",
    [
      [
        "out",
        "3 days",
        "Proposed agenda for our review: usage and spend trends, roadmap for alerts and exports, and your priorities for next quarter. Add anything you'd like to cover.",
      ],
      [
        "in",
        "2 days",
        "Agenda works. We'd like to add a discussion on data retention.",
      ],
    ],
    { tab: "other" }
  ),
];
