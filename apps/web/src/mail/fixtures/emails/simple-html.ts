import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const crlf = (lines: readonly string[]) => lines.join("\r\n");

const LOGO_120X40 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const LOGO_96X24 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const APP_BOTH = { light: "app", dark: "app" } as const;

export const SIMPLE_EMAILS: readonly EmailFixture[] = [
  {
    slug: "simple-gmail-composed",
    subject: "Venue for Thursday",
    from: "Maren Holt <maren.holt@brightline.example>",
    category: "simple",
    html: `<div dir="ltr">Hi Tomas,<div><br></div><div>I booked the back room at Harbour &amp; Pine for Thursday at 6:30pm. They can seat twelve and the kitchen closes at ten, so we have plenty of time.</div><div><br></div><div>Menu is here if you want to pre-order: <a href="https://harbourpine.example/menu/groups">https://harbourpine.example/menu/groups</a></div><div><br></div><div>Let me know about dietary needs by Wednesday.</div><div><br></div><div>Thanks,</div><div>Maren</div><div><br></div><span class="gmail_signature_prefix">-- </span><br><div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature"><div dir="ltr"><div>Maren Holt<br>Operations, Brightline Studio<br><a href="https://brightline.example" target="_blank">brightline.example</a></div></div></div></div>`,
    text: crlf([
      "Hi Tomas,",
      "",
      "I booked the back room at Harbour & Pine for Thursday at 6:30pm. They can seat twelve and the kitchen closes at ten, so we have plenty of time.",
      "",
      "Menu is here if you want to pre-order: https://harbourpine.example/menu/groups",
      "",
      "Let me know about dietary needs by Wednesday.",
      "",
      "Thanks,",
      "Maren",
      "",
      "-- ",
      "Maren Holt",
      "Operations, Brightline Studio",
      "brightline.example",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "I booked the back room at Harbour & Pine",
        "Let me know about dietary needs by Wednesday.",
        "Operations, Brightline Studio",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-gmail-rich-formatting",
    subject: "Agenda and prep for the quarterly review",
    from: "Idris Calloway <idris@northfield.example>",
    category: "simple",
    html: `<div dir="ltr"><div>Team,</div><div><br></div><div>Here is what I need from each of you before <b>Friday noon</b>:</div><div><ul><li style="margin-left:15px">Updated pipeline numbers (<i>use the new template</i>)</li><li style="margin-left:15px">Two slides on customer wins</li><li style="margin-left:15px">Any blockers for next quarter</li></ul><div>Order of the meeting:</div><div><ol><li style="margin-left:15px">Metrics review</li><li style="margin-left:15px">Roadmap walkthrough</li><li style="margin-left:15px">Open questions</li></ol></div><div>The shared doc is here: <a href="https://docs.northfield.example/d/q3-review-prep" target="_blank"><span style="display:inline-block;background-color:rgb(232,240,254);padding:0 4px;border-radius:4px">Q3 review prep</span></a></div><div><br></div><div>Please don&#39;t edit the <b><i>locked</i></b> tab.</div><div><br></div><div>Idris</div></div></div>`,
    text: crlf([
      "Team,",
      "",
      "Here is what I need from each of you before *Friday noon*:",
      "",
      "   - Updated pipeline numbers (_use the new template_)",
      "   - Two slides on customer wins",
      "   - Any blockers for next quarter",
      "",
      "Order of the meeting:",
      "",
      "   1. Metrics review",
      "   2. Roadmap walkthrough",
      "   3. Open questions",
      "",
      "The shared doc is here: Q3 review prep <https://docs.northfield.example/d/q3-review-prep>",
      "",
      "Please don't edit the *_locked_* tab.",
      "",
      "Idris",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Updated pipeline numbers",
        "Two slides on customer wins",
        "Roadmap walkthrough",
        "Q3 review prep",
        "Please don't edit the",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-outlook-desktop",
    subject: "RE: Updated contract terms",
    from: "Priya Venkataram <priya.venkataram@lakeshore-legal.example>",
    category: "simple",
    html: `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns:m="http://schemas.microsoft.com/office/2004/12/omml" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="Generator" content="Microsoft Word 15 (filtered medium)"><!--[if !mso]><style>v\\:* {behavior:url(#default#VML);}
o\\:* {behavior:url(#default#VML);}
w\\:* {behavior:url(#default#VML);}
.shape {behavior:url(#default#VML);}
</style><![endif]--><style><!--
/* Font Definitions */
@font-face
	{font-family:"Cambria Math";
	panose-1:2 4 5 3 5 4 6 3 2 4;}
@font-face
	{font-family:Calibri;
	panose-1:2 15 5 2 2 2 4 3 2 4;}
/* Style Definitions */
p.MsoNormal, li.MsoNormal, div.MsoNormal
	{margin:0in;
	font-size:11.0pt;
	font-family:"Calibri",sans-serif;}
a:link, span.MsoHyperlink
	{mso-style-priority:99;
	color:#0563C1;
	text-decoration:underline;}
span.EmailStyle17
	{mso-style-type:personal-compose;
	font-family:"Calibri",sans-serif;
	color:windowtext;}
.MsoChpDefault
	{mso-style-type:export-only;
	font-family:"Calibri",sans-serif;}
@page WordSection1
	{size:8.5in 11.0in;
	margin:1.0in 1.0in 1.0in 1.0in;}
div.WordSection1
	{page:WordSection1;}
--></style><!--[if gte mso 9]><xml>
<o:shapedefaults v:ext="edit" spidmax="1026" />
</xml><![endif]--><!--[if gte mso 9]><xml>
<o:shapelayout v:ext="edit">
<o:idmap v:ext="edit" data="1" />
</o:shapelayout></xml><![endif]--></head><body lang="EN-US" link="#0563C1" vlink="#954F72" style="word-wrap:break-word"><div class="WordSection1"><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'>Hi Dan,<o:p></o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'><o:p>&nbsp;</o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'>I have reviewed the revised indemnification clause and we can accept section 9.2 as drafted. Section 11 still needs the cap language we discussed on Monday.<o:p></o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'><o:p>&nbsp;</o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'>Could you send a clean copy by end of day?<o:p></o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'><o:p>&nbsp;</o:p></span></p><p class="MsoNormal"><span style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F497D'>Regards,<o:p></o:p></span></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><table class="MsoNormalTable" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" style="padding:0in 11.25pt 0in 0in"><p class="MsoNormal"><img width="120" height="40" style="width:1.25in;height:.4166in" id="Picture_x0020_1" src="${LOGO_120X40}" alt="Lakeshore Legal"><o:p></o:p></p></td><td valign="top" style="border:none;border-left:solid #1F497D 1.0pt;padding:0in 0in 0in 11.25pt"><p class="MsoNormal"><b><span style='font-size:10.0pt;font-family:"Calibri",sans-serif;color:#1F497D'>Priya Venkataram</span></b><span style='font-size:10.0pt;font-family:"Calibri",sans-serif;color:#1F497D'><br>Senior Associate | Lakeshore Legal LLP<br>T: +1 555 0142 | <a href="mailto:priya.venkataram@lakeshore-legal.example"><span style="color:#0563C1">priya.venkataram@lakeshore-legal.example</span></a></span><o:p></o:p></p></td></tr></tbody></table><p class="MsoNormal"><o:p>&nbsp;</o:p></p></div></body></html>`,
    text: crlf([
      "Hi Dan,",
      "",
      "I have reviewed the revised indemnification clause and we can accept section 9.2 as drafted. Section 11 still needs the cap language we discussed on Monday.",
      "",
      "Could you send a clean copy by end of day?",
      "",
      "Regards,",
      "",
      "Priya Venkataram",
      "Senior Associate | Lakeshore Legal LLP",
      "T: +1 555 0142 | priya.venkataram@lakeshore-legal.example",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "we can accept section 9.2 as drafted",
        "Could you send a clean copy by end of day?",
        "Senior Associate | Lakeshore Legal LLP",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-outlook-web",
    subject: "Parking permits for the new office",
    from: "Colm Reyes <colm.reyes@tidewater.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style type="text/css" style="display:none;">P {margin-top:0;margin-bottom:0;}</style></head><body dir="ltr"><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Hello all,</div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Parking permits for the Dockside building will be handed out at reception from Monday. Bring your staff badge and your vehicle registration.</div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Visitor spaces are limited to <b>two hours</b> and need to be registered at the front desk.</div><div id="Signature"><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Colm Reyes</div><div style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Facilities Coordinator, Tidewater Group</div></div></body></html>`,
    text: crlf([
      "Hello all,",
      "",
      "Parking permits for the Dockside building will be handed out at reception from Monday. Bring your staff badge and your vehicle registration.",
      "",
      "Visitor spaces are limited to two hours and need to be registered at the front desk.",
      "",
      "Colm Reyes",
      "Facilities Coordinator, Tidewater Group",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Parking permits for the Dockside building",
        "Visitor spaces are limited to",
        "Facilities Coordinator, Tidewater Group",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-apple-mail",
    subject: "Photos from Saturday",
    from: "Noor Abbasi <noor.abbasi@fastmail.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="content-type" content="text/html; charset=us-ascii"></head><body style="overflow-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;"><div class="">Hey Jules,</div><div class=""><br class=""></div><div class="">Thanks again for hosting. I put the best photos in a shared album, there are about forty from the lake and a few of the dog refusing to get out of the water.</div><div class=""><br class=""></div><div class="">Album: <a href="https://photos.example/a/lake-day-2026" class="">https://photos.example/a/lake-day-2026</a></div><div class=""><br class=""></div><div class="">Same time next month?</div><div class=""><br class=""></div><div class="">Noor</div><div class=""><br class=""><div><br class=""></div><br class="Apple-interchange-newline"></div></body></html>`,
    text: crlf([
      "Hey Jules,",
      "",
      "Thanks again for hosting. I put the best photos in a shared album, there are about forty from the lake and a few of the dog refusing to get out of the water.",
      "",
      "Album: https://photos.example/a/lake-day-2026",
      "",
      "Same time next month?",
      "",
      "Noor",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Thanks again for hosting.",
        "the dog refusing to get out of the water",
        "Same time next month?",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-ios-sent-from-iphone",
    subject: "Running 10 minutes late",
    from: "Declan Ortiz <declan.ortiz@icloud.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body dir="auto"><div dir="ltr">Stuck behind a bus on Marlow Street. Start without me, I&rsquo;ll be there by quarter past.</div><div dir="ltr"><br></div><div dir="ltr">Order me the usual 🙏</div><div dir="ltr"><br><div dir="ltr">Sent from my iPhone</div></div></body></html>`,
    text: crlf([
      "Stuck behind a bus on Marlow Street. Start without me, I’ll be there by quarter past.",
      "",
      "Order me the usual \u{1F64F}",
      "",
      "Sent from my iPhone",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Stuck behind a bus on Marlow Street.",
        "I’ll be there by quarter past.",
        "Order me the usual \u{1F64F}",
        "Sent from my iPhone",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-thunderbird-signature",
    subject: "Patch for the tokenizer bug",
    from: "Wilhelmina Strand <w.strand@kernelworks.test>",
    category: "simple",
    html: `<!DOCTYPE html>
<html>
  <head>
    <meta http-equiv="content-type" content="text/html; charset=UTF-8">
  </head>
  <body>
    <p>Hi Anders,</p>
    <p>I attached the patch for the tokenizer bug. The root cause was an
      off-by-one when a multibyte character straddled the buffer
      boundary. I added a regression test that feeds the input one byte
      at a time.</p>
    <p>If CI is green on your side, please merge it into the 2.4 branch
      as well.</p>
    <p>Cheers,<br>
      Wilhelmina</p>
    <pre class="moz-signature" cols="72">-- 
Wilhelmina Strand
Kernelworks &lt;https://kernelworks.test&gt;
GPG: 4F2A 91C0 77DE 3B18</pre>
  </body>
</html>`,
    text: crlf([
      "Hi Anders,",
      "",
      "I attached the patch for the tokenizer bug. The root cause was an",
      "off-by-one when a multibyte character straddled the buffer",
      "boundary. I added a regression test that feeds the input one byte",
      "at a time.",
      "",
      "If CI is green on your side, please merge it into the 2.4 branch",
      "as well.",
      "",
      "Cheers,",
      "Wilhelmina",
      "",
      "-- ",
      "Wilhelmina Strand",
      "Kernelworks <https://kernelworks.test>",
      "GPG: 4F2A 91C0 77DE 3B18",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "I attached the patch for the tokenizer bug.",
        "off-by-one when a multibyte character",
        "GPG: 4F2A 91C0 77DE 3B18",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-yahoo",
    subject: "Re: Garage sale this weekend?",
    from: "Rosalind Teague <rosalind.teague@yahoo.example>",
    category: "simple",
    html: `<div class="yahoo-style-wrap" style="font-family:'Helvetica Neue', Helvetica, Arial, sans-serif;font-size:16px;"><div dir="ltr" data-setdir="false">Yes, we are doing it on Saturday from 8 to 1. I have the folding tables but could use two more chairs if anyone has spares.</div><div dir="ltr" data-setdir="false"><br></div><div dir="ltr" data-setdir="false">Please don&#x27;t bring anything electrical, the permit does not cover it.</div><div dir="ltr" data-setdir="false"><br></div><div dir="ltr" data-setdir="false"><br></div><div id="yMail_android_signature" class="yahoo-signature"><a href="https://mail.yahoo.example/signature/android" rel="nofollow noopener noreferrer" target="_blank">Sent from Yahoo Mail for Android</a></div></div>`,
    text: crlf([
      "Yes, we are doing it on Saturday from 8 to 1. I have the folding tables but could use two more chairs if anyone has spares.",
      "",
      "Please don't bring anything electrical, the permit does not cover it.",
      "",
      "",
      "Sent from Yahoo Mail for Android",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Yes, we are doing it on Saturday from 8 to 1.",
        "could use two more chairs",
        "the permit does not cover it.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-superhuman-signature-logo",
    subject: "Intro: Tessel and Orrin Labs",
    from: "Anselm Brandt <anselm@tessel.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><div><div dir="ltr"><div>Hi Orla, meet Kit.</div><div><br></div><div>Orla runs partnerships at Orrin Labs and has been looking for exactly the kind of data export Kit&#x27;s team built last quarter. I think a 20 minute call would be worth both your times.</div><div><br></div><div>I&#x27;ll let you two find a slot.</div><div><br></div></div><div class="sh-signature" data-smartmail="sh_signature"><table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tbody><tr><td style="padding:0 12px 0 0;vertical-align:middle"><img src="${LOGO_96X24}" width="96" height="24" alt="Tessel" style="display:block;border:0"></td><td style="padding:0 0 0 12px;border-left:1px solid #cccccc;vertical-align:middle;font-size:13px">Anselm Brandt<br>Co-founder<br><a href="https://tessel.example">tessel.example</a></td></tr></tbody></table></div></div></body></html>`,
    text: crlf([
      "Hi Orla, meet Kit.",
      "",
      "Orla runs partnerships at Orrin Labs and has been looking for exactly the kind of data export Kit's team built last quarter. I think a 20 minute call would be worth both your times.",
      "",
      "I'll let you two find a slot.",
      "",
      "Anselm Brandt",
      "Co-founder",
      "tessel.example",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Hi Orla, meet Kit.",
        "Orla runs partnerships at Orrin Labs",
        "I'll let you two find a slot.",
        "Co-founder",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-font-tag-legacy",
    subject: "Stock count for warehouse B",
    from: "Gregor Lindqvist <gregor.lindqvist@oldmill.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><meta name="Generator" content="Microsoft Exchange Server"></head><body bgcolor="#FFFFFF" text="#000000"><font face="Arial" size="2" color="#000080"><b>Kari,</b></font><br><br><font face="Arial" size="2" color="#000080">The count for warehouse B is done. We are short eleven pallets of the blue crates and over by four on the grey ones, so I suspect a mislabel at receiving.</font><br><br><font face="Arial" size="2" color="#000080">I will recount the blue aisle tomorrow morning and send you the sheet.</font><br><br><font face="Arial" size="2" color="#000080">Gregor</font><br></body></html>`,
    text: crlf([
      "Kari,",
      "",
      "The count for warehouse B is done. We are short eleven pallets of the blue crates and over by four on the grey ones, so I suspect a mislabel at receiving.",
      "",
      "I will recount the blue aisle tomorrow morning and send you the sheet.",
      "",
      "Gregor",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "The count for warehouse B is done.",
        "short eleven pallets of the blue crates",
        "I will recount the blue aisle tomorrow morning",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-code-block-wide-pre",
    subject: "Stack trace from the nightly job",
    from: "Fenna Okafor <fenna.okafor@stackhouse.example>",
    category: "simple",
    html: `<div dir="ltr"><div>Hi team,</div><div><br></div><div>The nightly import failed again. The relevant line is below, and the fix is probably to call <code style="font-family:monospace">retryWithBackoff()</code> around the upload step.</div><div><br></div><pre style="font-family:monospace;font-size:12px">2026-10-19T02:14:07.331Z ERROR importer.upload: PUT https://storage.stackhouse.example/v2/buckets/nightly-exports/objects/2026/10/19/customers-full-export-000184.ndjson.gz failed with status=503 retry=0 requestId=7f3c1b92-44ad-4f5e-8a61-0d9bb7e2c1af</pre><div><br></div><div>I can pair on it after standup.</div><div><br></div><div>Fenna</div></div>`,
    text: crlf([
      "Hi team,",
      "",
      "The nightly import failed again. The relevant line is below, and the fix is probably to call retryWithBackoff() around the upload step.",
      "",
      "2026-10-19T02:14:07.331Z ERROR importer.upload: PUT https://storage.stackhouse.example/v2/buckets/nightly-exports/objects/2026/10/19/customers-full-export-000184.ndjson.gz failed with status=503 retry=0 requestId=7f3c1b92-44ad-4f5e-8a61-0d9bb7e2c1af",
      "",
      "I can pair on it after standup.",
      "",
      "Fenna",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "The nightly import failed again.",
        "retryWithBackoff()",
        "failed with status=503",
        "I can pair on it after standup.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "simple-full-width-table-layout",
    subject: "Notes from the site visit",
    from: "Beatrix Aalto <beatrix.aalto@groundwork.example>",
    category: "simple",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td align="left" valign="top" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#222222">Hello Samir,<br><br>Notes from the site visit on Tuesday:<br><br>1. Drainage on the north side needs to be redone before the slab is poured.<br>2. The electrician found the conduit already in place, so no change order is needed.<br>3. Access from Alder Road is blocked until the 28th.<br><br>I will send photos tomorrow.<br><br>Beatrix</td></tr></tbody></table></body></html>`,
    text: crlf([
      "Hello Samir,",
      "",
      "Notes from the site visit on Tuesday:",
      "",
      "1. Drainage on the north side needs to be redone before the slab is poured.",
      "2. The electrician found the conduit already in place, so no change order is needed.",
      "3. Access from Alder Road is blocked until the 28th.",
      "",
      "I will send photos tomorrow.",
      "",
      "Beatrix",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Notes from the site visit on Tuesday:",
        "Drainage on the north side needs to be redone",
        "Access from Alder Road is blocked until the 28th.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
];
