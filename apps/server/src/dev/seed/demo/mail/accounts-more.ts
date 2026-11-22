import { external, PULLS, pullUrl } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const MORE_ACCOUNT_THREADS: readonly SeedThread[] = [
  convo(
    external.chloe,
    "Credit balance on the dashboard",
    [
      [
        "in",
        "6 days",
        "Our designers keep asking how many AI credits they have left. Could the dashboard show remaining credits next to a dollar total for each workspace?",
      ],
      [
        "maya",
        "5 days",
        `A first version is in ${pullUrl(PULLS.creditBalance.number)}: a balance card per workspace with credits and the dollar value, plus a seven-day burn rate.`,
      ],
      [
        "in",
        "3 days",
        "This looks great. Could the card turn amber below 20%? Our teams only look when something is wrong.",
      ],
      [
        "maya",
        "2 days",
        "Done. Amber below 20% and red below 5%, and both thresholds are configurable per workspace.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.elena,
    "Vertex AI marketplace listing",
    [
      [
        "in",
        "15 days",
        "Our Cloud AI Billing team is interested in a listing that lets customers pay for Brindle through their Google Cloud commitment. Could we set up a call to discuss the technical requirements?",
      ],
      [
        "out",
        "14 days",
        "Very interested. Tom and I can do any afternoon next week.",
      ],
      [
        "in",
        "13 days",
        "Wednesday at 3pm works. Arjun from the Vertex AI team will join.",
      ],
      [
        "out",
        "6 days",
        "Thanks for the session. Following up with the integration checklist and a draft timeline, which assumes the listing review takes about four weeks.",
      ],
      [
        "in",
        "2 days",
        "Checklist looks complete. I'll start the internal approval process and come back to you with a launch window.",
      ],
    ],
    { tab: "other", with: [external.arjun] }
  ),
  convo(
    external.arjun,
    "Streaming usage events from Vertex",
    [
      [
        "in",
        "4 days",
        "We want to stream usage events to Brindle directly from our inference gateway. What throughput does the ingestion endpoint handle, and what happens if we burst?",
      ],
      [
        "daniel",
        "4 days",
        "Ingestion handles 50,000 events per second per account on the standard tier. Bursts are buffered for up to five minutes, and anything beyond that returns 429 with a Retry-After header.",
      ],
      [
        "in",
        "3 hours",
        "Understood. Our peak is about 80,000 events a second for a few minutes. Can we get a higher tier?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Arjun, yes. Daniel can raise your account to 120,000 events per second and extend the buffer to ten minutes. He'll confirm once it's applied to your sandbox so you can test your peak.",
      },
    }
  ),
  convo(
    external.hannah,
    "Revenue recognition export for the auditors",
    [
      [
        "in",
        "9 days",
        "Our finance team needs invoice data in a format that ties to revenue recognition schedules. Do you provide an export that includes performance obligations?",
      ],
      [
        "out",
        "8 days",
        "We export invoice lines with usage period, product and contract reference, which most finance teams map to obligations. Sarah will walk your team through the columns.",
      ],
      [
        "sarah",
        "7 days",
        "I've sent the column reference and a worked example for a prepaid contract. Tell us if your auditors need any additional fields.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.mira,
    "Credits for our research partners",
    [
      [
        "in",
        "7 days",
        "We want to grant promotional credits to research partners with an expiry date and a cap per organisation. Can credits carry both?",
      ],
      [
        "out",
        "7 days",
        "Yes, credit grants take an expiry, a cap and a reason code. They show on the invoice as a separate credit line so finance can see what was granted.",
      ],
      [
        "in",
        "5 days",
        "Perfect. Please enable it on our account. We have 30 partners to onboard by month-end.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.carmen,
    "Developer platform pricing proposal",
    [
      [
        "in",
        "8 days",
        "Our developer platform team is evaluating usage-based billing for internal APIs. Could you send a pricing proposal for roughly 200 million events a month?",
      ],
      [
        "out",
        "7 days",
        "Proposal attached. It prices at a volume tier with a committed minimum and a step-down once you cross 150 million events.",
      ],
      [
        "in",
        "4 days",
        "The structure is fine, but the committed minimum is higher than we expected. Is there flexibility in year one?",
      ],
      [
        "out",
        "3 days",
        "We can ramp the minimum over the first two quarters. Let me send revised numbers tomorrow.",
      ],
      [
        "in",
        "5 hours",
        "Revised ramp helps. Can we also include a price protection clause for year two?",
      ],
    ],
    {
      draft: {
        _tag: "Stale",
        body: "Hi Carmen, we can hold the unit rate for year two on a two-year term. I'll include the clause in the revised order form tomorrow.",
      },
    }
  ),
  convo(
    external.erik,
    "Platform metering architecture review",
    [
      [
        "in",
        "12 days",
        "Our platform team would like an architecture review of how Brindle ingests events. Could someone walk us through delivery guarantees and deduplication?",
      ],
      [
        "daniel",
        "11 days",
        "Events are delivered at least once and deduplicated by the idempotency key within a 72-hour window. I'll attach the architecture doc and can run the review.",
      ],
      [
        "in",
        "8 days",
        "Thanks, the doc covers most of it. Our remaining question is what happens during a regional outage.",
      ],
      [
        "daniel",
        "7 days",
        "Events queue at the edge for up to 24 hours and replay in order when the region recovers. No data is dropped, but dashboards may lag.",
      ],
      [
        "out",
        "6 days",
        "Thanks for the thorough review, Erik. If your team wants a failover drill before rollout, Daniel can run one with you next week.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.abby,
    "Studio tools: per-project cost attribution",
    [
      [
        "in",
        "10 days",
        "Our studio tools team needs to attribute AI spend to individual productions. Can events be tagged with a project identifier and rolled up in reports?",
      ],
      [
        "out",
        "9 days",
        "Yes. Any event can carry tags, and the dashboard can group and filter by them. Maya will show you the reports view.",
      ],
      [
        "in",
        "6 days",
        "Reports work well. Can the tags also appear on exported invoices?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Abby, they can. Tags appear as a column on the line-item export and as a grouping option on the invoice PDF. I'll ask Maya to switch it on for your account.",
      },
    }
  ),
  convo(
    external.marco,
    "Firefly platform credits: expiry behaviour",
    [
      [
        "in",
        "5 days",
        "Question about credits bought mid-quarter: if a customer tops up on the 20th, do the new credits expire with the quarter or have their own term?",
      ],
      [
        "out",
        "5 days",
        "Each top-up has its own term. Credits are drawn oldest-first, so nothing expires unused while newer credits are available.",
      ],
      [
        "in",
        "4 days",
        "That's the behaviour we hoped for. Thanks for clarifying.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.liam,
    "Marketplace billing integration",
    [
      [
        "in",
        "9 days",
        "We're reviewing options for app billing on our marketplace. How does Brindle handle revenue share between us and an app vendor?",
      ],
      [
        "out",
        "8 days",
        "Each usage line can carry a split, for example 80/20. Invoices go to the customer in full while vendor and marketplace statements are produced separately.",
      ],
      [
        "in",
        "2 days",
        "Interesting. Could you present this to our payments leads next week?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Liam, happy to. I'd suggest 45 minutes with a live demo of a split invoice and the statements. Send me a few slots next week and I'll bring Sarah.",
      },
    }
  ),
  convo(
    external.felix,
    "Usage-based plans for Pro tier",
    [
      [
        "in",
        "6 days",
        "We're moving our Pro tier to included usage plus overage. Can plans carry a monthly included credit, with overage billed at the end of the cycle?",
      ],
      [
        "out",
        "6 days",
        "That's a standard plan shape. Included credits refresh each cycle, and overage lands on the invoice with the rate shown per line.",
      ],
      [
        "in",
        "3 days",
        "Great, we'd like to launch in three weeks. What's the typical integration time?",
      ],
      [
        "daniel",
        "3 days",
        "Most teams are live in under two weeks. Plans and meters are configuration, and the SDK handles event emission.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.nadia,
    "Invoice for November: question on credits",
    [
      [
        "in",
        "2 days",
        "I'm reviewing the November invoice and there's a credit line I don't recognise: 12,000 credits adjusted on the 14th. Can you explain it?",
      ],
      [
        "sarah",
        "2 days",
        "That adjustment is the make-good for the October ingestion delay, applied automatically as agreed in the incident review. The reference is on the line.",
      ],
      [
        "out",
        "1 day",
        "Adding to Sarah's note: the make-good is a one-off and won't recur on December's invoice.",
      ],
      [
        "in",
        "7 hours",
        "That makes sense. Could you add the reason to the line description so my team doesn't ask again?",
      ],
    ],
    { unread: true }
  ),
  convo(
    external.sam,
    "Workers AI: edge metering",
    [
      [
        "in",
        "8 days",
        "We want to emit usage events from the edge for Workers AI. Does the SDK run in a worker environment?",
      ],
      [
        "daniel",
        "8 days",
        "Yes, the SDK is fetch-based and has no Node dependencies. Events can be batched and flushed at the end of a request.",
      ],
      [
        "in",
        "6 days",
        "We got it running. Latency overhead is under 3ms. Impressive.",
      ],
      [
        "out",
        "5 days",
        "Great to hear, Sam. Send over your expected event volume and we'll size the Workers AI meter before you go live.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.yara,
    "Finance review of the Llama API pricing model",
    [
      [
        "in",
        "7 days",
        "Our finance team is modelling the cost of the Llama API for enterprise customers. Do you have benchmarks for what teams of our size typically pay in platform fees?",
      ],
      [
        "out",
        "6 days",
        "Teams at your scale usually land between 0.3% and 0.5% of metered revenue. I'll send an anonymised benchmark.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.tomas,
    "Meta Llama API launch: capacity check",
    [
      [
        "in",
        "3 days",
        "We expect a traffic spike when the Llama API launches next month. Can Brindle absorb 5 times our normal event rate for a week?",
      ],
      [
        "daniel",
        "3 days",
        "Yes. We load tested to 10 times your current peak last quarter. I'll schedule another run against your forecast so we have fresh numbers.",
      ],
      [
        "in",
        "1 day",
        "Thanks. Please share the results ahead of our go or no-go meeting on Friday.",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Tomás, Daniel will run the load test on Wednesday against your forecast and I'll send the results on Thursday, a day ahead of your go or no-go.",
      },
    }
  ),
  convo(
    external.kenji,
    "Payments platform: refund handling",
    [
      [
        "in",
        "4 days",
        "How do refunds interact with credits? If a customer disputes a charge, do the credits come back too?",
      ],
      [
        "out",
        "4 days",
        "Refunds can restore credits in full or in part, depending on the policy you configure. Restored credits keep their original expiry.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.sofia,
    "Seat and usage invoice sample",
    [
      [
        "in",
        "3 days",
        "The sample invoice looks right. One request: can the seat line show a subtotal before usage so it's clear what is fixed and what is variable?",
      ],
      [
        "priya",
        "2 days",
        "Added. The invoice now has a fixed section for seats and a variable section for usage with a subtotal each.",
      ],
      [
        "in",
        "1 day",
        "That reads much better. We'll take it to our CFO for sign-off.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.beatriz,
    "Microsoft procurement: vendor onboarding",
    [
      [
        "in",
        "4 days",
        "To onboard Brindle as a supplier I need your tax documents, bank details form and insurance certificates. Could you send them through the supplier portal?",
      ],
      [
        "out",
        "4 days",
        "Understood. Sarah will complete the portal this week.",
      ],
      [
        "in",
        "30 minutes",
        "Portal submitted looks complete except for the certificate of insurance. Please upload it and I'll approve.",
      ],
    ],
    { unread: true }
  ),
];
