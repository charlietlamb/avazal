import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const crlf = (lines: readonly string[]) => lines.join("\r\n");

const APP_BOTH = { light: "app", dark: "app" } as const;

const OUTLOOK_STYLE = `<style><!--
@font-face
	{font-family:"Cambria Math";
	panose-1:2 4 5 3 5 4 6 3 2 4;}
@font-face
	{font-family:Calibri;
	panose-1:2 15 5 2 2 2 4 3 2 4;}
p.MsoNormal, li.MsoNormal, div.MsoNormal
	{margin:0in;
	font-size:11.0pt;
	font-family:"Calibri",sans-serif;}
a:link, span.MsoHyperlink
	{mso-style-priority:99;
	color:#0563C1;
	text-decoration:underline;}
span.EmailStyle18
	{mso-style-type:personal-reply;
	font-family:"Calibri",sans-serif;
	color:windowtext;}
@page WordSection1
	{size:8.5in 11.0in;
	margin:1.0in 1.0in 1.0in 1.0in;}
div.WordSection1
	{page:WordSection1;}
--></style>`;

const OUTLOOK_HEAD = `<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="Generator" content="Microsoft Word 15 (filtered medium)">${OUTLOOK_STYLE}<!--[if gte mso 9]><xml>
<o:shapedefaults v:ext="edit" spidmax="1026" />
</xml><![endif]--></head>`;

const OUTLOOK_HTML_OPEN = `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns:m="http://schemas.microsoft.com/office/2004/12/omml" xmlns="http://www.w3.org/TR/REC-html40">`;

export const QUOTED_EMAILS: readonly EmailFixture[] = [
  {
    slug: "quoted-gmail-reply",
    subject: "Re: Venue for Thursday",
    from: "Tomas Wren <tomas.wren@gmail.example>",
    category: "quoted",
    html: `<div dir="ltr">Perfect, thanks Maren. Two of us are vegetarian and one is allergic to shellfish. I&#39;ll pre-order the sharing platters tonight.<br clear="all"><div><br></div><span class="gmail_signature_prefix">-- </span><br><div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature">Tomas</div></div><br><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">On Mon, Oct 19, 2026 at 3:42 PM Maren Holt &lt;<a href="mailto:maren.holt@brightline.example">maren.holt@brightline.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">Hi Tomas,<div><br></div><div>I booked the back room at Harbour &amp; Pine for Thursday at 6:30pm. They can seat twelve.</div><div><br></div><div>Let me know about dietary needs by Wednesday.</div></div>
</blockquote></div>`,
    text: crlf([
      "Perfect, thanks Maren. Two of us are vegetarian and one is allergic to shellfish. I'll pre-order the sharing platters tonight.",
      "",
      "-- ",
      "Tomas",
      "",
      "On Mon, Oct 19, 2026 at 3:42 PM Maren Holt <maren.holt@brightline.example> wrote:",
      "",
      "> Hi Tomas,",
      ">",
      "> I booked the back room at Harbour & Pine for Thursday at 6:30pm. They can seat twelve.",
      ">",
      "> Let me know about dietary needs by Wednesday.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Perfect, thanks Maren.",
        "one is allergic to shellfish",
        "I'll pre-order the sharing platters tonight.",
      ],
      folded: [
        "I booked the back room at Harbour & Pine",
        "Let me know about dietary needs by Wednesday.",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-gmail-three-level-thread",
    subject: "Re: Re: Re: Budget sign-off",
    from: "Ines Marchetti <ines.marchetti@gmail.example>",
    category: "quoted",
    html: `<div dir="ltr">Approved from my side. Please loop in finance before Friday.</div><br><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">On Tue, Oct 20, 2026 at 9:05 AM Hollis Park &lt;<a href="mailto:hollis.park@gmail.example">hollis.park@gmail.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">Revised number attached, down 8% after dropping the second contractor.</div><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">On Mon, Oct 19, 2026 at 5:30 PM Ines Marchetti &lt;<a href="mailto:ines.marchetti@gmail.example" target="_blank">ines.marchetti@gmail.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">This is above the ceiling we agreed. Can you trim it?</div><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">On Mon, Oct 19, 2026 at 11:12 AM Hollis Park &lt;<a href="mailto:hollis.park@gmail.example" target="_blank">hollis.park@gmail.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">Attached is the draft budget for the Lisbon offsite. Total comes to 41,200 euros.</div>
</blockquote></div>
</blockquote></div>
</blockquote></div>`,
    text: crlf([
      "Approved from my side. Please loop in finance before Friday.",
      "",
      "On Tue, Oct 20, 2026 at 9:05 AM Hollis Park <hollis.park@gmail.example> wrote:",
      "",
      "> Revised number attached, down 8% after dropping the second contractor.",
      ">",
      "> On Mon, Oct 19, 2026 at 5:30 PM Ines Marchetti <ines.marchetti@gmail.example> wrote:",
      ">",
      "> > This is above the ceiling we agreed. Can you trim it?",
      "> >",
      "> > On Mon, Oct 19, 2026 at 11:12 AM Hollis Park <hollis.park@gmail.example> wrote:",
      "> >",
      "> > > Attached is the draft budget for the Lisbon offsite. Total comes to 41,200 euros.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: ["Approved from my side.", "loop in finance before Friday."],
      folded: [
        "Revised number attached, down 8%",
        "This is above the ceiling we agreed.",
        "Total comes to 41,200 euros.",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-gmail-forward-no-comment",
    subject: "Fwd: Your table is confirmed",
    from: "Tomas Wren <tomas.wren@gmail.example>",
    category: "quoted",
    html: `<div dir="ltr"><br><br><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: <strong class="gmail_sendername" dir="auto">Harbour &amp; Pine</strong> <span dir="auto">&lt;<a href="mailto:bookings@harbourpine.example">bookings@harbourpine.example</a>&gt;</span><br>Date: Mon, Oct 19, 2026 at 3:40 PM<br>Subject: Your table is confirmed<br>To: &lt;<a href="mailto:maren.holt@brightline.example">maren.holt@brightline.example</a>&gt;<br></div><br><br><div dir="ltr">Hello Maren,<div><br></div><div>Your booking for twelve guests on Thursday, October 22 at 6:30pm is confirmed. Reference HP-48213.</div><div><br></div><div>Please arrive ten minutes early to settle the deposit.</div></div></div></div>`,
    text: crlf([
      "",
      "---------- Forwarded message ---------",
      "From: Harbour & Pine <bookings@harbourpine.example>",
      "Date: Mon, Oct 19, 2026 at 3:40 PM",
      "Subject: Your table is confirmed",
      "To: <maren.holt@brightline.example>",
      "",
      "",
      "Hello Maren,",
      "",
      "Your booking for twelve guests on Thursday, October 22 at 6:30pm is confirmed. Reference HP-48213.",
      "",
      "Please arrive ten minutes early to settle the deposit.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Forwarded message",
        "Your table is confirmed",
        "Reference HP-48213.",
        "Please arrive ten minutes early to settle the deposit.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "quoted-gmail-forward-with-comment",
    subject: "Fwd: Invoice 2210 overdue notice",
    from: "Maren Holt <maren.holt@brightline.example>",
    category: "quoted",
    html: `<div dir="ltr">Dan, can you take this one? I think it was paid in September but I can&#39;t find the receipt.<br><br><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: <strong class="gmail_sendername" dir="auto">Accounts Team</strong> <span dir="auto">&lt;<a href="mailto:accounts@papermill.example">accounts@papermill.example</a>&gt;</span><br>Date: Fri, Oct 16, 2026 at 8:00 AM<br>Subject: Invoice 2210 overdue notice<br>To: Maren Holt &lt;<a href="mailto:maren.holt@brightline.example">maren.holt@brightline.example</a>&gt;<br></div><br><br><div dir="ltr">Dear customer,<div><br></div><div>Invoice 2210 for 1,380.00 is now 14 days overdue. Please arrange payment or contact us if you believe this is an error.</div></div></div></div>`,
    text: crlf([
      "Dan, can you take this one? I think it was paid in September but I can't find the receipt.",
      "",
      "---------- Forwarded message ---------",
      "From: Accounts Team <accounts@papermill.example>",
      "Date: Fri, Oct 16, 2026 at 8:00 AM",
      "Subject: Invoice 2210 overdue notice",
      "To: Maren Holt <maren.holt@brightline.example>",
      "",
      "",
      "Dear customer,",
      "",
      "Invoice 2210 for 1,380.00 is now 14 days overdue. Please arrange payment or contact us if you believe this is an error.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Dan, can you take this one?",
        "Invoice 2210 overdue notice",
        "Invoice 2210 for 1,380.00 is now 14 days overdue.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "quoted-outlook-desktop-reply",
    subject: "RE: Updated contract terms",
    from: "Dan Whitaker <dan.whitaker@corvid.example>",
    category: "quoted",
    html: `${OUTLOOK_HTML_OPEN}${OUTLOOK_HEAD}<body lang="EN-US" link="#0563C1" vlink="#954F72" style="word-wrap:break-word"><div class="WordSection1"><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif;color:#1F497D">Priya,<o:p></o:p></span></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif;color:#1F497D"><o:p>&nbsp;</o:p></span></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif;color:#1F497D">Clean copy attached with the cap language in section 11. Shout if anything looks off.<o:p></o:p></span></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif;color:#1F497D"><o:p>&nbsp;</o:p></span></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri',sans-serif;color:#1F497D">Dan<o:p></o:p></span></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><div><div style="border:none;border-top:solid #E1E1E1 1.0pt;padding:3.0pt 0in 0in 0in"><p class="MsoNormal"><b>From:</b> Priya Venkataram &lt;priya.venkataram@lakeshore-legal.example&gt; <br><b>Sent:</b> Tuesday, October 20, 2026 10:14 AM<br><b>To:</b> Dan Whitaker &lt;dan.whitaker@corvid.example&gt;<br><b>Subject:</b> RE: Updated contract terms<o:p></o:p></p></div></div><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Hi Dan,<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">I have reviewed the revised indemnification clause and we can accept section 9.2 as drafted. Section 11 still needs the cap language we discussed on Monday.<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Could you send a clean copy by end of day?<o:p></o:p></p></div></body></html>`,
    text: crlf([
      "Priya,",
      "",
      "Clean copy attached with the cap language in section 11. Shout if anything looks off.",
      "",
      "Dan",
      "",
      "From: Priya Venkataram <priya.venkataram@lakeshore-legal.example>",
      "Sent: Tuesday, October 20, 2026 10:14 AM",
      "To: Dan Whitaker <dan.whitaker@corvid.example>",
      "Subject: RE: Updated contract terms",
      "",
      "Hi Dan,",
      "",
      "I have reviewed the revised indemnification clause and we can accept section 9.2 as drafted. Section 11 still needs the cap language we discussed on Monday.",
      "",
      "Could you send a clean copy by end of day?",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Clean copy attached with the cap language in section 11.",
        "Shout if anything looks off.",
      ],
      folded: [
        "Priya Venkataram <priya.venkataram@lakeshore-legal.example>",
        "I have reviewed the revised indemnification clause",
        "Could you send a clean copy by end of day?",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-outlook-legacy-b5c4df",
    subject: "RE: Quarter close checklist",
    from: "Harlan Voss <harlan.voss@meridian-ap.example>",
    category: "quoted",
    html: `${OUTLOOK_HTML_OPEN}<head><meta http-equiv="Content-Type" content="text/html; charset=us-ascii"><meta name="Generator" content="Microsoft Word 12 (filtered medium)"><style><!--
@font-face
	{font-family:Tahoma;
	panose-1:2 11 6 4 3 5 4 4 2 4;}
p.MsoNormal, li.MsoNormal, div.MsoNormal
	{margin:0in;
	margin-bottom:.0001pt;
	font-size:12.0pt;
	font-family:"Times New Roman","serif";}
span.EmailStyle17
	{mso-style-type:personal-reply;
	font-family:"Arial","sans-serif";
	color:navy;}
div.Section1
	{page:Section1;}
--></style></head><body lang="EN-US" link="blue" vlink="purple"><div class="Section1"><p class="MsoNormal"><font size="2" color="navy" face="Arial"><span style="font-size:10.0pt;font-family:Arial;color:navy">Reconciliations are done for all but the Dublin entity. I will finish those first thing tomorrow.</span></font><o:p></o:p></p><p class="MsoNormal"><font size="2" color="navy" face="Arial"><span style="font-size:10.0pt;font-family:Arial;color:navy">&nbsp;</span></font><o:p></o:p></p><div><div style="border:none;border-top:solid #B5C4DF 1.0pt;padding:3.0pt 0in 0in 0in"><p class="MsoNormal"><b><font size="2" face="Tahoma"><span style="font-size:10.0pt;font-family:Tahoma;font-weight:bold">From:</span></font></b><font size="2" face="Tahoma"><span style="font-size:10.0pt;font-family:Tahoma"> Jun Takeda [mailto:jun.takeda@meridian-ap.example] <br><b><span style="font-weight:bold">Sent:</span></b> Monday, October 19, 2026 4:48 PM<br><b><span style="font-weight:bold">To:</span></b> Harlan Voss<br><b><span style="font-weight:bold">Subject:</span></b> Quarter close checklist</span></font><o:p></o:p></p></div></div><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Harlan,<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Where are we on the intercompany reconciliations? The auditors want the package by Thursday.<o:p></o:p></p></div></body></html>`,
    text: crlf([
      "Reconciliations are done for all but the Dublin entity. I will finish those first thing tomorrow.",
      "",
      "________________________________",
      "From: Jun Takeda [mailto:jun.takeda@meridian-ap.example]",
      "Sent: Monday, October 19, 2026 4:48 PM",
      "To: Harlan Voss",
      "Subject: Quarter close checklist",
      "",
      "Harlan,",
      "",
      "Where are we on the intercompany reconciliations? The auditors want the package by Thursday.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Reconciliations are done for all but the Dublin entity.",
        "I will finish those first thing tomorrow.",
      ],
      folded: [
        "Jun Takeda [mailto:jun.takeda@meridian-ap.example]",
        "Where are we on the intercompany reconciliations?",
        "The auditors want the package by Thursday.",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-outlook-web-reply",
    subject: "Re: Offsite logistics",
    from: "Colm Reyes <colm.reyes@tidewater.example>",
    category: "quoted",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style type="text/css" style="display:none;">P {margin-top:0;margin-bottom:0;}</style></head><body dir="ltr"><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Thanks Lucia. The coach is booked for 8:15 from the main entrance, and I have added the vegetarian counts to the catering sheet.</div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div id="appendonsend"></div><hr style="display:inline-block;width:98%" tabindex="-1"><div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" style="font-size:11pt" color="#000000"><b>From:</b> Lucia Ferreira &lt;lucia.ferreira@tidewater.example&gt;<br><b>Sent:</b> Tuesday, October 20, 2026 8:31 AM<br><b>To:</b> Colm Reyes &lt;colm.reyes@tidewater.example&gt;<br><b>Subject:</b> Offsite logistics</font><div>&nbsp;</div></div><div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Colm, can you confirm the coach pickup time and send me the final headcount for catering?</div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div class="elementToProof" style="font-family: Aptos, Aptos_EmbeddedFont, Aptos_MSFontService, Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Lucia</div></div></body></html>`,
    text: crlf([
      "Thanks Lucia. The coach is booked for 8:15 from the main entrance, and I have added the vegetarian counts to the catering sheet.",
      "",
      "________________________________",
      "From: Lucia Ferreira <lucia.ferreira@tidewater.example>",
      "Sent: Tuesday, October 20, 2026 8:31 AM",
      "To: Colm Reyes <colm.reyes@tidewater.example>",
      "Subject: Offsite logistics",
      "",
      "Colm, can you confirm the coach pickup time and send me the final headcount for catering?",
      "",
      "Lucia",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Thanks Lucia.",
        "The coach is booked for 8:15 from the main entrance",
      ],
      folded: [
        "Lucia Ferreira <lucia.ferreira@tidewater.example>",
        "can you confirm the coach pickup time",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-outlook-web-forward-no-comment",
    subject: "FW: Welcome to the partner portal",
    from: "Colm Reyes <colm.reyes@tidewater.example>",
    category: "quoted",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style type="text/css" style="display:none;">P {margin-top:0;margin-bottom:0;}</style></head><body dir="ltr"><div id="appendonsend"></div><hr style="display:inline-block;width:98%" tabindex="-1"><div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" style="font-size:11pt" color="#000000"><b>From:</b> Partner Desk &lt;partners@quayside.example&gt;<br><b>Sent:</b> Monday, October 19, 2026 1:02 PM<br><b>To:</b> Colm Reyes &lt;colm.reyes@tidewater.example&gt;<br><b>Subject:</b> Welcome to the partner portal</font><div>&nbsp;</div></div><div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Hello Colm,</div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">Your partner portal account is ready. Sign in with your work address and choose a password at the link below.</div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><a href="https://portal.quayside.example/activate">https://portal.quayside.example/activate</a></div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);"><br></div><div style="font-family: Calibri, Helvetica, sans-serif; font-size: 12pt; color: rgb(0, 0, 0);">The Partner Desk</div></div></body></html>`,
    text: crlf([
      "________________________________",
      "From: Partner Desk <partners@quayside.example>",
      "Sent: Monday, October 19, 2026 1:02 PM",
      "To: Colm Reyes <colm.reyes@tidewater.example>",
      "Subject: Welcome to the partner portal",
      "",
      "Hello Colm,",
      "",
      "Your partner portal account is ready. Sign in with your work address and choose a password at the link below.",
      "",
      "https://portal.quayside.example/activate",
      "",
      "The Partner Desk",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Welcome to the partner portal",
        "Your partner portal account is ready.",
        "https://portal.quayside.example/activate",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "quoted-apple-mail-reply",
    subject: "Re: Photos from Saturday",
    from: "Jules Ferrand <jules.ferrand@icloud.example>",
    category: "quoted",
    html: `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body style="overflow-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;"><div class="">These are great, the one of the dog mid-leap is going on the fridge. Next month works, I&rsquo;ll book the lake house.</div><div class=""><br class=""></div><div class="">Jules</div><div class=""><br class=""><blockquote type="cite" class=""><div class="">On Oct 14, 2026, at 09:12, Noor Abbasi &lt;<a href="mailto:noor.abbasi@fastmail.example" class="">noor.abbasi@fastmail.example</a>&gt; wrote:</div><br class="Apple-interchange-newline"><div class=""><div class="">Hey Jules,</div><div class=""><br class=""></div><div class="">Thanks again for hosting. I put the best photos in a shared album, there are about forty from the lake.</div><div class=""><br class=""></div><div class="">Same time next month?</div><div class=""><br class=""></div><div class="">Noor</div></div></blockquote></div><br class=""></body></html>`,
    text: crlf([
      "These are great, the one of the dog mid-leap is going on the fridge. Next month works, I’ll book the lake house.",
      "",
      "Jules",
      "",
      "> On Oct 14, 2026, at 09:12, Noor Abbasi <noor.abbasi@fastmail.example> wrote:",
      "> ",
      "> Hey Jules,",
      "> ",
      "> Thanks again for hosting. I put the best photos in a shared album, there are about forty from the lake.",
      "> ",
      "> Same time next month?",
      "> ",
      "> Noor",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "These are great, the one of the dog mid-leap",
        "Next month works",
      ],
      folded: [
        "On Oct 14, 2026, at 09:12, Noor Abbasi",
        "Thanks again for hosting.",
        "Same time next month?",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-apple-mail-forward",
    subject: "Fwd: Flight change notice",
    from: "Jules Ferrand <jules.ferrand@icloud.example>",
    category: "quoted",
    html: `<html><head><meta http-equiv="content-type" content="text/html; charset=utf-8"></head><body style="overflow-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;"><div class="">Noor, this is the new departure time I mentioned. Can you still pick me up?</div><div class=""><br class=""><div><br class=""><blockquote type="cite" class=""><div class="">Begin forwarded message:</div><br class="Apple-interchange-newline"><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;" class=""><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color: rgba(0, 0, 0, 1.0);" class=""><b class="">From: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;" class="">Skyward Air &lt;<a href="mailto:notices@skyward.example" class="">notices@skyward.example</a>&gt;<br class=""></span></div><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;" class=""><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color: rgba(0, 0, 0, 1.0);" class=""><b class="">Subject: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;" class=""><b class="">Flight change notice</b><br class=""></span></div><div style="margin-top: 0px; margin-right: 0px; margin-bottom: 0px; margin-left: 0px;" class=""><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif; color: rgba(0, 0, 0, 1.0);" class=""><b class="">Date: </b></span><span style="font-family: -webkit-system-font, Helvetica Neue, Helvetica, sans-serif;" class="">October 18, 2026 at 17:20:41 GMT+2<br class=""></span></div><br class=""><div class=""><div class="">Your flight SK 482 to Lisbon now departs at 11:45 instead of 10:55 on Friday, October 23. No action is needed unless the new time does not suit you.</div></div></blockquote></div><br class=""></div></body></html>`,
    text: crlf([
      "Noor, this is the new departure time I mentioned. Can you still pick me up?",
      "",
      "Begin forwarded message:",
      "",
      "From: Skyward Air <notices@skyward.example>",
      "Subject: Flight change notice",
      "Date: October 18, 2026 at 17:20:41 GMT+2",
      "",
      "Your flight SK 482 to Lisbon now departs at 11:45 instead of 10:55 on Friday, October 23. No action is needed unless the new time does not suit you.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Can you still pick me up?",
        "Begin forwarded message:",
        "Your flight SK 482 to Lisbon now departs at 11:45",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "quoted-yahoo-reply",
    subject: "Re: Garage sale this weekend?",
    from: "Pascal Duret <pascal.duret@yahoo.example>",
    category: "quoted",
    html: `<div class="yahoo-style-wrap" style="font-family:'Helvetica Neue', Helvetica, Arial, sans-serif;font-size:16px;"><div dir="ltr" data-setdir="false">I can bring two chairs and a card table. What time should I be there to help set up?</div><div><br></div><div class="yahoo_quoted" id="yahoo_quoted_4827194631"><div style="font-family:'Helvetica Neue', Helvetica, Arial, sans-serif;font-size:13px;color:#26282a;"><div>On Tuesday, October 20, 2026, 8:12 AM, Rosalind Teague &lt;rosalind.teague@yahoo.example&gt; wrote:</div><div><br></div><div><br></div><div><div id="yiv4827194631"><div><div class="yiv4827194631yahoo-style-wrap" style="font-family:'Helvetica Neue', Helvetica, Arial, sans-serif;font-size:16px;"><div dir="ltr">Yes, we are doing it on Saturday from 8 to 1. I have the folding tables but could use two more chairs if anyone has spares.</div></div></div></div></div></div></div></div>`,
    text: crlf([
      "I can bring two chairs and a card table. What time should I be there to help set up?",
      "",
      "On Tuesday, October 20, 2026, 8:12 AM, Rosalind Teague <rosalind.teague@yahoo.example> wrote:",
      "",
      "Yes, we are doing it on Saturday from 8 to 1. I have the folding tables but could use two more chairs if anyone has spares.",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "I can bring two chairs and a card table.",
        "What time should I be there to help set up?",
      ],
      folded: [
        "On Tuesday, October 20, 2026, 8:12 AM",
        "we are doing it on Saturday from 8 to 1.",
        "could use two more chairs if anyone has spares.",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-thunderbird-reply",
    subject: "Re: Patch for the tokenizer bug",
    from: "Anders Holm <anders.holm@kernelworks.test>",
    category: "quoted",
    html: `<!DOCTYPE html>
<html>
  <head>
    <meta http-equiv="content-type" content="text/html; charset=UTF-8">
  </head>
  <body>
    <p>Merged into main and cherry-picked to 2.4. The regression test
      caught a second case with four-byte sequences, I fixed that in a
      follow-up commit.</p>
    <p>Anders</p>
    <div class="moz-cite-prefix">On 20/10/2026 09:41, Wilhelmina
      Strand wrote:<br>
    </div>
    <blockquote type="cite"
      cite="mid:3d1c7e55-92aa-4f10-b3d4-6a0f1c2e88b1@kernelworks.test">
      <p>Hi Anders,</p>
      <p>I attached the patch for the tokenizer bug. The root cause was
        an off-by-one when a multibyte character straddled the buffer
        boundary.</p>
      <p>Cheers,<br>
        Wilhelmina</p>
    </blockquote>
    <pre class="moz-signature" cols="72">-- 
Anders Holm
Kernelworks</pre>
  </body>
</html>`,
    text: crlf([
      "Merged into main and cherry-picked to 2.4. The regression test",
      "caught a second case with four-byte sequences, I fixed that in a",
      "follow-up commit.",
      "",
      "Anders",
      "",
      "On 20/10/2026 09:41, Wilhelmina Strand wrote:",
      "> Hi Anders,",
      ">",
      "> I attached the patch for the tokenizer bug. The root cause was",
      "> an off-by-one when a multibyte character straddled the buffer",
      "> boundary.",
      ">",
      "> Cheers,",
      "> Wilhelmina",
      "",
      "-- ",
      "Anders Holm",
      "Kernelworks",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Merged into main and cherry-picked to 2.4.",
        "I fixed that in a",
      ],
      folded: [
        "I attached the patch for the tokenizer bug.",
        "straddled the buffer",
      ],
      quoted: true,
      absent: [],
    },
  },
  {
    slug: "quoted-gmail-interleaved-inline-reply",
    subject: "Re: Questions about the rollout",
    from: "Saoirse Quinn <saoirse.quinn@gmail.example>",
    category: "quoted",
    html: `<div dir="ltr"><div class="gmail_quote gmail_quote_container"><div dir="ltr" class="gmail_attr">On Tue, Oct 20, 2026 at 11:03 AM Emeka Obi &lt;<a href="mailto:emeka.obi@halcyon.example">emeka.obi@halcyon.example</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">1. When does the new billing flow go live?</div></blockquote><div>Next Tuesday, October 27, assuming QA signs off by Friday.</div><br><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">2. Will existing customers need to re-enter their card details?</div></blockquote><div>No, saved cards migrate automatically. Only customers with expired cards will see a prompt.</div><br><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex"><div dir="ltr">3. Who handles support during the cutover?</div></blockquote><div>Wanjiru&#39;s team, with me on call until midnight.</div><div><br></div><div>Saoirse</div></div></div>`,
    text: crlf([
      "On Tue, Oct 20, 2026 at 11:03 AM Emeka Obi <emeka.obi@halcyon.example> wrote:",
      "",
      "> 1. When does the new billing flow go live?",
      "",
      "Next Tuesday, October 27, assuming QA signs off by Friday.",
      "",
      "> 2. Will existing customers need to re-enter their card details?",
      "",
      "No, saved cards migrate automatically. Only customers with expired cards will see a prompt.",
      "",
      "> 3. Who handles support during the cutover?",
      "",
      "Wanjiru's team, with me on call until midnight.",
      "",
      "Saoirse",
      "",
    ]),
    expected: {
      surface: APP_BOTH,
      present: [
        "Next Tuesday, October 27, assuming QA signs off by Friday.",
        "saved cards migrate automatically.",
        "Wanjiru's team, with me on call until midnight.",
        "When does the new billing flow go live?",
        "Who handles support during the cutover?",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
];
