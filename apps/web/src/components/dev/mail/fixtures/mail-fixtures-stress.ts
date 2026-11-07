import type { ThreadDetail } from "@avazal/schema/mail/ai";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { readyDraft } from "@/components/dev/mail/fixtures/mail-fixture-drafts";

const RENEE = "Renée Østergård-Łukasiewicz <renee@fjordlogistik.dk>";
const YUKI = "山田 由紀 <yuki@sakura-homes.jp>";
const LAYLA = "ليلى حداد <layla@nakheel-living.ae>";
const LONG_NAME =
  "Maximiliana Theodora Featherstonehaugh-Cholmondeley <maximiliana.featherstonehaugh-cholmondeley@a-very-long-property-management-domain.example>";

const CROWD = Array.from(
  { length: 18 },
  (_, index) => `Tenant ${index + 1} <tenant${index + 1}@harborview.example>`
);

const LONG_BODY = Array.from(
  { length: 14 },
  (_, index) =>
    `Point ${index + 1}. The export from the legacy system truncates the ledger at 32,767 rows, so we split it by building and stitched the pieces back together. Every row now carries the building code, the unit, and the original posting date so finance can reconcile against their own totals without asking us.`
).join("\n\n");

const UNBROKEN = `See https://files.example/${"a".repeat(240)} and ${"x".repeat(180)}`;

const conversation = (
  key: string,
  count: number,
  other: string
): ThreadDetail["messages"] =>
  Array.from({ length: count }, (_, index) => {
    const mine = index % 2 === 1;
    return message(`mmsg_${key}_${index + 1}`, {
      from: mine ? OWNER : other,
      to: mine ? other : OWNER,
      sentAt: new Date(at(1, 9).getTime() + index * 37 * 60 * 1000),
      text:
        index % 5 === 3
          ? `Reply ${index + 1}. ${LONG_BODY.slice(0, 600)}`
          : `Message ${index + 1}. Short note.`,
    });
  });

export const STRESS: readonly ThreadDetail[] = [
  thread("mthr_stress_1", {
    from: RENEE,
    subject: "Single message, long body",
    tab: "needs_reply",
    unread: true,
    messages: [
      {
        ...message("mmsg_stress_1", {
          from: RENEE,
          to: OWNER,
          sentAt: at(19, 9, 2),
          text: `${LONG_BODY}\n\n${UNBROKEN}\n\nRenée\n\nOn Oct 18, Charlie Lamb wrote:\n> Could you send the reconciled ledger?\n> Thanks`,
        }),
        attachments: [
          {
            filename: "Ledger reconciliation – all buildings 2019–2026.xlsx",
            contentType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            size: 4_812_330,
          },
          {
            filename: "Summary.pdf",
            contentType: "application/pdf",
            size: 182_113,
          },
          { filename: "notes.txt", contentType: "text/plain", size: 912 },
        ],
      },
    ],
    draft: readyDraft("stress_1", {
      to: [RENEE],
      body: "Hi Renée,\n\nThanks for splitting the ledger by building.\n\nTwo quick things:\n- Could you add the unit code to the summary tab?\n- Finance wants the totals by Friday.\n\nThanks!",
    }),
  }),
  thread("mthr_stress_2", {
    from: YUKI,
    subject: "二通のメッセージ: 契約の更新について",
    tab: "needs_reply",
    messages: conversation("stress_2", 2, YUKI),
    draft: readyDraft("stress_2", {
      to: [YUKI],
      body: "山田さん\n\nご連絡ありがとうございます。来週の水曜日はいかがでしょうか。",
    }),
  }),
  thread("mthr_stress_10", {
    from: LAYLA,
    subject: "عشر رسائل حول تجديد العقد",
    tab: "needs_reply",
    messages: conversation("stress_10", 10, LAYLA).map((each, index) =>
      index % 2 === 0
        ? {
            ...each,
            text: "مرحبا تشارلي، هل يمكننا تأكيد موعد الاجتماع يوم الخميس؟ شكرا جزيلا.",
          }
        : each
    ),
  }),
  thread("mthr_stress_50", {
    from: LONG_NAME,
    subject:
      "Fifty messages in one thread with a subject long enough to wrap onto a second line in the reader",
    tab: "needs_reply",
    messages: conversation("stress_50", 50, LONG_NAME),
    draft: readyDraft("stress_50", {
      to: [LONG_NAME],
      body: "Thanks Maximiliana, confirmed.",
    }),
  }),
  thread("mthr_stress_crowd", {
    from: CROWD[0] ?? OWNER,
    subject: "Many recipients on every message",
    tab: "needs_reply",
    messages: [
      message("mmsg_stress_crowd_1", {
        from: CROWD[0] ?? OWNER,
        to: [OWNER, ...CROWD.slice(1, 10)].join(", "),
        cc: CROWD.slice(10).join(", "),
        sentAt: at(18, 14, 5),
        text: "Hi all, the building meeting moves to Thursday at 6pm.",
      }),
      message("mmsg_stress_crowd_2", {
        from: CROWD[3] ?? OWNER,
        to: [OWNER, ...CROWD].join(", "),
        cc: CROWD.join(", "),
        sentAt: at(19, 8, 30),
        text: "Thursday works for us. Will the garage be open?",
      }),
    ],
    draft: readyDraft("stress_crowd", {
      to: CROWD.slice(0, 12),
      cc: CROWD.slice(12),
      body: "Yes, the garage will be open from 5:30pm.",
    }),
  }),
];
