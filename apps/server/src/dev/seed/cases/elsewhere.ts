import { Duration } from "effect";
import { daniel, leo, maya, sam, TEST_OWNER } from "../people";
import type { Person, SeedThread } from "../seed-case";

const offsite: SeedThread = {
  subject: "Offsite venue options",
  triage: "other",
  messages: [
    {
      from: sam,
      to: [TEST_OWNER],
      ago: "50 hours",
      text: "Two options for the offsite, both within an hour of the office.",
    },
  ],
};

const q3Thanks: SeedThread = {
  subject: "Q3 update",
  triage: "other",
  labels: ["Investors"],
  messages: [
    {
      from: maya,
      to: [TEST_OWNER],
      ago: "9 days",
      text: "Hi Charlie, could you share the Q3 numbers before our call?",
    },
    {
      from: TEST_OWNER,
      to: [maya],
      ago: "214 hours",
      text: "hey maya, attached the q3 summary. revenue up 18%, burn flat. happy to walk through it thursday.\n\nc",
    },
    {
      from: maya,
      to: [TEST_OWNER],
      ago: "212 hours",
      text: "Perfect, thanks. Thursday works.",
    },
  ],
};

interface PastReply {
  readonly daysAgo: number;
  readonly from: Person;
  readonly inbound: string;
  readonly reply: string;
  readonly subject: string;
}

const pastReply = ({
  from,
  subject,
  inbound,
  reply,
  daysAgo,
}: PastReply): SeedThread => ({
  subject,
  triage: "needs_reply",
  archived: true,
  messages: [
    { from, to: [TEST_OWNER], ago: Duration.days(daysAgo), text: inbound },
    {
      from: TEST_OWNER,
      to: [from],
      ago: Duration.subtract(Duration.days(daysAgo), Duration.hours(1)),
      text: reply,
    },
  ],
});

const PAST_REPLIES: readonly SeedThread[] = [
  pastReply({
    from: maya,
    subject: "Intro to Priya",
    inbound: "Would an intro to Priya at Foundry be useful?",
    reply:
      "hey maya, yes please, that would be great. they're exactly the kind of team we want to talk to.\n\nc",
    daysAgo: 35,
  }),
  pastReply({
    from: maya,
    subject: "Board deck",
    inbound: "Can you send the board deck a day early this time?",
    reply: "hey maya, will do. you'll have it wednesday night.\n\nc",
    daysAgo: 41,
  }),
  pastReply({
    from: daniel,
    subject: "Pilot kickoff",
    inbound: "Ready to kick off the pilot next week?",
    reply:
      "hey daniel, yes, ready on our side. i'll send the onboarding checklist tomorrow.\n\nc",
    daysAgo: 48,
  }),
  pastReply({
    from: leo,
    subject: "Hiring plan",
    inbound: "Thoughts on the hiring plan doc?",
    reply:
      "hey leo, looks good. let's push the second backend role to january.\n\nc",
    daysAgo: 55,
  }),
];

export const ELSEWHERE: readonly SeedThread[] = [
  offsite,
  q3Thanks,
  ...PAST_REPLIES,
];
