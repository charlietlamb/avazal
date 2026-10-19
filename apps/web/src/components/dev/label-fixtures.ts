import {
  type LabelPreview,
  Probability,
  SmartLabel,
  SmartLabelId,
} from "@avazal/schema/mail-ai";

export const INVESTORS_ID = SmartLabelId.make("slbl_investors");
export const CUSTOMERS_ID = SmartLabelId.make("slbl_customers");
export const INTROS_ID = SmartLabelId.make("slbl_intros");

export const INVESTORS = new SmartLabel({
  id: INVESTORS_ID,
  name: "Investors",
  description:
    "Partners, associates and angels at funds writing to me about our round, updates or a meeting. Not fund newsletters, event invites or recruiters at VC firms.",
  color: "violet",
});

export const FIXTURE_LABELS: readonly SmartLabel[] = [
  INVESTORS,
  new SmartLabel({
    id: CUSTOMERS_ID,
    name: "Customers",
    description:
      "People at property management companies using or piloting Avazal: contracts, onboarding, data imports and support. Not vendors selling to us.",
    color: "green",
  }),
  new SmartLabel({
    id: INTROS_ID,
    name: "Intros",
    description:
      "Someone introducing me to a new person by email, or replying to an intro. Not cold outreach from people I don't know.",
    color: "yellow",
  }),
];

const LIMIT_NAMES = [
  ["Hiring", "blue"],
  ["Legal", "red"],
  ["Press", "pink"],
  ["Partners", "teal"],
  ["Advisors", "orange"],
  ["Travel", "gray"],
  ["Board", "violet"],
] as const;

export const LIMIT_LABELS: readonly SmartLabel[] = [
  ...FIXTURE_LABELS,
  ...LIMIT_NAMES.map(
    ([name, color]) =>
      new SmartLabel({
        id: SmartLabelId.make(`slbl_${name.toLowerCase()}`),
        name,
        description: `Mail about ${name.toLowerCase()}.`,
        color,
      })
  ),
];

const probability = (value: number) => Probability.make(value);

export const INVESTORS_PREVIEW: LabelPreview = {
  scanned: 50,
  matches: [
    {
      messageId: "mmsg_maya_1",
      threadId: "mthr_maya",
      subject: "Partner meeting next week?",
      from: "Maya Chen",
      probability: probability(0.96),
    },
    {
      messageId: "mmsg_james_1",
      threadId: "mthr_james",
      subject: "Data room access",
      from: "James Wu",
      probability: probability(0.91),
    },
    {
      messageId: "mmsg_ridge_1",
      threadId: "mthr_ridge",
      subject: "Q3 portfolio update from Ridgeline",
      from: "Ridgeline Ventures",
      probability: probability(0.74),
    },
  ],
};
