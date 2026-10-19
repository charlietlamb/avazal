import { ana, james, TEST_OWNER, tom } from "../people";
import type { SeedThread } from "../seed-case";

const pricing: SeedThread = {
  subject: "Usage-based pricing questions",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    {
      from: tom,
      to: [TEST_OWNER],
      ago: "4 days",
      text: "Do you support metered tiers, or only seat based?",
    },
    {
      from: TEST_OWNER,
      to: [tom],
      ago: "3 days",
      text: "Yes, metered tiers are supported. I've attached a sample plan for 50k events a month. Could you share your rough volumes so I can price it properly?",
    },
  ],
};

const dataRoom: SeedThread = {
  subject: "Data room access",
  triage: "needs_reply",
  labels: ["Investors"],
  messages: [
    {
      from: james,
      to: [TEST_OWNER],
      ago: "6 days",
      text: "Could you share data room access before our IC on the 24th?",
    },
    {
      from: TEST_OWNER,
      to: [james],
      ago: "5 days",
      text: "Shared with you and the team. Let me know if anything is missing.",
    },
  ],
};

const hiringPlan: SeedThread = {
  subject: "Hiring plan for Q1",
  triage: "needs_reply",
  labels: ["Investors"],
  messages: [
    {
      from: ana,
      to: [TEST_OWNER],
      ago: "27 days",
      text: "Before the board meeting, could you send over where you've landed on Q1 hiring?",
    },
    {
      from: TEST_OWNER,
      to: [ana],
      ago: "26 days",
      text: "Hi Ana, sharing where we've landed on Q1 hiring before the board meeting. Two engineers in January, a designer in March, and we push the second backend role to Q2.",
    },
  ],
};

export const WAITING: readonly SeedThread[] = [pricing, dataRoom, hiringPlan];
