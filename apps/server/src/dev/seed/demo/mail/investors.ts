import { external } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo } from "./shared";

export const INVESTOR_THREADS: readonly SeedThread[] = [
  convo(
    external.james,
    "Board meeting next week",
    [
      [
        "in",
        "5 hours",
        "Looking forward to next week. Could you send the deck by Monday so the partners can read it ahead of time? I'd also like 15 minutes on the NVIDIA pilot and what it means for the usage-based pricing story.",
      ],
    ],
    {
      unread: true,
      cc: [],
      draft: {
        _tag: "Ready",
        body: "Hi James, will do, the deck will be with you by Monday morning. I've added an NVIDIA section: where the pilot is, what finance thinks of the credit model, and what it means for pricing across the rest of the book. Happy to give it 15 minutes.",
      },
    }
  ),
  convo(
    external.james,
    "October metrics: ARR and net revenue retention",
    [
      [
        "out",
        "12 days",
        "October closed at $4.1M ARR, up 9% on September. Net revenue retention is 142%, driven by expansion at NVIDIA and Shopify. Gross churn is under 1%. Full dashboard attached.",
      ],
      [
        "in",
        "11 days",
        "Strong. The NRR number is the one I'll lead with at the partners meeting. What's the share of revenue from usage versus commitments?",
      ],
      [
        "out",
        "11 days",
        "About 58% committed, 42% usage. Committed share is rising as enterprise accounts convert to annual terms.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.julia,
    "Introduction: Series B conversations",
    [
      [
        "in",
        "17 days",
        "James mentioned Brindle's numbers, and they're impressive. I'd like to understand the enterprise motion. Could we find 30 minutes in the next two weeks?",
      ],
      [
        "out",
        "16 days",
        "Thank you, Julia, I'd like that. I can do Tuesday or Thursday afternoon.",
      ],
      [
        "in",
        "16 days",
        "Thursday at 2pm. Rohan from our infrastructure team will join, since he's spent time with your customers.",
      ],
      [
        "out",
        "9 days",
        "Thanks for the conversation. As promised, I'm sending the customer reference list and the one-page ARR bridge. Happy to arrange calls with NVIDIA and Shopify.",
      ],
      [
        "in",
        "3 days",
        "References would be very helpful. Could we speak to the finance buyer at NVIDIA in particular?",
      ],
    ],
    {
      with: [external.rohan],
      draft: {
        _tag: "Ready",
        body: "Hi Julia, yes, I'll ask Olive at NVIDIA whether she's happy to speak. Assuming she is, I'll send you two time options by Wednesday, and a second reference at Shopify alongside.",
      },
    }
  ),
  convo(
    external.rohan,
    "Infrastructure diligence questions",
    [
      [
        "in",
        "8 days",
        "A few diligence questions: what is gross margin at current volume, what share of events are processed in-region, and what does infrastructure cost per million events?",
      ],
      [
        "out",
        "7 days",
        "Gross margin is 81%. About 12% of events are in-region today, rising to 30% once EU residency ships. Cost is roughly $0.9 per million events. Daniel has the workings.",
      ],
      [
        "in",
        "6 days",
        "Thank you. Could I see the load test report from last quarter?",
      ],
    ],
    {
      draft: {
        _tag: "Ready",
        body: "Hi Rohan, attached is the load test report. It covers ingestion up to ten times current volume, and Daniel is happy to walk you through it if useful.",
      },
    }
  ),
  convo(
    external.amara,
    "Board deck: formatting and appendix",
    [
      [
        "in",
        "4 days",
        "James asked me to help prepare the board materials. Could you add a one-slide appendix with the customer concentration and cohort retention?",
      ],
      [
        "out",
        "3 days",
        "Of course. Customer concentration is 22% in the top account. I'll add cohorts by sign-up quarter.",
      ],
      [
        "in",
        "3 days",
        "Perfect. Could you send in the shared folder, not by email, so we can comment in-line?",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.james,
    "Intro to a pricing advisor",
    [
      [
        "in",
        "14 days",
        "An advisor I trust spent years on enterprise pricing at a large software company. I think he'd help with the committed-spend work. Want an introduction?",
      ],
      [
        "out",
        "14 days",
        "Yes please. The committed-spend drawdown work for NVIDIA would benefit most.",
      ],
      [
        "in",
        "13 days",
        "Introduced by separate email. He's travelling but will reply by Friday.",
      ],
    ],
    { tab: "other", archived: true }
  ),
  convo(
    external.julia,
    "Follow-up: ARR bridge and usage forecast",
    [
      [
        "in",
        "6 days",
        "The ARR bridge was clear. Could you share how you forecast usage-based revenue? We're comparing how companies treat committed versus variable usage in plans.",
      ],
      [
        "out",
        "5 days",
        "We forecast committed revenue contract by contract and usage by cohort, using a trailing 90-day average with a seasonal adjustment. I've attached the model.",
      ],
      [
        "in",
        "1 day",
        "Thanks, the cohort approach is sensible. We'll come back with questions after the partner meeting.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.james,
    "Quick question on the NVIDIA contract term",
    [
      [
        "in",
        "2 days",
        "Is the NVIDIA commitment multi-year, and does it have a termination for convenience clause? Asking for the board discussion.",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi James, the NVIDIA commitment is {{gap:1}} years, and there is {{gap:2}} a termination for convenience clause. I'll attach the relevant section of the order form to my reply.",
        gaps: [
          {
            id: 1,
            label: "Term length",
            question: "How many years is the NVIDIA commitment?",
          },
          {
            id: 2,
            label: "Termination clause",
            question:
              "Does the order form include termination for convenience?",
          },
        ],
      },
    }
  ),
  convo(
    external.amara,
    "Reference call scheduling",
    [
      [
        "in",
        "9 days",
        "Setting up reference calls with two of your customers for the partners meeting. Could you share contact details for the NVIDIA and Shopify finance leads?",
      ],
      [
        "out",
        "9 days",
        "Both have agreed. Olive Grant at NVIDIA and Marcus Bell at Shopify. I've copied them in so you can find a time directly.",
      ],
    ],
    { tab: "other", with: [external.olive, external.marcus] }
  ),
  convo(
    external.rohan,
    "Congratulations on the Shopify expansion",
    [
      [
        "in",
        "7 days",
        "Saw the news about the Shopify expansion. Fantastic. Let me know if an introduction to anyone else in that ecosystem would help.",
      ],
    ],
    { tab: "other" }
  ),
];
