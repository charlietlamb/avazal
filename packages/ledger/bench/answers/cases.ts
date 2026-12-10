interface Message {
  readonly key?: string;
  readonly minutesAgo: number;
  readonly text: string;
  readonly thread?: string;
  readonly user: string;
}

export interface Case {
  readonly id: string;
  readonly kind: string;
  readonly messages: readonly Message[];
  readonly open: readonly string[];
}

export const USERS = ["UMAYA", "UDAN", "UPRIYA", "UINES", "UCHARLIE", "UJOHN"];

const DAY = 24 * 60;

const deck = (minutesAgo: number): Message => ({
  key: "deck",
  user: "UMAYA",
  minutesAgo,
  text: "<@UDAN> can you send me the updated pricing deck for Acme?",
});

const charlieBacklog: readonly Message[] = [
  {
    key: "hiring",
    user: "UMAYA",
    minutesAgo: 5 * DAY,
    text: "<@UCHARLIE> can you approve the Q4 hiring plan when you get a chance?",
  },
  {
    key: "billing",
    user: "UDAN",
    minutesAgo: 3 * DAY,
    text: "<@UCHARLIE> could you look at the Stripe billing alert from last night?",
  },
  {
    key: "copy",
    user: "UPRIYA",
    minutesAgo: 2 * DAY,
    text: "<@UCHARLIE> can you review the onboarding email copy?",
  },
];

export const CASES: readonly Case[] = [
  {
    id: "late-answer-21",
    kind: "late answer",
    messages: [
      deck(60),
      {
        user: "UDAN",
        minutesAgo: 39,
        text: "Just put the updated Acme pricing deck in the shared drive under Sales/Acme.",
      },
    ],
    open: [],
  },
  {
    id: "late-unrelated-77",
    kind: "unrelated post",
    messages: [
      deck(90),
      {
        user: "UDAN",
        minutesAgo: 13,
        text: "Lunch is in the kitchen if anyone wants some.",
      },
    ],
    open: ["deck"],
  },
  {
    id: "answer-to-older-ask",
    kind: "two open asks",
    messages: [
      deck(150),
      {
        key: "deploy",
        user: "UMAYA",
        minutesAgo: 100,
        text: "<@UDAN> could you also check whether the staging deploy finished?",
      },
      {
        user: "UDAN",
        minutesAgo: 23,
        text: "The Acme pricing deck is in the drive now.",
      },
    ],
    open: ["deploy"],
  },
  {
    id: "two-askers",
    kind: "two open asks",
    messages: [
      {
        key: "q3",
        user: "UPRIYA",
        minutesAgo: 120,
        text: "<@UDAN> what were the final Q3 revenue numbers?",
      },
      {
        key: "onboarding",
        user: "UMAYA",
        minutesAgo: 60,
        text: "<@UDAN> can you review the onboarding doc?",
      },
      {
        user: "UDAN",
        minutesAgo: 26,
        text: "Q3 revenue closed at $1.24M, the breakdown is in the finance sheet.",
      },
    ],
    open: ["onboarding"],
  },
  {
    id: "will-check-later",
    kind: "acknowledgement",
    messages: [
      deck(50),
      {
        user: "UDAN",
        minutesAgo: 30,
        text: "On it, will send the deck later today.",
      },
    ],
    open: [],
  },
  {
    id: "follow-up-question",
    kind: "follow-up question",
    messages: [
      deck(45),
      {
        user: "UDAN",
        minutesAgo: 25,
        text: "Which deck do you mean, the Q3 one or the renewal one?",
      },
    ],
    open: ["deck"],
  },
  {
    id: "teammate-answer",
    kind: "teammate answer",
    messages: [
      {
        key: "contract",
        user: "UMAYA",
        minutesAgo: 60,
        text: "<@UDAN> where is the signed Acme contract stored?",
      },
      {
        user: "UINES",
        minutesAgo: 55,
        thread: "contract",
        text: "I think Dan has it somewhere, let me look too",
      },
      {
        user: "UINES",
        minutesAgo: 20,
        text: "Found it: the signed Acme contract is in Legal/Contracts/Acme-2026.pdf",
      },
    ],
    open: [],
  },
  {
    id: "quick-withdrawal",
    kind: "withdrawal",
    messages: [
      deck(30),
      { user: "UMAYA", minutesAgo: 29, text: "nvm, found it myself" },
    ],
    open: [],
  },
  {
    id: "late-withdrawal",
    kind: "withdrawal",
    messages: [
      deck(60),
      {
        user: "UMAYA",
        minutesAgo: 20,
        text: "Never mind about the deck, Priya already sent it over.",
      },
    ],
    open: [],
  },
  {
    id: "continues-own",
    kind: "continues own message",
    messages: [
      {
        key: "review",
        user: "UMAYA",
        minutesAgo: 30,
        text: "<@UDAN> can you review the Acme contract?",
      },
      {
        user: "UMAYA",
        minutesAgo: 29,
        text: "It's v3 in the legal folder, mainly the payment terms section.",
      },
    ],
    open: ["review"],
  },
  {
    id: "charlie-late-replies",
    kind: "late answer",
    messages: [
      ...charlieBacklog,
      {
        key: "blog",
        user: "UJOHN",
        minutesAgo: 100,
        text: "<@UCHARLIE> can you confirm the launch date for the Stripe blog post?",
      },
      {
        user: "UCHARLIE",
        minutesAgo: 79,
        text: "Morning all, standup moved to 10:30 today",
      },
      {
        user: "UCHARLIE",
        minutesAgo: 66,
        text: "Do we have the final hero image from design yet?",
      },
      {
        user: "UCHARLIE",
        minutesAgo: 23,
        text: "Stripe blog post launches Thursday at 9am PT",
      },
    ],
    open: ["hiring", "billing", "copy"],
  },
  {
    id: "charlie-unrelated",
    kind: "unrelated post",
    messages: [
      ...charlieBacklog,
      { user: "UCHARLIE", minutesAgo: 10, text: "Deploying the web app now" },
    ],
    open: ["hiring", "billing", "copy"],
  },
  {
    id: "charlie-older-answer",
    kind: "two open asks",
    messages: [
      ...charlieBacklog,
      {
        user: "UCHARLIE",
        minutesAgo: 15,
        text: "Looked at the Stripe billing alert, it was a retried webhook, nothing to do.",
      },
    ],
    open: ["hiring", "copy"],
  },
];
