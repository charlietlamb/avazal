import { external, PULLS, pullUrl } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const PARTNER_THREADS: readonly SeedThread[] = [
  convo(
    external.lena,
    "Billing migration plan",
    [
      [
        "in",
        "26 hours",
        "The migration plan for moving invoicing from Stripe Billing onto Brindle usage meters is in the doc. Could you or Daniel review the cutover section by Friday?",
      ],
    ],
    {
      cc: [external.dev],
      with: [],
    }
  ),
  convo(
    external.dev,
    "Stripe Connect payouts for marketplace customers",
    [
      [
        "in",
        "10 days",
        "Several of your customers run marketplaces on Connect. If they want vendor payouts to follow Brindle invoices, what's the cleanest integration?",
      ],
      [
        "daniel",
        "9 days",
        "Brindle emits an invoice.finalized event with the split lines. A Connect transfer can be created off that event. I'll share a reference implementation.",
      ],
      [
        "in",
        "7 days",
        "Reference worked first time. Thanks. We'll feature it in our partner docs.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.grace,
    "Bedrock partnership: co-sell plan",
    [
      [
        "in",
        "13 days",
        "We'd like to co-sell Brindle with Bedrock to AI startups that need usage-based billing from day one. Could we draft a joint plan for Q1?",
      ],
      [
        "out",
        "12 days",
        "Yes, I'd love that. I'll bring a proposal: shared webinars, a reference architecture and a startup credit programme.",
      ],
      [
        "in",
        "8 days",
        "The proposal is strong. Our legal team will need a mutual NDA before we share the roadmap.",
      ],
      [
        "out",
        "7 days",
        "NDA signed and attached. Looking forward to the roadmap session.",
      ],
      [
        "in",
        "1 day",
        "Thanks. Scheduling the roadmap session for Tuesday. I'll bring Lucy to cover the technical side.",
      ],
    ],
    { tab: "other", with: [external.lucy] }
  ),
  convo(
    external.lucy,
    "Reference architecture review",
    [
      [
        "in",
        "5 days",
        "The reference architecture for metering Bedrock invocations is drafted. Could someone from Brindle review the event schema?",
      ],
      [
        "daniel",
        "4 days",
        "Reviewed. Two suggestions: include the model identifier as a dimension, and use the request ID as the idempotency key. Otherwise it looks right.",
      ],
      [
        "in",
        "2 hours",
        "Both suggestions applied. Final draft attached for sign-off.",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Lucy, thanks. I'll read the final draft today and Daniel will confirm the schema by tomorrow so you can publish on schedule.",
      },
    }
  ),
  convo(
    external.layla,
    "Snowflake native app: data sharing for usage",
    [
      [
        "in",
        "11 days",
        "We want Brindle customers to query their own usage in Snowflake without building pipelines. Would you publish usage data through a native app or data share?",
      ],
      [
        "out",
        "10 days",
        "A data share is perfect, since customers already ask for the export. Daniel can build it on the bulk export work.",
      ],
      [
        "daniel",
        "9 days",
        `The share reads from the same Parquet output as the bulk export in ${pullUrl(PULLS.bulkExport.number)}, so the data is identical. Rough estimate is three weeks.`,
      ],
      [
        "in",
        "3 days",
        "Three weeks is fine. Can we announce it together in the first week of December?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Layla, the first week of December works for us. Daniel will have the share ready for your review a week beforehand, and we can draft the announcement together.",
      },
    }
  ),
  convo(
    external.rachel,
    "AppExchange listing: security review",
    [
      [
        "in",
        "7 days",
        "The AppExchange security review for Brindle is queued. We'll need a scan report and an architecture overview.",
      ],
      [
        "out",
        "6 days",
        "Both are attached. The scan was run last week with no high-severity findings.",
      ],
      ["in", "2 days", "Review passed. The listing goes live next Wednesday."],
    ],
    { tab: "other" }
  ),
  convo(
    external.theo,
    "Open model gateway: billing integration",
    [
      [
        "in",
        "8 days",
        "We're building a gateway for open models and want builders to pay for tokens through one account. Could Brindle act as the billing layer?",
      ],
      [
        "out",
        "7 days",
        "That fits well. We'd meter each model separately, with rates configurable per provider, and show builders one invoice.",
      ],
      [
        "in",
        "4 days",
        "Let's try it. Could we do a pilot with ten hosted models next month?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Theo, a pilot with ten models next month works. Daniel will send the metering setup this week, and Sarah will coordinate the rate cards with you.",
      },
    }
  ),
  convo(
    external.paula,
    "GitHub Marketplace listing for Brindle",
    [
      [
        "in",
        "6 days",
        "Brindle's GitHub app is eligible for a Marketplace listing with usage-based plans. Would you like to proceed?",
      ],
      [
        "out",
        "6 days",
        "Yes. Priya will prepare the listing assets, and Daniel will connect the plan webhooks.",
      ],
      [
        "in",
        "3 days",
        "Perfect. I'll open the listing review once the assets are in.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.lena,
    "Joint webinar: billing for AI products",
    [
      [
        "in",
        "4 days",
        "We're planning a joint webinar on billing for AI products in December. Could you speak, and bring a customer?",
      ],
      [
        "out",
        "4 days",
        "I'd be glad to. Shopify's Marcus has spoken publicly about their rollout and may be willing.",
      ],
      ["in", "1 day", "Wonderful. Draft agenda attached for your comments."],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Lena, the agenda looks good. I'd move the customer segment before the Q&A, and I'll confirm with Marcus this week.",
      },
    }
  ),
  convo(
    external.dev,
    "Webhook signature change next quarter",
    [
      [
        "in",
        "2 days",
        "Heads up that we are updating the signature algorithm for Stripe webhooks next quarter. Brindle's inbound handler should accept both versions during the transition.",
      ],
      [
        "daniel",
        "2 days",
        "Thanks for the warning. The handler already verifies against a list of secrets, so we'll accept both versions and drop the old one after your cut-off date.",
      ],
    ],
    { tab: "other" }
  ),
];
