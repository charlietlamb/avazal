import {
  alternative,
  attachment,
  html,
  mixed,
  plain,
  textAttachment,
} from "../mime";
import { daniel, james, lena, priya, sam, TEST_OWNER } from "../people";
import { person, type SeedThread } from "../seed-case";

const priyaNote: SeedThread = {
  subject: "Dinner on the 28th 🍝",
  triage: "other",
  messages: [
    {
      from: priya,
      to: [TEST_OWNER],
      ago: "10 hours",
      unread: true,
      text: [
        "Hey Charlie,",
        "",
        "We're doing a small founders dinner on the 28th at Cecconi's, 7:30pm. Six of us, very low key. Would love for you to come 🙌",
        "",
        "Menu and the address are here: https://foundry.example/dinners/oct-28",
        "",
        "Let me know by Friday if you can make it so I can confirm the table.",
        "",
        "Priya",
        "",
        "-- ",
        "Priya Raman",
        "Community, Foundry Club",
        "+44 20 7946 0958",
      ].join("\n"),
    },
  ],
};

const quote = (lines: string) =>
  lines
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

const LAUNCH_1 =
  "Hi Lena,\n\nWe're targeting the 4th for the public launch. Could your team confirm the depot rollout dates so we can line up the case study?\n\nThanks,\nCharlie";
const LAUNCH_2 =
  "Hi Charlie,\n\nThe 4th works. Depot A goes live on the 1st, depot B on the 3rd. I'll ask Daniel to send the photos.\n\nLena";
const LAUNCH_3 =
  "Perfect, thank you. Daniel, could you send 3 or 4 photos of the dock screens by Wednesday?\n\nCharlie";
const LAUNCH_4 =
  "Will do. Do you want them landscape or portrait? We have both from last week.\n\nDaniel";
const LAUNCH_5 = "Landscape please, the case study layout is wide.\n\nCharlie";

const GMAIL_HTML_REPLY = `<div dir="ltr">Sent the photos over in a shared folder: <a href="https://drive.example/folders/dock-screens">dock screens</a>. Six landscape shots, the best two are starred.<div><br></div><div>Daniel</div></div><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">On Tue, Oct 14, 2026 at 9:12 AM Charlie Lamb &lt;charlie@avazal.test&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">Landscape please, the case study layout is wide.<br><br>Charlie</blockquote></div>`;

const launchThread: SeedThread = {
  subject: "Launch date and depot rollout",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    { from: TEST_OWNER, to: [lena], ago: "6 days", text: LAUNCH_1 },
    {
      from: lena,
      to: [TEST_OWNER],
      cc: [daniel],
      ago: "140 hours",
      text: `${LAUNCH_2}\n\nOn Mon, Oct 13, 2026 at 10:02 AM Charlie Lamb <charlie@avazal.test> wrote:\n${quote(LAUNCH_1)}`,
    },
    {
      from: TEST_OWNER,
      to: [lena],
      cc: [daniel],
      ago: "130 hours",
      text: `${LAUNCH_3}\n\nOn Mon, Oct 13, 2026 at 2:40 PM Lena Fischer <lena@meridianfreight.com> wrote:\n${quote(LAUNCH_2)}`,
    },
    {
      from: daniel,
      to: [TEST_OWNER],
      cc: [lena],
      ago: "110 hours",
      text: `${LAUNCH_4}\n\nOn Mon, Oct 13, 2026 at 4:15 PM Charlie Lamb <charlie@avazal.test> wrote:\n${quote(LAUNCH_3)}`,
    },
    {
      from: TEST_OWNER,
      to: [daniel],
      cc: [lena],
      ago: "100 hours",
      text: `${LAUNCH_5}\n\nOn Tue, Oct 14, 2026 at 8:30 AM Daniel Ortiz <daniel@meridianfreight.com> wrote:\n${quote(LAUNCH_4)}`,
    },
    {
      from: daniel,
      to: [TEST_OWNER],
      cc: [lena],
      ago: "11 hours",
      unread: true,
      mime: {
        snippet:
          "Sent the photos over in a shared folder: dock screens. Six landscape shots, the best two are starred. Daniel On Tue, Oct 14, 2026 at 9:12 AM Charlie Lamb &lt;charlie@avazal.test&gt; wrote:",
        payload: alternative(
          plain(
            `Sent the photos over in a shared folder: dock screens <https://drive.example/folders/dock-screens>. Six landscape shots, the best two are starred.\n\nDaniel\n\nOn Tue, Oct 14, 2026 at 9:12 AM Charlie Lamb <charlie@avazal.test> wrote:\n${quote(LAUNCH_5)}`
          ),
          html(GMAIL_HTML_REPLY)
        ),
      },
    },
  ],
};

const FORWARD_TEXT = `Charlie, see below. Worth a look before Thursday.

James

---------- Forwarded message ---------
From: Ana Ruiz <ana@northwind.vc>
Date: Fri, Oct 17, 2026 at 6:04 PM
Subject: Northwind diligence list
To: James Wu <james@cedarventures.com>

Hi James,

Here's the diligence list for Avazal:
1. Customer references (2)
2. Data retention policy
3. Pilot usage by week

Best,
Ana`;

const FORWARD_HTML = `<div dir="ltr">Charlie, see below. Worth a look before Thursday.<div><br></div><div>James</div><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: <strong class="gmail_sendername" dir="auto">Ana Ruiz</strong> <span dir="auto">&lt;<a href="mailto:ana@northwind.vc">ana@northwind.vc</a>&gt;</span><br>Date: Fri, Oct 17, 2026 at 6:04 PM<br>Subject: Northwind diligence list<br>To: James Wu &lt;<a href="mailto:james@cedarventures.com">james@cedarventures.com</a>&gt;<br></div><br><br><div dir="ltr">Hi James,<div><br></div><div>Here's the diligence list for Avazal:</div><ol><li>Customer references (2)</li><li>Data retention policy</li><li>Pilot usage by week</li></ol><div>Best,</div><div>Ana</div></div></div></div>`;

const forwarded: SeedThread = {
  subject: "Fwd: Northwind diligence list",
  triage: "needs_reply",
  labels: ["Investors"],
  messages: [
    {
      from: james,
      to: [TEST_OWNER],
      ago: "12 hours",
      mime: {
        snippet:
          "Charlie, see below. Worth a look before Thursday. James ---------- Forwarded message --------- From: Ana Ruiz &lt;ana@northwind.vc&gt;",
        payload: alternative(plain(FORWARD_TEXT), html(FORWARD_HTML)),
      },
    },
  ],
};

const withAttachments: SeedThread = {
  subject: "Pilot report and raw export",
  triage: "other",
  labels: ["Customers"],
  messages: [
    {
      from: sam,
      to: [TEST_OWNER],
      ago: "13 hours",
      mime: {
        snippet:
          "Attached the week 6 pilot report and the raw export. The notes file has the caveats on depot B.",
        payload: mixed(
          html(
            `<div dir="ltr">Attached the week 6 pilot report and the raw export.<div><br></div><div>The notes file has the caveats on depot B.</div><div><br></div><div>Sam</div></div>`
          ),
          attachment("pilot-report-week-6.pdf", "application/pdf", 482_113),
          attachment(
            "raw-export.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            92_440
          ),
          textAttachment(
            "notes.txt",
            "Depot B scanner was offline Tue 2pm to 5pm, numbers for that window are estimated."
          )
        ),
      },
    },
  ],
};

const SLASHY_HTML = `<div dir="ltr" style="font-size: 16px; line-height: 1.6; color: #111111;">
<p>Hey Charlie,</p>
<p>I recorded a quick personal video showing how Slashy would plug into Avazal. It's under two minutes.</p>
<p><b>• Drafts that sound like you</b><br><b>• Follow-ups that send themselves</b><br><b>• Works inside the Gmail you already use</b></p>
<p>Watch it here: <a href="https://slashy.example/v/charlie-avazal">slashy.example/v/charlie-avazal</a></p>
<p><span style="background-color: transparent;">Happy to set up a call if it looks useful: <a href="https://cal.example/harsha">grab a slot</a>.</span></p>
<p>Harsha<br><i>Founder, Slashy</i></p>
<table cellpadding="0" cellspacing="0" border="0" style="margin-top: 16px;"><tr><td style="color: #8a8a8a; font-size: 12px;">Sent with <a href="https://slashy.example" style="color: #8a8a8a;">Slashy</a></td></tr></table>
<img src="https://t.slashy.example/o/7c1e9a.gif" width="1" height="1" alt="" style="display: block; border: 0; width: 1px; height: 1px;">
</div>`;

const SLASHY_TEXT = `Hey Charlie,

I recorded a quick personal video showing how Slashy would plug into Avazal. It's under two minutes.

* Drafts that sound like you
* Follow-ups that send themselves
* Works inside the Gmail you already use

Watch it here: https://slashy.example/v/charlie-avazal

Happy to set up a call if it looks useful: https://cal.example/harsha

Harsha
Founder, Slashy

Sent with Slashy`;

const slashy: SeedThread = {
  subject: "Personal Slashy Vid (pls open)",
  triage: "other",
  messages: [
    {
      from: person("Harsha", "harsha@slashy.example"),
      to: [TEST_OWNER],
      ago: "4 hours",
      unread: true,
      mime: {
        snippet:
          "Hey Charlie, I recorded a quick personal video showing how Slashy would plug into Avazal. It&#39;s under two minutes.",
        payload: alternative(plain(SLASHY_TEXT), html(SLASHY_HTML)),
      },
    },
  ],
};

const latin1: SeedThread = {
  subject: "Réunion à Genève",
  triage: "other",
  messages: [
    {
      from: person("Élodie Mercier", "elodie@lumiere.example"),
      to: [TEST_OWNER],
      ago: "14 hours",
      mime: {
        snippet:
          "Bonjour Charlie, Pour la réunion à Genève jeudi, le café près de la gare à 9h30 vous convient-il ?",
        payload: plain(
          "Bonjour Charlie,\n\nPour la réunion à Genève jeudi, le café près de la gare à 9h30 vous convient-il ? Ensuite nous irons au siège, c'est à dix minutes à pied.\n\nÀ bientôt,\nÉlodie",
          "iso-8859-1"
        ),
      },
    },
  ],
};

const cyrillic: SeedThread = {
  subject: "Встреча в четверг",
  triage: "other",
  messages: [
    {
      from: person("Ivan Petrov", "ivan@sever.example"),
      to: [TEST_OWNER],
      ago: "15 hours",
      mime: {
        snippet: "Привет, Чарли! Подтверждаю встречу в четверг в десять утра.",
        payload: alternative(
          plain(
            "Привет, Чарли!\n\nПодтверждаю встречу в четверг в десять утра. Пришлю повестку завтра.\n\nИван",
            "windows-1251"
          ),
          html(
            "<div>Привет, Чарли!<br><br>Подтверждаю встречу в <b>четверг</b> в десять утра. Пришлю повестку завтра.<br><br>Иван</div>",
            "windows-1251"
          )
        ),
      },
    },
  ],
};

const RTL_HTML = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:24px;">
<p>שלום צ׳רלי 👋</p>
<p>תודה על הפגישה אתמול. מצרף את הסיכום: נתחיל פיילוט בשני מחסנים בנובמבר, ונבדוק שוב בסוף החודש.</p>
<p>مرحبا تشارلي، شكرا على الاجتماع 🙏</p>
<p>נועה</p>
</div>`;

const rtl: SeedThread = {
  subject: "סיכום הפגישה 🚚",
  triage: "other",
  messages: [
    {
      from: person("Noa Levi", "noa@shalev.example"),
      to: [TEST_OWNER],
      ago: "16 hours",
      mime: {
        snippet:
          "שלום צ׳רלי 👋 תודה על הפגישה אתמול. מצרף את הסיכום: נתחיל פיילוט בשני מחסנים בנובמבר",
        payload: alternative(
          plain(
            "שלום צ׳רלי 👋\n\nתודה על הפגישה אתמול. מצרף את הסיכום: נתחיל פיילוט בשני מחסנים בנובמבר, ונבדוק שוב בסוף החודש.\n\nمرحبا تشارلي، شكرا على الاجتماع 🙏\n\nנועה"
          ),
          html(RTL_HTML)
        ),
      },
    },
  ],
};

export const RENDERING_PERSONAL: readonly SeedThread[] = [
  priyaNote,
  slashy,
  launchThread,
  forwarded,
  withAttachments,
  latin1,
  cyrillic,
  rtl,
];
