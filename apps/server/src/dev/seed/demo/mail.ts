import {
  BRANDS,
  COMPANY,
  charlie,
  external,
  PULLS,
  pullUrl,
  REPOSITORY,
  team,
} from "@avazal/fixtures/story";
import type { Duration } from "effect";
import {
  type Person,
  person,
  type SeedCases,
  type SeedThread,
} from "../seed-case";

const NOTIFICATION = { "auto-submitted": "auto-generated" };
const NEWSLETTER = {
  "list-unsubscribe": "<https://example.com/unsubscribe>",
  "list-id": "newsletter.example.com",
};

const github = person("GitHub", "notifications@github.com");

const update = (
  from: Person,
  subject: string,
  text: string,
  ago: Duration.DurationInput,
  unread = false,
  headers: Readonly<Record<string, string>> = NOTIFICATION
): SeedThread => ({
  subject,
  triage: "automated",
  headers,
  messages: [{ from, to: [charlie], ago, text, unread }],
});

const NEEDS_REPLY: readonly SeedThread[] = [
  {
    subject: "Pilot dashboard beta: Thursday review",
    triage: "needs_reply",
    messages: [
      {
        from: charlie,
        to: [external.ana],
        cc: [team.maya],
        ago: "2 days",
        text: "Hi Ana, the pilot dashboard beta is ready for your team. Maya will walk everyone through credits, the dollar totals and the export on Thursday.",
      },
      {
        from: external.ana,
        to: [charlie],
        cc: [team.maya, external.olive],
        ago: "50 minutes",
        unread: true,
        text: "Thursday works. Olive from finance will join too, she wants to see how credits reconcile against the invoice.\n\nCan you send logins for the three of us beforehand, and confirm the dashboard will show October usage?\n\nAna",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi Ana, great, glad Olive can join. Maya will send logins for all three of you today, and the dashboard covers October usage in full, reconciled line by line against the invoice. See you Thursday.",
    },
  },
  {
    subject: "Credit rate card: two questions",
    triage: "needs_reply",
    messages: [
      {
        from: external.olive,
        to: [charlie],
        cc: [external.ana],
        ago: "3 hours",
        unread: true,
        text: "Hi Charlie, finance has been through the rate card. Two questions before we sign off:\n\n1. Do unused credits roll over at the end of the quarter?\n2. What happens if a team goes over their committed credits mid-month?\n\nThanks,\nOlive",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi Olive, thanks for going through it. Unused credits roll over for {{gap:1}}, then expire. If a team goes over its commitment mid-month, usage keeps running and the overage is billed at {{gap:2}} on the next invoice, so nobody gets cut off.",
      gaps: [
        {
          id: 1,
          label: "Rollover period",
          question: "How long do unused credits roll over?",
        },
        {
          id: 2,
          label: "Overage rate",
          question: "What rate is overage billed at?",
        },
      ],
    },
  },
  {
    subject: "Board meeting next week",
    triage: "needs_reply",
    messages: [
      {
        from: external.james,
        to: [charlie],
        cc: [team.tom],
        ago: "5 hours",
        unread: true,
        text: "Charlie, looking forward to next week. Could you send the deck by Monday so the partners can read it ahead of time? I'd also like 15 minutes on the Northwind pilot and what it means for the usage-based pricing story.\n\nJames",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi James, will do, the deck will be with you by Monday morning. I've added a Northwind section: where the pilot is, what finance thinks of the credit model, and what it means for pricing across the rest of the book. Happy to give it 15 minutes.",
    },
  },
  {
    subject: "Overage pricing for Acme",
    triage: "needs_reply",
    messages: [
      {
        from: external.ben,
        to: [charlie],
        ago: "1 day",
        text: "Hi Charlie, we're about to triple our inference volume and our current plan's overage pricing would make that painful. Is there a committed-use option?",
      },
      {
        from: charlie,
        to: [external.ben],
        cc: [team.sarah],
        ago: "22 hours",
        text: "Hi Ben, there is. Committed credits come in at a lower unit rate. Sarah is copied and can share numbers.",
      },
      {
        from: external.ben,
        to: [charlie],
        cc: [team.sarah],
        ago: "95 minutes",
        unread: true,
        text: "Thanks both. Could we get on a call tomorrow afternoon? I'll bring our forecast for the next two quarters.",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi Ben, tomorrow afternoon works. I've sent an invite for 15:00 with Sarah. Bring the forecast and we'll come with committed-use pricing for both quarters.",
    },
  },
  {
    subject: "Harbor renewal: order form",
    triage: "needs_reply",
    messages: [
      {
        from: external.nina,
        to: [charlie],
        cc: [team.sarah],
        ago: "1 day",
        text: "Signed order form attached. Two more years, very happy with how the team has supported us.\n\nOne thing: invoices should now go to our new entity, Harbor Operations Ltd. Can you update that before the next run?\n\nNina",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi Nina, thank you, and we're really glad to keep working together. Sarah will move invoicing to Harbor Operations Ltd today, so the next run goes to the new entity.",
    },
  },
  {
    subject: "Interview: anything to prepare?",
    triage: "needs_reply",
    messages: [
      {
        from: external.rosa,
        to: [charlie],
        ago: "6 hours",
        text: "Hi Charlie, looking forward to talking. Is there anything I should prepare, or read up on, before we meet?\n\nRosa",
      },
    ],
    draft: {
      _tag: "Ready",
      body: "Hi Rosa, looking forward to it too. Nothing to prepare. We'll talk through a system you've built and then sketch how you'd meter usage for an AI API. If you want some context, our docs on credits are a good place to start.",
    },
  },
  {
    subject: "Billing migration plan",
    triage: "needs_reply",
    messages: [
      {
        from: external.lena,
        to: [charlie],
        cc: [team.daniel],
        ago: "26 hours",
        text: `Hi Charlie, the migration plan for moving ${COMPANY.name}'s invoicing onto Paylark usage meters is in the doc. Could you or Daniel review the cutover section by Friday?`,
      },
    ],
  },
  {
    subject: "Dashboard copy: final sign-off",
    triage: "needs_reply",
    messages: [
      {
        from: team.maya,
        to: [charlie],
        cc: [team.priya],
        ago: "35 minutes",
        unread: true,
        text: 'Priya\'s final pass on the dashboard copy is in the canvas. Can you sign off before Thursday\'s review? The only open question is whether we say "credits" or "usage credits" in the header.',
      },
    ],
  },
];

const OTHER: readonly SeedThread[] = [
  {
    subject: "Lisbon offsite: flights and rooms",
    triage: "other",
    messages: [
      {
        from: team.tom,
        to: [charlie, team.maya, team.daniel, team.priya, team.sarah],
        ago: "2 days",
        text: "Flights are booked for everyone, confirmations in your inbox. Rooms are at the same place as last year. Agenda draft to follow.",
      },
    ],
  },
  {
    subject: "Postmortem: proration double charge",
    triage: "other",
    messages: [
      {
        from: team.daniel,
        to: [charlie, team.tom],
        ago: "30 hours",
        text: `Write-up for last week's double charge on mid-cycle upgrades. Root cause was the proration line being applied twice when a plan changed inside the billing period. Fixed in ${pullUrl(PULLS.proration.number)}, refunds went out on the same day.`,
      },
    ],
  },
  {
    subject: "Harbor renewed for two years",
    triage: "other",
    messages: [
      {
        from: team.sarah,
        to: [charlie, team.tom],
        ago: "20 hours",
        text: "Harbor signed. Two years, 30% more committed credits than last year. Nina was full of praise for the support team.",
      },
    ],
  },
];

const UPDATES: readonly SeedThread[] = [
  update(
    github,
    `[${REPOSITORY.full}] ${PULLS.invoiceV3.title} (#${PULLS.invoiceV3.number})`,
    `Tom Becker requested your review on ${pullUrl(PULLS.invoiceV3.number)}.`,
    "40 minutes",
    true
  ),
  update(
    github,
    `[${REPOSITORY.full}] ${PULLS.proration.title} (#${PULLS.proration.number})`,
    `Merged #${PULLS.proration.number} into main.`,
    "26 hours"
  ),
  update(
    person(BRANDS.paylark.name, `notifications@${BRANDS.paylark.domain}`),
    "Your payout is on the way",
    "A payout of $42,180.00 is on the way to your bank account ending in 4410. It covers 118 charges.",
    "4 hours",
    true
  ),
  update(
    person("Linear", "digest@linear.app"),
    "Your weekly Linear digest",
    "Billing team: 14 issues completed, 4 in review and 6 started this week.",
    "1 day"
  ),
  update(
    person(BRANDS.skyhook.name, `deploys@${BRANDS.skyhook.domain}`),
    `Production deployment ready: ${COMPANY.slug}-dashboard`,
    "Production deployment of main is ready.",
    "3 hours"
  ),
  update(
    external.ben,
    "Invitation: Acme overage pricing",
    "Ben Carter has invited you to Acme overage pricing. Join with Google Meet.",
    "80 minutes",
    true
  ),
  update(
    person(BRANDS.brightcard.name, `receipts@${BRANDS.brightcard.domain}`),
    "Receipt: Nimbus Cloud",
    "Your card ending in 2291 was charged $3,912.44 by Nimbus Cloud.",
    "2 days"
  ),
  update(
    person("The Pricing Letter", "editor@pricingletter.test"),
    "How the best AI companies price usage",
    "This week: credits, commitments and overage, with lessons from 30 AI startups.",
    "3 days",
    false,
    NEWSLETTER
  ),
];

export const DEMO_CASES: SeedCases = {
  threads: [...NEEDS_REPLY, ...OTHER, ...UPDATES],
  compose: [
    {
      to: [external.james],
      subject: "Investor update",
      body: "Hi James,\n\nQuick update ahead of the board: Harbor renewed for two years, the Northwind pilot dashboard is in beta, and Acme is moving to committed credits.\n\nCharlie",
    },
  ],
};
