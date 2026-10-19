import { alternative, flowed, html, plain } from "../mime";
import { marcus, sarah, TEST_OWNER, tom } from "../people";
import { person, type SeedThread } from "../seed-case";

const MULTI_PARAGRAPH = [
  "Hi Charlie,",
  "",
  "Three things from the board prep call:",
  "",
  "1. Revenue slide needs the October number.",
  "2. Move the hiring plan to the appendix.",
  "3. Add one line on the depot B outage.",
  "",
  "The pilot numbers look strong. I'd lead with them.",
  "Keep the competitor slide, but cut it to three rows.",
  "",
  "",
  "Agenda for Thursday:",
  "    09:00  Metrics",
  "    09:30  Product",
  "    10:15  Hiring",
  "",
  "Thanks,",
  "Marcus  ",
  "",
].join("\r\n");

const boardPrep: SeedThread = {
  subject: "Board prep notes",
  triage: "needs_reply",
  messages: [
    {
      from: marcus,
      to: [TEST_OWNER],
      ago: "17 hours",
      mime: {
        snippet:
          "Hi Charlie, Three things from the board prep call: 1. Revenue slide needs the October number. 2. Move the hiring plan to the appendix.",
        payload: plain(MULTI_PARAGRAPH),
      },
    },
  ],
};

const HARD_WRAPPED = `Charlie,

I read through the retention policy draft this morning. Overall it is in
good shape, but section 4 needs work before we send it to Northwind. The
wording around deletion windows is ambiguous, and their counsel will ask
whether backups are covered by the thirty day promise.

Suggested change:

  "Customer data, including backups, is deleted within thirty days of
  account closure."

Happy to talk it through tomorrow.

Tom`;

const hardWrapped: SeedThread = {
  subject: "Retention policy draft",
  triage: "other",
  messages: [
    {
      from: tom,
      to: [TEST_OWNER],
      ago: "18 hours",
      mime: {
        snippet:
          "Charlie, I read through the retention policy draft this morning. Overall it is in good shape, but section 4 needs work",
        payload: plain(HARD_WRAPPED),
      },
    },
  ],
};

const FLOWED_DELSP_NO = [
  "Hi Charlie,",
  "",
  "Following up on the pricing page. I think the annual toggle should ",
  "default to monthly, since most of our pilots start on monthly and ",
  "switch later.",
  "",
  "Two smaller notes:",
  "- the FAQ link is broken",
  "- the footer still says 2025",
  "",
  "> Can you send notes on the pricing page by Friday? We want to ship ",
  "> it next week.",
  "",
  " From the team: thanks for the fast turnaround.",
  "",
  "-- ",
  "Sarah Kim",
  "Harbor PM",
].join("\r\n");

const flowedDelspNo: SeedThread = {
  subject: "Pricing page notes",
  triage: "other",
  messages: [
    {
      from: sarah,
      to: [TEST_OWNER],
      ago: "19 hours",
      mime: {
        snippet:
          "Hi Charlie, Following up on the pricing page. I think the annual toggle should default to monthly, since most of our pilots",
        payload: flowed(FLOWED_DELSP_NO, false),
      },
    },
  ],
};

const FLOWED_DELSP_YES = [
  "Hi Charlie,",
  "",
  "The new onboarding check ",
  "list is live. It walks pilots through con ",
  "necting their scanners in under five minutes.",
  "",
  "Kenji",
].join("\r\n");

const flowedDelspYes: SeedThread = {
  subject: "Onboarding checklist is live",
  triage: "other",
  messages: [
    {
      from: person("Kenji Sato", "kenji@kaizen.example"),
      to: [TEST_OWNER],
      ago: "20 hours",
      mime: {
        snippet:
          "Hi Charlie, The new onboarding checklist is live. It walks pilots through connecting their scanners in under five minutes.",
        payload: flowed(FLOWED_DELSP_YES, true),
      },
    },
  ],
};

const APPLE_HTML = `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body style="word-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;" class="">Hi Charlie,<div class=""><br class=""></div><div class="">Signed copy attached. A couple of notes:</div><div class=""><br class=""></div><div class="">• Start date moves to Nov 3</div><div class="">• Net 30 instead of net 45</div><div class=""><br class=""></div><div class="">Speak soon,</div><div class="">Ana<br class=""><div><br class=""><blockquote type="cite" class=""><div class="">On 17 Oct 2026, at 16:20, Charlie Lamb &lt;charlie@avazal.test&gt; wrote:</div><br class="Apple-interchange-newline"><div class=""><div class="">Hi Ana, sending the pilot agreement for signature.</div></div></blockquote></div><br class=""></div></body></html>`;

const APPLE_TEXT =
  "Hi Charlie,\n\nSigned copy attached. A couple of notes:\n\n• Start date moves to Nov 3\n• Net 30 instead of net 45\n\nSpeak soon,\nAna\n\n> On 17 Oct 2026, at 16:20, Charlie Lamb <charlie@avazal.test> wrote:\n> \n> Hi Ana, sending the pilot agreement for signature.\n";

const appleMail: SeedThread = {
  subject: "Signed pilot agreement",
  triage: "other",
  labels: ["Customers"],
  messages: [
    {
      from: person("Ana Ruiz", "ana@northwind.vc"),
      to: [TEST_OWNER],
      ago: "21 hours",
      mime: {
        snippet:
          "Hi Charlie, Signed copy attached. A couple of notes: • Start date moves to Nov 3 • Net 30 instead of net 45 Speak soon, Ana",
        payload: alternative(plain(APPLE_TEXT), html(APPLE_HTML)),
      },
    },
  ],
};

const OUTLOOK_HTML = `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns:m="http://schemas.microsoft.com/office/2004/12/omml" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="Generator" content="Microsoft Word 15 (filtered medium)">
<!--[if !mso]><style>v\\:* {behavior:url(#default#VML);}
o\\:* {behavior:url(#default#VML);}
</style><![endif]-->
<style><!--
/* Font Definitions */
@font-face {font-family:Calibri; panose-1:2 15 5 2 2 2 4 3 2 4;}
/* Style Definitions */
p.MsoNormal, li.MsoNormal, div.MsoNormal
	{margin:0cm;
	font-size:11.0pt;
	font-family:"Calibri",sans-serif;}
a:link, span.MsoHyperlink
	{mso-style-priority:99;
	color:#0563C1;
	text-decoration:underline;}
span.EmailStyle19
	{mso-style-type:personal-reply;
	font-family:"Calibri",sans-serif;
	color:windowtext;}
.MsoChpDefault
	{mso-style-type:export-only;
	font-size:10.0pt;}
@page WordSection1
	{size:612.0pt 792.0pt;
	margin:72.0pt 72.0pt 72.0pt 72.0pt;}
div.WordSection1
	{page:WordSection1;}
--></style><!--[if gte mso 9]><xml>
<o:shapedefaults v:ext="edit" spidmax="1026" />
</xml><![endif]-->
</head>
<body lang="EN-GB" link="#0563C1" vlink="#954F72" style="word-wrap:break-word">
<div class="WordSection1">
<p class="MsoNormal">Hi Charlie,<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">Thanks for sending the security questionnaire. Our IT team has two follow-ups:<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">1.&nbsp;&nbsp;&nbsp; Where is data stored at rest?<o:p></o:p></p>
<p class="MsoNormal">2.&nbsp;&nbsp;&nbsp; Do you support SSO through Azure AD?<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">Kind regards,<o:p></o:p></p>
<p class="MsoNormal">Sarah<o:p></o:p></p>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<div style="border:none;border-top:solid #E1E1E1 1.0pt;padding:3.0pt 0cm 0cm 0cm">
<p class="MsoNormal"><b><span lang="EN-US">From:</span></b><span lang="EN-US"> Charlie Lamb &lt;charlie@avazal.test&gt;
<br>
<b>Sent:</b> Thursday, October 16, 2026 3:02 PM<br>
<b>To:</b> Sarah Kim &lt;sarah@harborpm.com&gt;<br>
<b>Subject:</b> Security questionnaire<o:p></o:p></span></p>
</div>
<p class="MsoNormal"><o:p>&nbsp;</o:p></p>
<p class="MsoNormal">Hi Sarah, attached is our completed questionnaire.<o:p></o:p></p>
</div>
</body>
</html>`;

const OUTLOOK_TEXT =
  "Hi Charlie,\r\n\r\nThanks for sending the security questionnaire. Our IT team has two follow-ups:\r\n\r\n1.    Where is data stored at rest?\r\n2.    Do you support SSO through Azure AD?\r\n\r\nKind regards,\r\nSarah\r\n\r\nFrom: Charlie Lamb <charlie@avazal.test>\r\nSent: Thursday, October 16, 2026 3:02 PM\r\nTo: Sarah Kim <sarah@harborpm.com>\r\nSubject: Security questionnaire\r\n\r\nHi Sarah, attached is our completed questionnaire.\r\n";

const outlook: SeedThread = {
  subject: "RE: Security questionnaire",
  triage: "needs_reply",
  labels: ["Customers"],
  messages: [
    {
      from: sarah,
      to: [TEST_OWNER],
      ago: "22 hours",
      mime: {
        snippet:
          "Hi Charlie, Thanks for sending the security questionnaire. Our IT team has two follow-ups: 1. Where is data stored at rest?",
        payload: alternative(plain(OUTLOOK_TEXT), html(OUTLOOK_HTML)),
      },
    },
  ],
};

const PRE_HTML = `<div style="font-family:-apple-system,sans-serif;font-size:14px;">
<p>Deploy failed on <b>main</b> at 4fe70a1. Last lines of the log:</p>
<pre style="background:#f6f8fa;padding:12px;border-radius:6px;font-size:12px;">$ bun run build
  apps/web build
    vite v7.1.12 building for production...
error: Could not resolve "@/mail/message-html"
    at src/components/mail/message-body.tsx:3:30

exit code 1</pre>
<p><a href="https://ci.example/runs/9921">View run</a></p>
</div>`;

const preBlock: SeedThread = {
  subject: "Deploy failed: avazal-web main",
  triage: "automated",
  headers: { "auto-submitted": "auto-generated" },
  messages: [
    {
      from: person("CI", "ci@builds.example"),
      to: [TEST_OWNER],
      ago: "23 hours",
      mime: {
        snippet:
          "Deploy failed on main at 4fe70a1. Last lines of the log: $ bun run build apps/web build vite v7.1.12 building for production...",
        payload: html(PRE_HTML),
      },
    },
  ],
};

export const RENDERING_CLIENTS: readonly SeedThread[] = [
  boardPrep,
  hardWrapped,
  flowedDelspNo,
  flowedDelspYes,
  appleMail,
  outlook,
  preBlock,
];
