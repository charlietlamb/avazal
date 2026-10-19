import { CUSTOMERS_ID, INVESTORS_ID } from "@/components/dev/label-fixtures";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail-fixture-builders";
import { sentDraft } from "@/components/dev/mail-fixture-drafts";

const TOM = "Tom Becker <tom@quantly.io>";
const JAMES = "James Wu <james@ridgeline.vc>";
const STRIPE = "Stripe <notifications@stripe.com>";
const LINEAR = "Linear <digest@linear.app>";
const VERCEL = "Vercel <notifications@vercel.com>";
const LENNY = "Lenny's Newsletter <lenny@substack.com>";
const ALEX = "Alex Rivera <alex@gmail.com>";
const CONF = "SaaStr Events <events@saastr.com>";

export const WAITING = [
  thread("mthr_tom", {
    from: TOM,
    labels: [CUSTOMERS_ID],
    subject: "Re: Usage-based pricing questions",
    tab: "waiting",
    waiting: { since: at(16, 9, 0), typicalReplyHours: 20 },
    draft: sentDraft("tom", TOM),
    messages: [
      message("mmsg_tom_1", {
        from: TOM,
        to: OWNER,
        sentAt: at(14, 16, 0),
        text: "Do you support metered tiers, or only seat based?",
      }),
      message("mmsg_tom_2", {
        from: OWNER,
        to: TOM,
        sentAt: at(16, 9, 0),
        text: "Yes, metered tiers are supported. I've attached a sample plan for 50k events a month. Could you share your rough volumes so I can price it properly?",
      }),
    ],
  }),
  thread("mthr_james", {
    from: JAMES,
    labels: [INVESTORS_ID],
    subject: "Data room access",
    tab: "waiting",
    waiting: { since: at(15, 11, 0), typicalReplyHours: null },
    messages: [
      message("mmsg_james_1", {
        from: OWNER,
        to: JAMES,
        sentAt: at(15, 11, 0),
        text: "Hi James, here's the data room link. Let me know if anything is missing.",
      }),
    ],
  }),
];

export const UPDATES = [
  thread("mthr_stripe", {
    from: STRIPE,
    subject: "Payout of $18,420.00 is on the way",
    tab: "updates",
    messages: [
      message("mmsg_stripe_1", {
        from: STRIPE,
        to: OWNER,
        sentAt: at(19, 8, 31),
        text: "Arrives Oct 21.\n\nAmount: $18,420.00\nCovers: Oct 11 – 17, 42 charges",
      }),
    ],
  }),
  thread("mthr_linear", {
    from: LINEAR,
    subject: "Weekly digest for Avazal",
    tab: "updates",
    messages: [
      message("mmsg_linear_1", {
        from: LINEAR,
        to: OWNER,
        sentAt: at(17, 7, 0),
        text: "12 issues completed, 3 in review",
      }),
    ],
  }),
  thread("mthr_vercel", {
    from: VERCEL,
    subject: "Deployment ready for avazal",
    tab: "updates",
    override: { _tag: "Move", tab: "updates" },
    messages: [
      message("mmsg_vercel_1", {
        from: VERCEL,
        to: OWNER,
        sentAt: at(17, 18, 44),
        text: "Production · main · 4fe70a1",
      }),
    ],
  }),
  thread("mthr_lenny", {
    from: LENNY,
    subject: "How the best teams run pricing",
    tab: "updates",
    messages: [
      message("mmsg_lenny_1", {
        from: LENNY,
        to: OWNER,
        sentAt: at(16, 6, 30),
        text: "This week: pricing committees, annual reviews and why most teams raise prices too late.",
      }),
    ],
  }),
];

export const OTHER = [
  thread("mthr_alex", {
    from: ALEX,
    subject: "Coffee when you're in SF?",
    tab: "other",
    unread: true,
    messages: [
      message("mmsg_alex_1", {
        from: ALEX,
        to: OWNER,
        sentAt: at(18, 20, 15),
        text: "Saw you'll be in town next week. No agenda, would just be good to catch up.",
      }),
    ],
  }),
  thread("mthr_saastr", {
    from: CONF,
    subject: "Your speaker slot is confirmed",
    tab: "other",
    messages: [
      message("mmsg_saastr_1", {
        from: CONF,
        to: OWNER,
        sentAt: at(15, 13, 0),
        text: "You're on stage Thursday at 2:40 PM. Slides are due a week before.",
      }),
    ],
  }),
];
