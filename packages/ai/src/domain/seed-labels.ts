import type { SmartLabelInput } from "@avazal/schema/mail-ai";

export const SEED_LABELS: readonly SmartLabelInput[] = [
  {
    name: "Investors",
    description:
      "Current or prospective investors writing to me about my company: fundraising, investor updates, diligence, board matters, and check-ins. Not VC newsletters, event invitations sent to many founders, or promotions from fundraising tools.",
    color: "violet",
  },
  {
    name: "Customers",
    description:
      "People at companies that use or are evaluating my product writing about their account: questions, bug reports, feedback, renewals, and contracts. Not vendors billing me and not product announcements from other companies.",
    color: "green",
  },
  {
    name: "Intros",
    description:
      "Someone introducing me to another person, or asking me to make or accept an introduction. Not product introductions, launch announcements, or 'introducing our new feature' emails.",
    color: "blue",
  },
];
