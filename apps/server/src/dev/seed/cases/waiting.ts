import { MAIL_SUBJECTS, MAIL_TEXT } from "@avazal/chat-fixtures/mail-scenarios";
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
      text: MAIL_TEXT.meteredQuestion,
    },
    {
      from: TEST_OWNER,
      to: [tom],
      ago: "3 days",
      text: MAIL_TEXT.meteredAnswer,
    },
  ],
};

const dataRoom: SeedThread = {
  subject: MAIL_SUBJECTS.dataRoom,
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
  subject: MAIL_SUBJECTS.hiringPlan,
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
