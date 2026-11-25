import { external } from "@avazal/fixtures/story";
import type { SeedThread } from "../../seed-case";
import { convo, huddle } from "./shared";

export const CANDIDATE_THREADS: readonly SeedThread[] = [
  convo(
    external.rosa,
    "Interview: anything to prepare?",
    [
      [
        "in",
        "6 hours",
        "Looking forward to talking. Is there anything I should prepare, or read up on, before we meet?",
      ],
    ],
    {
      unread: true,
      draft: {
        _tag: "Ready",
        body: "Hi Rosa, looking forward to it too. Nothing to prepare. We'll talk through a system you've built and then sketch how you'd meter usage for an AI API. If you want some context, our docs on credits are a good place to start.",
      },
    }
  ),
  convo(
    external.rosa,
    "Staff Engineer: scheduling your loop",
    [
      [
        "out",
        "9 days",
        "Thanks for the screen with Daniel. We'd like to invite you to a four-part loop: system design, a coding session, a conversation with Tom and a chat with me.",
      ],
      [
        "in",
        "8 days",
        "Delighted. I'm free most afternoons next week, but mornings are difficult because of my current role.",
      ],
      [
        "out",
        "7 days",
        "Perfect. The loop is booked for Wednesday afternoon and Thursday afternoon, and the invites are on their way.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.ahmed,
    "Senior Product Designer: portfolio and next steps",
    [
      [
        "in",
        "10 days",
        "Thank you for the conversation. As discussed, here is my portfolio, including the checkout redesign I mentioned. I'd be glad to walk through any of it.",
      ],
      [
        "maya",
        "9 days",
        "Maya here. Loved the checkout case study, especially how you handled failed-payment states. Priya and I would like to set up a working session next.",
      ],
      ["in", "8 days", "That sounds great. I can do Monday or Tuesday."],
      [
        "maya",
        "7 days",
        "Tuesday at 11 works. We'll share a short design exercise beforehand about the credit balance card.",
      ],
    ],
    { tab: "other", with: [], cc: [] }
  ),
  convo(
    external.ahmed,
    "Offer details",
    [
      [
        "out",
        "2 days",
        "We loved the working session and would like to offer you the Senior Product Designer role. The written offer is attached. Equity, salary and start date are all in the letter.",
      ],
      [
        "in",
        "1 day",
        "I'm thrilled. I have two questions about the equity vesting schedule and whether remote work from Lisbon is possible for the first quarter.",
      ],
    ],
    {
      unread: true,
      tab: "needs_reply",
      draft: {
        _tag: "Ready",
        body: "Hi Ahmed, we're thrilled too. Vesting is {{gap:1}}, and working from Lisbon for the first quarter is fine. We'd just need your location for payroll. I can get on a call tomorrow if you'd like to talk it through.",
        gaps: [
          {
            id: 1,
            label: "Vesting schedule",
            question: "What vesting schedule applies to the offer?",
          },
        ],
      },
    }
  ),
  convo(
    external.megan,
    "Account Executive: reference check",
    [
      [
        "in",
        "7 days",
        "I've asked two former managers to expect your call. Their details are below, and they know to expect a call or email.",
      ],
      [
        "out",
        "6 days",
        "Thank you. I'll speak to both this week. We'll be in touch by Friday.",
      ],
      [
        "in",
        "1 day",
        "Thanks for the update. Please let me know if you need anything further from me.",
      ],
    ],
    { tab: "other" }
  ),
  convo(
    external.megan,
    "Account Executive: compensation expectations",
    [
      [
        "in",
        "13 days",
        "To save time later, my expectations are a base of $160,000 with a 50/50 split to variable. Does that fit your range for the role?",
      ],
      [
        "out",
        "12 days",
        "That's within range, although we weight equity higher. Let's discuss at the next conversation.",
      ],
    ],
    { tab: "other" }
  ),
  huddle(
    "Hiring: Staff Engineer debrief",
    ["charlie", "daniel", "tom"],
    [
      [
        "daniel",
        "5 days",
        "System design was excellent. Rosa asked about idempotency without prompting, and her coding session was clean and well tested. Strong yes from me.",
      ],
      [
        "tom",
        "5 days",
        "Agree. Great communication and curiosity about how credits and invoices interact. Strong yes. Only concern is notice period: she said eight weeks.",
      ],
      [
        "charlie",
        "4 days",
        "Let's make the offer. I'll ask whether we can shorten the notice period.",
      ],
    ]
  ),
  huddle(
    "Hiring: designer debrief",
    ["charlie", "maya", "priya"],
    [
      [
        "maya",
        "6 days",
        "Ahmed's working session was strong. He sketched three versions of the credit balance card in the hour and spoke well about failed-payment states. I'm a yes.",
      ],
      [
        "priya",
        "6 days",
        "A yes from me too. He pushed back on one of my suggestions with a good reason, which is what I want.",
      ],
    ],
    { tab: "other" }
  ),
];
