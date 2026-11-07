import { MAIL_SUBJECTS, MAIL_TEXT } from "@avazal/fixtures/mail-scenarios";
import {
  Draft,
  DraftId,
  type ThreadDetail,
  type ThreadDraft,
} from "@avazal/schema/mail/ai";
import {
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { INVESTORS_ID } from "@/components/dev/settings/label-fixtures";

export const DESIGN_NOW = new Date(2026, 9, 21, 10, 15);

const october = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

const MAYA = "Maya Chen <maya.c@northwind.vc>";
const DANIEL = "Daniel Ortiz <danielo@harborproperty.com>";
const PRIYA = "Priya Raman <priyar@raman.co>";
const SARAH = "Sarah Kim <sarah.kim@harborproperty.com>";
const TOM = "Tom Becker <tombecker@becker.studio>";
const ANA = "Ana Ruiz <ana.ruiz@northwind.vc>";
const BEN = "Ben Ashworth <ben@ashworth.vc>";
const OWEN = "Owen Price <oprice@pricecapital.com>";
const NINA = "Nina Okafor <okafor@greenleafliving.com>";
const OLA = "Ola Martins <ola@greenleafliving.com>";
const JORDAN = "Jordan Lee <jordan@lumenhealth.com>";
const RACHEL = "Rachel Green <rachel_green@harborproperty.com>";
const SAM = "Sam Ito <sam@harborproperty.com>";

const SIGN_OFF = "Best,\nCharlie";

const draftOf = (
  key: string,
  to: readonly string[],
  draft: Draft
): ThreadDraft => ({
  id: DraftId.make(`mdrf_design_${key}`),
  status: { _tag: "Ready", draft },
  editedBody: null,
  regenerationFailedAt: null,
  heldSend: null,
  signature: null,
  recipients: { to, cc: [] },
  attachments: [],
  acceptance: null,
  times: null,
});

const MAYA_DRAFT = draftOf(
  "maya",
  [MAYA],
  new Draft({
    body: `Hi Maya,\n\nWednesday at 2 works for me. I'll send over an invite.\n\n${SIGN_OFF}`,
    gaps: [],
  })
);

const DANIEL_DRAFT = draftOf(
  "daniel",
  [DANIEL],
  new Draft({
    body: `Hi Daniel,\n\n6 months with an option to extend works for us.\n\nAfter that, the retention fee would be {{gap:1}} per month.\n\n${SIGN_OFF}`,
    gaps: [
      {
        id: 1,
        label: "amount",
        question: "What's the monthly retention fee after the pilot?",
      },
    ],
  })
);

const SARAH_DRAFT: ThreadDraft = {
  ...draftOf(
    "sarah",
    [SARAH],
    new Draft({
      body: `Hi Sarah,\n\nYes, the import handles CSV. 8 years is fine on our side.\n\n${SIGN_OFF}`,
      gaps: [],
    })
  ),
  status: {
    _tag: "Stale",
    draft: new Draft({
      body: `Hi Sarah,\n\nYes, the import handles CSV. 8 years is fine on our side.\n\n${SIGN_OFF}`,
      gaps: [],
    }),
    before: {
      messageId: "msg_design_sarah_1",
      from: SARAH,
      at: october(20, 16, 12),
    },
  },
};

const OWEN_DRAFT = draftOf(
  "owen",
  [OWEN],
  new Draft({
    body: "Hi Owen, just bumping this in case it got buried. Happy to walk the IC through the numbers on a quick call if that's easier.",
    gaps: [],
  })
);

const NINA_DRAFT = draftOf(
  "nina",
  [NINA, OLA],
  new Draft({
    body: "Hi both, just bumping this in case it got buried. Happy to walk Finance through the per-building numbers on a quick call.",
    gaps: [],
  })
);

const inbound = (id: string, from: string, sentAt: Date, text: string) =>
  message(id, { from, to: OWNER, sentAt, text });

const outbound = (id: string, to: string, sentAt: Date, text: string) =>
  message(id, { from: OWNER, to, sentAt, text });

const update = (
  key: string,
  from: string,
  subject: string,
  sentAt: Date,
  text: string,
  unread = false,
  html: string | null = null
): ThreadDetail =>
  thread(`thr_design_${key}`, {
    from,
    subject,
    tab: "updates",
    unread,
    messages: [{ ...inbound(`msg_design_${key}_1`, from, sentAt, text), html }],
  });

const STRIPE_INVOICE = `<!doctype html>
<html>
<head>
<meta name="color-scheme" content="light dark">
<style>
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#ffffff;color:#1a1a1a}
.card{width:100%;border:0.5px solid rgba(0,0,0,0.12);border-radius:8px;border-collapse:separate;border-spacing:0}
.pad{padding:24px}
.meta{font-size:12px;line-height:16px;color:#6b6b6b}
.amount{font-size:28px;line-height:34px;font-weight:600;color:#111111;padding-top:6px}
.paid{font-size:13px;line-height:18px;color:#555555;padding-top:6px}
.lines{width:100%;border-collapse:collapse;margin-top:18px;border-top:0.5px solid rgba(0,0,0,0.12)}
.lines td{height:36px;font-size:13px;line-height:16px;color:#333333;padding:0}
.lines .item td{border-bottom:0.5px solid rgba(0,0,0,0.12)}
.lines .total td{font-weight:500;color:#111111}
.right{text-align:right}
.button{display:inline-block;margin-top:18px;height:28px;line-height:28px;padding:0 12px;border-radius:6px;background:rgba(0,0,0,0.06);color:#111111;font-size:12px;font-weight:500;text-decoration:none}
@media (prefers-color-scheme: dark){
body{background:transparent;color:#f5f5f5}
.card{border-color:rgba(255,255,255,0.08)}
.meta{color:#797979}
.amount{color:#f5f5f5}
.paid{color:#a0a0a1}
.lines{border-top-color:rgba(255,255,255,0.08)}
.lines td{color:#c9c9cb}
.lines .item td{border-bottom-color:rgba(255,255,255,0.08)}
.lines .total td{color:#f5f5f5}
.button{background:rgba(255,255,255,0.06);color:#f5f5f5}
}
</style>
</head>
<body>
<table class="card" width="480" role="presentation"><tr><td class="pad">
<div class="meta">Invoice #4021 · Avazal Inc.</div>
<div class="amount">$240.00</div>
<div class="paid">Paid October 20, 2026</div>
<table class="lines" role="presentation">
<tr class="item"><td>Avazal Pro · Monthly × 4 seats</td><td class="right">$240.00</td></tr>
<tr class="total"><td>Total</td><td class="right">$240.00</td></tr>
</table>
<a class="button" href="https://dashboard.stripe.com/invoices">View invoice</a>
</td></tr></table>
</body>
</html>`;

const NINA_FOLDED: readonly [Date, boolean, string][] = [
  [
    october(6, 9, 20),
    true,
    "Happy to. Are you after one total or a breakdown?",
  ],
  [
    october(7, 11, 5),
    false,
    "One total is fine for now. Finance may want more later.",
  ],
  [october(8, 10, 40), true, "Great, I'll have a first pass to you by Friday."],
  [
    october(9, 16, 10),
    true,
    "First pass attached. This assumes all 40 buildings.",
  ],
  [
    october(12, 9, 30),
    false,
    "Thanks. Could you include the parking structures too?",
  ],
  [october(12, 14, 15), true, "Yes, I'll fold them into the same sheet."],
  [october(13, 11, 50), true, "Updated with parking included."],
  [october(14, 8, 45), false, "Perfect. Finance meets on the 20th."],
];

const NINA_MESSAGES = [
  inbound(
    "msg_design_nina_1",
    NINA,
    october(5, 10, 0),
    "Could you send over 2027 pricing before our budget meeting? We're planning for 40 buildings."
  ),
  ...NINA_FOLDED.map(([sentAt, fromOwner, text], index) =>
    fromOwner
      ? outbound(`msg_design_nina_${index + 2}`, NINA, sentAt, text)
      : inbound(`msg_design_nina_${index + 2}`, NINA, sentAt, text)
  ),
  inbound(
    "msg_design_nina_10",
    NINA,
    october(15, 9, 10),
    "Looping in Ola from Finance so she sees this directly."
  ),
  inbound(
    "msg_design_nina_11",
    OLA,
    october(15, 11, 25),
    "Could you split it per building rather than one total?"
  ),
  {
    ...message("msg_design_nina_12", {
      from: OWNER,
      to: `${NINA}, ${OLA}`,
      sentAt: october(16, 14, 30),
      text: "Hi Nina and Ola, attached is the 2027 pricing split across all 40 buildings. Let me know if Finance needs anything else before the 20th.",
    }),
    attachments: [
      {
        filename: "2027-pricing-by-building.pdf",
        contentType: "application/pdf",
        size: 212 * 1024,
      },
    ],
  },
];

export const DESIGN_THREADS: readonly ThreadDetail[] = [
  thread("thr_design_maya", {
    from: MAYA,
    subject: MAIL_SUBJECTS.partnerMeeting,
    tab: "needs_reply",
    unread: true,
    labels: [INVESTORS_ID],
    draft: MAYA_DRAFT,
    messages: [
      outbound(
        "msg_design_maya_1",
        MAYA,
        october(20, 16, 40),
        "Happy to set it up. Which days suit the partners?"
      ),
      inbound(
        "msg_design_maya_2",
        MAYA,
        october(21, 9, 58),
        "Tuesday is out for the partners. Wednesday at 2 or Thursday? Either works on our side."
      ),
    ],
  }),
  thread("thr_design_daniel", {
    from: DANIEL,
    subject: MAIL_SUBJECTS.redlines,
    tab: "needs_reply",
    unread: true,
    draft: DANIEL_DRAFT,
    messages: [
      outbound(
        "msg_design_daniel_1",
        DANIEL,
        october(19, 15, 0),
        "Sending over the pilot contract. Shout with any edits."
      ),
      inbound(
        "msg_design_daniel_2",
        DANIEL,
        october(21, 9, 12),
        "Legal is fine with everything except 7.2, the retention clause. Could we do 6 months with an option to extend? And what would the retention fee be after that?"
      ),
    ],
  }),
  update(
    "linear",
    "Linear <notifications@linear.app>",
    "Weekly digest",
    october(21, 8, 40),
    "12 issues closed, 4 opened in Avazal this week.",
    true
  ),
  update(
    "github",
    "GitHub <notifications@github.com>",
    "[avazal/core] Review requested on #418",
    october(21, 8, 12),
    "sam-ito requested your review on inbox day groups.",
    true
  ),
  thread("thr_design_priya", {
    from: PRIYA,
    subject: MAIL_SUBJECTS.lumenIntro,
    tab: "needs_reply",
    messages: [
      inbound(
        "msg_design_priya_1",
        PRIYA,
        october(21, 7, 58),
        "Charlie, meet Jordan. Their COO is replacing their CRM."
      ),
    ],
  }),
  thread("thr_design_rachel", {
    from: "Rachel Green, Sam Ito <rachel_green@harborproperty.com>",
    subject: "Harbor rollout timeline",
    tab: "waiting",
    waiting: { since: october(21, 7, 15), typicalReplyHours: null },
    messages: [
      inbound(
        "msg_design_rachel_1",
        RACHEL,
        october(16, 13, 45),
        "Depots 3 and 4 can go live the week of the 9th."
      ),
      message("msg_design_rachel_2", {
        from: OWNER,
        to: `${RACHEL}, ${SAM}`,
        sentAt: october(21, 7, 15),
        text: "Can we confirm depots 3 and 4 for the week of the 9th?",
      }),
    ],
  }),
  update(
    "calendly",
    "Calendly <notifications@calendly.com>",
    "New event: Jordan Lee",
    october(21, 7, 12),
    "Thursday 22nd October, 3:00 PM – 3:30 PM."
  ),
  update(
    "stripe",
    "Stripe <receipts@stripe.com>",
    "Your October invoice",
    october(20, 18, 2),
    "Invoice #4021 for $240.00 is now available.",
    false,
    STRIPE_INVOICE
  ),
  thread("thr_design_sarah", {
    from: SARAH,
    subject: MAIL_SUBJECTS.harborNotes,
    tab: "needs_reply",
    draft: SARAH_DRAFT,
    messages: [
      inbound(
        "msg_design_sarah_1",
        SARAH,
        october(20, 16, 12),
        "They need 8 years of tenant history before March."
      ),
    ],
  }),
  thread("thr_design_tom", {
    from: TOM,
    subject: "Lunch on Thursday?",
    tab: "needs_reply",
    messages: [
      inbound(
        "msg_design_tom_1",
        TOM,
        october(20, 11, 5),
        "Dishoom at 12:30 works for me if it does for you."
      ),
    ],
  }),
  update(
    "vercel",
    "Vercel <notifications@vercel.com>",
    "Deployment ready",
    october(20, 9, 41),
    "avazal-web is live on production."
  ),
  thread("thr_design_jordan", {
    from: JORDAN,
    subject: "Lumen Health demo",
    tab: "waiting",
    waiting: { since: october(20, 9, 30), typicalReplyHours: 48 },
    messages: [
      inbound(
        "msg_design_jordan_1",
        JORDAN,
        october(19, 8, 15),
        "Great to meet you. Would love to see a demo next week if you have time."
      ),
      outbound(
        "msg_design_jordan_2",
        JORDAN,
        october(20, 9, 30),
        "Thursday at 3 or Friday at 10 both work for a demo."
      ),
    ],
  }),
  update(
    "harbor",
    "Harbor Property Group <news@harborpg.com>",
    "October tenant newsletter",
    october(20, 8, 0),
    "Lift maintenance on the 28th, plus the new recycling schedule."
  ),
  thread("thr_design_ana", {
    from: ANA,
    subject: MAIL_SUBJECTS.boardDeck,
    tab: "needs_reply",
    labels: [INVESTORS_ID],
    messages: [
      inbound(
        "msg_design_ana_1",
        ANA,
        october(19, 17, 40),
        MAIL_TEXT.deckFeedback
      ),
    ],
  }),
  update(
    "notion",
    "Notion <notify@mail.notion.so>",
    "Your workspace summary",
    october(19, 9, 0),
    "3 pages edited, 2 comments waiting on you."
  ),
  update(
    "google",
    "Google Workspace <workspace-noreply@google.com>",
    "Security alert",
    october(19, 7, 31),
    "New sign-in on Mac from London, United Kingdom."
  ),
  thread("thr_design_ben", {
    from: BEN,
    subject: "Cohort numbers",
    tab: "needs_reply",
    labels: [INVESTORS_ID],
    messages: [
      inbound(
        "msg_design_ben_1",
        BEN,
        october(17, 10, 20),
        "+1, the retention slide is the one to lead with."
      ),
    ],
  }),
  thread("thr_design_owen", {
    from: OWEN,
    subject: "Pro-rata allocation",
    tab: "waiting",
    labels: [INVESTORS_ID],
    draft: OWEN_DRAFT,
    waiting: { since: october(17, 10, 5), typicalReplyHours: 24 },
    messages: [
      inbound(
        "msg_design_owen_1",
        OWEN,
        october(12, 9, 40),
        "Could you send over the pro-rata allocation before our IC on the 20th?"
      ),
      outbound(
        "msg_design_owen_2",
        OWEN,
        october(13, 10, 15),
        "Working on it, will have it over by the weekend."
      ),
      inbound(
        "msg_design_owen_3",
        OWEN,
        october(14, 12, 0),
        "Great, the IC meets on the 20th."
      ),
      {
        ...outbound(
          "msg_design_owen_4",
          OWEN,
          october(17, 10, 5),
          "Hi Owen, attached is the pro-rata allocation for the extension. Let me know if the IC needs anything else before the 20th."
        ),
        attachments: [
          {
            filename: "pro-rata-allocation.pdf",
            contentType: "application/pdf",
            size: 184 * 1024,
          },
        ],
      },
    ],
  }),
  thread("thr_design_nina", {
    from: "Nina Okafor, Ola Martins <okafor@greenleafliving.com>",
    subject: "Renewal pricing for 2027",
    tab: "waiting",
    draft: NINA_DRAFT,
    waiting: { since: october(16, 14, 30), typicalReplyHours: 24 },
    messages: NINA_MESSAGES,
  }),
  thread("thr_design_attio", {
    from: "Lena at Attio <lena@attio.com>",
    subject: "Quick question about your CRM stack",
    tab: "other",
    messages: [
      inbound(
        "msg_design_attio_1",
        "Lena at Attio <lena@attio.com>",
        october(16, 9, 10),
        "Saw Avazal is growing fast. Worth a 15-minute call?"
      ),
    ],
  }),
  thread("thr_design_seed", {
    from: "Daniel Ortiz +2 <dortiz@seedfund.vc>",
    subject: "Seed round intro",
    tab: "other",
    labels: [INVESTORS_ID],
    messages: [
      inbound(
        "msg_design_seed_1",
        "Daniel Ortiz <dortiz@seedfund.vc>",
        october(13, 16, 5),
        "Looping in Maya and Ana from Northwind, who lead our seed investments."
      ),
    ],
  }),
  thread("thr_design_dataroom", {
    from: RACHEL,
    subject: MAIL_SUBJECTS.dataRoom,
    tab: "other",
    labels: [INVESTORS_ID],
    messages: [
      inbound(
        "msg_design_dataroom_1",
        RACHEL,
        october(13, 11, 30),
        "Thanks for the invite, I can see everything now."
      ),
    ],
  }),
  thread("thr_design_owen_wire", {
    from: OWEN,
    subject: "Pre-seed wire confirmation",
    tab: "updates",
    labels: [INVESTORS_ID],
    messages: [
      inbound(
        "msg_design_owen_wire_1",
        OWEN,
        new Date(2025, 11, 12, 9, 15),
        "Funds sent this morning, should land by Monday."
      ),
    ],
  }),
  thread("thr_design_founders", {
    from: TOM,
    subject: "Intro from the Founders dinner",
    tab: "needs_reply",
    messages: [
      inbound(
        "msg_design_founders_1",
        TOM,
        new Date(2025, 7, 14, 15, 30),
        "Great meeting you last night — keen to stay in touch."
      ),
    ],
  }),
];
