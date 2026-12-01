import type { ThreadDetail, ThreadMessage } from "@avazal/schema/mail/ai";
import type { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";
import type { FixtureState } from "@/components/dev/dev-states";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { EMAIL_CORPUS } from "@/mail/fixtures/emails";

const MAYA = "Maya Chen <maya@northbeam.vc>";
const PRIYA = "Priya Raman <priya@foundry.co>";
const LENA = "Lena Ortiz <lena@harborpm.com>";
const FIGMA = "Figma <no-reply@figma.com>";
const DESIGN_NEWSLETTER = "designed-mailchimp-newsletter";

const LONG_BODIES = [
  "Kicking off the pilot. Can we agree a start date this week?",
  "Works for us. Which workspace should we provision first?",
  "The Northwind one. I'll send the admin list tomorrow.",
  "Admin list attached in the data room. Two people are missing.",
  "Added them. Do we need a security review before go-live?",
  "Yes, a short one. Their team will want the SOC 2 report.",
  "Shared. They also asked about data residency.",
  "EU only for the pilot, and we can pin it in the contract.",
  "Good. I'll flag it for legal.",
  "Legal is fine with the residency language.",
  "Great. Locking the start date for the 26th.",
  "Confirmed. Talk Thursday.",
];

const longThread = () => {
  const days = [1, 2, 3, 3, 4, 5, 6, 7, 7, 8, 14, 19];
  return thread("mthr_long", {
    from: MAYA,
    subject: "Pilot kickoff and rollout plan",
    tab: "needs_reply",
    messages: LONG_BODIES.map((text, index) =>
      message(`mmsg_long_${index}`, {
        from: index % 2 === 0 ? MAYA : OWNER,
        to: index % 2 === 0 ? OWNER : MAYA,
        sentAt: at(days[index] ?? 19, 9 + (index % 5)),
        text,
      })
    ),
  });
};

const newsletterHtml = () => {
  const fixture = EMAIL_CORPUS.find((item) => item.slug === DESIGN_NEWSLETTER);
  if (fixture === undefined) {
    throw new Error(`missing corpus fixture ${DESIGN_NEWSLETTER}`);
  }
  return fixture;
};

const newsletterThread = () =>
  thread("mthr_newsletter", {
    from: FIGMA,
    subject: "Config 2026: what shipped",
    tab: "updates",
    messages: [
      {
        ...message("mmsg_newsletter_1", {
          from: FIGMA,
          to: OWNER,
          sentAt: at(18, 8, 2),
          text: newsletterHtml().text,
        }),
        html: newsletterHtml().html,
      },
    ],
  });

const file = (
  filename: string,
  contentType: string,
  size: number
): ReceivedAttachment => ({ filename, contentType, size });

export const ATTACHMENT_MESSAGE_ID = "mmsg_attachments_1";

const ATTACHMENTS: readonly ReceivedAttachment[] = [
  ...Array.from({ length: 6 }, (_, index) =>
    file(`site-visit-${index + 1}.png`, "image/png", 1_400_000 + index * 90_000)
  ),
  file("Pilot-agreement-v3.pdf", "application/pdf", 482_000),
  file("Rollout-budget.xlsx", "application/vnd.ms-excel", 96_000),
];

const attachmentsThread = () =>
  thread("mthr_attachments", {
    from: MAYA,
    subject: "Site visit photos and paperwork",
    tab: "needs_reply",
    messages: [
      {
        ...message(ATTACHMENT_MESSAGE_ID, {
          from: MAYA,
          to: OWNER,
          sentAt: at(18, 15, 20),
          text: "Photos from yesterday's visit, plus the latest agreement and the rollout budget.",
        }),
        attachments: ATTACHMENTS,
      },
    ],
  });

const GUESTS = [
  "Ana Souza",
  "Ben Okafor",
  "Chloe Martin",
  "Dev Patel",
  "Elif Demir",
  "Felix Wagner",
  "Grace Liu",
  "Hugo Silva",
  "Iris Novak",
  "Jonas Berg",
  "Kira Tanaka",
  "Leo Costa",
  "Mara Vidal",
  "Noor Haddad",
];

const crowdedThread = (): ThreadDetail => {
  const guests = GUESTS.map(
    (name, index) => `${name} <guest${index}@harborpm.com>`
  );
  const lena: ThreadMessage = message("mmsg_crowded_1", {
    from: LENA,
    to: OWNER,
    sentAt: at(8, 9, 12),
    text: "Quick one before the offsite: should we keep the Thursday slot for the whole team, or split the demo into two sessions?",
  });
  const reply: ThreadMessage = message("mmsg_crowded_2", {
    from: PRIYA,
    to: [OWNER, LENA, ...guests].join(", "),
    sentAt: at(9, 11, 40),
    text: "Whole team works for me, as long as we cap it at 45 minutes.\n\nOn Thu, Oct 8, 2026 at 9:12 AM Lena Ortiz <lena@harborpm.com> wrote:\n> Quick one before the offsite: should we keep the Thursday slot for the\n> whole team, or split the demo into two sessions?",
  });
  return thread("mthr_crowded", {
    from: PRIYA,
    subject: "Offsite demo slot",
    tab: "needs_reply",
    messages: [lena, reply],
  });
};

export const THREAD_STATE_THREADS: readonly ThreadDetail[] = [
  longThread(),
  newsletterThread(),
  attachmentsThread(),
  crowdedThread(),
];

export const THREAD_STATE_SETS: Partial<
  Record<FixtureState, readonly ThreadDetail[]>
> = {
  "thread-long": THREAD_STATE_THREADS,
  "thread-newsletter": THREAD_STATE_THREADS,
  "thread-attachments": THREAD_STATE_THREADS,
  "thread-crowded": THREAD_STATE_THREADS,
};
