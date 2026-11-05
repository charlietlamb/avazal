import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const crlf = (lines: readonly string[]) => lines.join("\r\n");
const lf = (lines: readonly string[]) => lines.join("\n");

const LONG_PARAGRAPH = [
  "Over the last quarter the platform team has been working through a long list of reliability improvements that were deferred during the migration, and I wanted to write them all up in one place so nobody has to reconstruct the history from tickets.",
  "The first group covers the queue workers, which now acknowledge messages only after the downstream write has been committed, so a crash between the two steps no longer drops work on the floor and no longer requires the manual replay we used to run every other Friday afternoon.",
  "The second group covers configuration, where every service now reads its settings from a single validated schema at boot and refuses to start when a value is missing or malformed, which has already caught three bad deploys before they reached a single customer.",
  "The third group covers observability, where we replaced the free-form log lines with structured events carrying a request identifier, so a support engineer can follow one customer request across five services without guessing at timestamps or grepping for partial email addresses.",
  "The last group covers the boring but important work of deleting code, because we removed two retired services, four unused feature flags, and roughly eleven thousand lines of compatibility shims that nobody could explain, and the build is noticeably faster as a result.",
].join(" ");

const WRAPPED_PROSE = [
  "The migration finished on Saturday night without any customer-visible",
  "downtime. We moved all 412 tenants to the new cluster in four batches,",
  "and the longest batch took 38 minutes. Read replicas lagged by under two",
  "seconds throughout, which is well inside the budget we agreed with the",
  "support team.",
  "",
  "Two follow-ups remain. First, the old cluster stays up read-only for",
  "seven days in case we need to compare row counts. Second, the nightly",
  "export job still points at the old hostname and will fail on Monday",
  "unless someone updates its config before 06:00 UTC.",
];

const ALPHANUMERIC_300 = `${"abcdefghijklmnopqrstuvwxyz0123456789".repeat(8)}abcdefghijkl`;
const SHA256 =
  "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
const LONG_URL = `https://files.example.com/exports/${"report0123456789".repeat(14)}.csv?token=${SHA256}`;

const FAMILY = "\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}";
const RAINBOW_FLAG = "\u{1F3F3}️‍\u{1F308}";
const FLAG_JP = "\u{1F1EF}\u{1F1F5}";
const FLAG_BR = "\u{1F1E7}\u{1F1F7}";
const THUMBS_MEDIUM = "\u{1F44D}\u{1F3FD}";
const KEYCAP_ONE = "1️⃣";
const PARTY = "\u{1F389}";
const TECHNOLOGIST = "\u{1F469}‍\u{1F4BB}";

const gmailReplyOwn = [
  "Thanks Dana, Thursday works for me.",
  "",
  "I will bring the revised draft and the updated budget sheet.",
];

const wrappedAttributionOwn = [
  "+1 from me. The retry logic in the second patch looks right, and the",
  "new test covers the case I was worried about.",
];

const multilevelOwn = [
  "Agreed on both points. I will ship the patch on Friday and post the",
  "numbers in the channel afterwards.",
];

const inlineReply = [
  "Hi Sam, answers inline.",
  "",
  "On Mon, Oct 13, 2026 at 2:15 PM Sam Park <sam@example.com> wrote:",
  "> 1. Is the staging database refreshed nightly?",
  "Yes, at 02:00 UTC.",
  "",
  "> 2. Who owns the rollback script?",
  "Nadia. I will copy her on this thread.",
  "",
  "> 3. Is there a change freeze this week?",
  "No freeze, but please avoid Thursday afternoon.",
  "",
  "Thanks,",
  "Omar",
];

const outlookOwn = ["Thanks, confirmed for 10am.", "", "Regards,", "Helen"];

const originalMessageSignature = [
  "Marcus Bell",
  "Operations, Brightwater Supply",
];

const phoneSignatureBody = [
  "Please find the signed contract attached. Let me know if anything is",
  "missing and I will chase it up this afternoon.",
  "",
  "Best,",
  "Ruth",
];

const phoneSignature = [
  "Ruth Okafor",
  "Head of Partnerships | Larkspur Analytics",
  "T: +44 20 7946 0123",
  "M: +44 7700 900123",
  "https://www.larkspur.example/partners",
  "ruth@larkspur.example",
];

const urlBody = [
  "Links for the review, in the order we will cover them:",
  "",
  "Start with the guide at https://docs.example.com/guide/start.",
  "The search I ran was https://search.example.com/results?q=invoices&page=2&sort=desc, which returns 31 rows.",
  "Background reading (see https://en.wikipedia.org/wiki/Rust_(programming_language)).",
  "The tracker is <https://tracker.example.com/issues?label=bug&state=open&owner=me>",
  "Marketing lives at www.example.org/pricing; ask them about the rate card.",
  "The legacy status page is still http://legacy.example.net/status, for now.",
  "",
  "Dashboard: https://app.example.com/dashboard/overview",
  "Please check it before the call.",
  "",
  "Also www.example.com for the public site.",
];

const tabbedBody = [
  "Quick snippet for the config loader:",
  "",
  "\tfunction load(path) {",
  "\t\tconst raw = readFile(path);",
  "\t\tif (!raw) {",
  "\t\t\tthrow new Error('missing config');",
  "\t\t}",
  "\t\treturn parse(raw);",
  "\t}",
  "",
  "And the numbers from the benchmark:",
  "",
  "Region\tRequests\tP95 (ms)\tErrors",
  "eu-west\t1204331\t84\t12",
  "us-east\t2210987\t91\t31",
  "ap-south\t498120\t143\t4",
  "",
  "Let me know if the columns line up on your side.",
];

const emojiBody = [
  `Team ${PARTY}${PARTY}`,
  "",
  `Launch day is here. Family photo from the offsite: ${FAMILY}`,
  `Pride flag: ${RAINBOW_FLAG}, Japan: ${FLAG_JP}, Brazil: ${FLAG_BR}`,
  `Thumbs up with skin tone: ${THUMBS_MEDIUM}`,
  `Keycap: ${KEYCAP_ONE}, developer: ${TECHNOLOGIST}`,
  "",
  `Thanks all ${PARTY}`,
];

const cjkBody = [
  "田中様",
  "",
  "お世話になっております。先日ご依頼いただいた請求書の件ですが、経理部門での確認が完了いたしましたので、添付のPDFをご確認のうえ、内容に問題がなければ今月末までにお振込みをお願い申し上げます。ご不明な点がございましたら、いつでもお気軽にご連絡くださいませ。",
  "",
  "詳細は https://billing.example.co.jp/invoices/2026-10 をご覧ください。",
  "",
  "王经理，",
  "",
  "您好！关于上周讨论的季度采购计划，我们已经根据您提出的意见重新调整了预算分配，并且把供应商的交付时间提前了两周。请您在方便的时候查看附件中的修订版本，如有任何疑问，欢迎随时与我联系，谢谢您的支持与配合。",
  "",
  "山本",
];

const rtlBody = [
  "שלום רב,",
  "",
  "ההזמנה שלך מספר 48213 נשלחה ביום ראשון. ניתן לעקוב אחר המשלוח בכתובת https://example.com/support או לפנות אל צוות ה-Support שלנו בכל שעה.",
  "",
  "مرحبا،",
  "",
  "تم تأكيد حجزك رقم 7731 في فندق Palm Court. يرجى الوصول قبل الساعة 3:00 PM وإحضار بطاقة الهوية مع رمز QR الخاص بك.",
  "",
  "Thanks, Yael",
];

const unbrokenBody = [
  "Reference values for the incident review:",
  "",
  `Session token: ${ALPHANUMERIC_300}`,
  "",
  `Checksum: ${SHA256}`,
  "",
  "Full export:",
  LONG_URL,
  "",
  "Please do not paste the token anywhere public.",
];

const forwardedBody = [
  "FYI, see below. Priya's quote is lower than the first one we got.",
  "",
  "---------- Forwarded message ---------",
  "From: Priya Nair <priya@venues.example>",
  "Date: Mon, Oct 13, 2026 at 4:41 PM",
  "Subject: Venue quote for the December offsite",
  "To: Charlie <charlie@example.com>",
  "",
  "Hi Charlie,",
  "",
  "Our best price for the full hall on 12 December is 4,800 GBP, which",
  "includes catering for 60 guests. Details: https://venues.example/quotes/8841",
  "",
  "Kind regards,",
  "Priya",
];

const mailingListBody = [
  "On 14/10/2026 08:20, Tomasz Wrona wrote that the parser rewrite is blocked.",
  "",
  "It is not blocked anymore. The fix landed on main this morning, and the",
  "nightly build at https://ci.example.org/builds/nightly passes with it.",
  "",
  "Please rebase and retest before the Friday cut.",
  "",
  "Cheers,",
  "Ingrid",
  "",
  "_______________________________________________",
  "parser-dev mailing list",
  "parser-dev@lists.example.org",
  "To unsubscribe visit https://lists.example.org/mailman/listinfo/parser-dev",
];

export const PLAIN_EMAILS: readonly EmailFixture[] = [
  {
    slug: "plain-long-unwrapped-lines",
    subject: "Platform reliability summary",
    from: "Jonas Keller <jonas@platform.example>",
    category: "plain",
    html: null,
    text: lf([
      "Hi all,",
      "",
      LONG_PARAGRAPH,
      "",
      "Short version: it is better.",
      "",
      "Jonas",
    ]),
    expected: {
      body: lf([
        "Hi all,",
        "",
        LONG_PARAGRAPH,
        "",
        "Short version: it is better.",
        "",
        "Jonas",
      ]),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-hard-wrapped-72",
    subject: "Migration finished",
    from: "Ayesha Rahman <ayesha@infra.example>",
    category: "plain",
    html: null,
    text: crlf([
      ...WRAPPED_PROSE,
      "",
      "-- ",
      "Ayesha Rahman",
      "Infrastructure",
    ]),
    expected: {
      body: lf(WRAPPED_PROSE),
      signature: lf(["Ayesha Rahman", "Infrastructure"]),
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-many-urls",
    subject: "Review links",
    from: "Colm Brady <colm@review.example>",
    category: "plain",
    html: null,
    text: lf(urlBody),
    expected: {
      body: lf(urlBody),
      signature: null,
      quoted: false,
      links: [
        "https://docs.example.com/guide/start",
        "https://search.example.com/results?q=invoices&page=2&sort=desc",
        "https://en.wikipedia.org/wiki/Rust_(programming_language)",
        "https://tracker.example.com/issues?label=bug&state=open&owner=me",
        "https://www.example.org/pricing",
        "http://legacy.example.net/status",
        "https://app.example.com/dashboard/overview",
        "https://www.example.com",
      ],
    },
  },
  {
    slug: "plain-gmail-reply-quote",
    subject: "Re: Thursday planning",
    from: "Charlie Lamb <charlie@example.com>",
    category: "plain",
    html: null,
    text: lf([
      ...gmailReplyOwn,
      "",
      "On Tue, Oct 14, 2026 at 9:12 AM Dana Whitfield <dana@example.com> wrote:",
      "",
      "> Are you free on Thursday to go through the draft?",
      "> I can do any time after 2pm.",
      ">",
      "> Dana",
    ]),
    expected: {
      body: lf(gmailReplyOwn),
      signature: null,
      quoted: true,
      links: [],
    },
  },
  {
    slug: "plain-gmail-reply-wrapped-attribution",
    subject: "Re: [dev] retry logic patch",
    from: "Rhys Ellison <rhys@example.com>",
    category: "plain",
    html: null,
    text: lf([
      ...wrappedAttributionOwn,
      "",
      "On Tue, Oct 14, 2026 at 9:12 AM Dana Whitfield via Hollow Creek Dev List",
      "<dev@lists.example.org> wrote:",
      "",
      "> Here is the second patch. It adds exponential backoff and a",
      "> jitter term so the clients do not stampede after an outage.",
      ">",
      "> Feedback welcome.",
    ]),
    expected: {
      body: lf(wrappedAttributionOwn),
      signature: null,
      quoted: true,
      links: [],
    },
  },
  {
    slug: "plain-multilevel-quotes",
    subject: "Re: Re: Cutover date",
    from: "Tomas Reyes <tomas@example.com>",
    category: "plain",
    html: null,
    text: lf([
      ...multilevelOwn,
      "",
      "On Wed, Oct 15, 2026 at 11:03 AM Lena Ortiz <lena@example.com> wrote:",
      "> On Tue, Oct 14, 2026 at 5:40 PM Tomas Reyes <tomas@example.com> wrote:",
      "> > Can we move the cutover to Monday?",
      "> >",
      "> > The vendor confirmed the window is open.",
      ">> Also, who is on call?",
      ">",
      "> Monday is tight for QA. Can it wait until Wednesday?",
      ">",
    ]),
    expected: {
      body: lf(multilevelOwn),
      signature: null,
      quoted: true,
      links: [],
    },
  },
  {
    slug: "plain-inline-interleaved-quotes",
    subject: "Re: Release questions",
    from: "Omar Haddad <omar@example.com>",
    category: "plain",
    html: null,
    text: lf(inlineReply),
    expected: {
      body: lf(inlineReply),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-outlook-reply",
    subject: "RE: Onboarding session",
    from: "Helen Shaw <helen.shaw@example.com>",
    category: "plain",
    html: null,
    text: crlf([
      ...outlookOwn,
      "",
      "________________________________",
      "From: Greg Mathers <greg.mathers@example.com>",
      "Sent: Tuesday, October 14, 2026 3:22 PM",
      "To: Helen Shaw <helen.shaw@example.com>",
      "Subject: RE: Onboarding session",
      "",
      "Helen,",
      "",
      "Does 10am on Thursday suit you?",
      "",
      "Greg",
    ]),
    expected: {
      body: lf(outlookOwn),
      signature: null,
      quoted: true,
      links: [],
    },
  },
  {
    slug: "plain-original-message-bare-signature",
    subject: "RE: Purchase order 5521",
    from: "Marcus Bell <marcus@brightwater.example>",
    category: "plain",
    html: null,
    text: lf([
      "Approved. Please proceed with the order.",
      "",
      "--",
      ...originalMessageSignature,
      "",
      "-----Original Message-----",
      "From: Nora Sandoval [mailto:nora@supplier.example]",
      "Sent: Monday, October 13, 2026 10:05 AM",
      "To: Marcus Bell",
      "Subject: Purchase order 5521",
      "",
      "Marcus, the quote is attached. It is valid until the end of the month.",
    ]),
    expected: {
      body: "Approved. Please proceed with the order.",
      signature: lf(originalMessageSignature),
      quoted: true,
      links: [],
    },
  },
  {
    slug: "plain-signature-phone-url",
    subject: "Signed contract",
    from: "Ruth Okafor <ruth@larkspur.example>",
    category: "plain",
    html: null,
    text: lf([...phoneSignatureBody, "-- ", ...phoneSignature]),
    expected: {
      body: lf(phoneSignatureBody),
      signature: lf(phoneSignature),
      quoted: false,
      links: ["https://www.larkspur.example/partners"],
    },
  },
  {
    slug: "plain-mixed-line-endings",
    subject: "Notes pasted from three places",
    from: "Ines Duarte <ines@example.com>",
    category: "plain",
    html: null,
    text: "Line one from Windows\r\nLine two from Windows\nLine three from Unix\r\n\r\nLine five after a CRLF blank\n\nLine seven after an LF blank\r\nLine eight",
    expected: {
      body: lf([
        "Line one from Windows",
        "Line two from Windows",
        "Line three from Unix",
        "",
        "Line five after a CRLF blank",
        "",
        "Line seven after an LF blank",
        "Line eight",
      ]),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-tabs-code-and-table",
    subject: "Config loader and benchmark",
    from: "Pavel Novak <pavel@example.com>",
    category: "plain",
    html: null,
    text: crlf(tabbedBody),
    expected: {
      body: lf(tabbedBody),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-blank-line-runs",
    subject: "Spacing check",
    from: "Mira Kovacs <mira@example.com>",
    category: "plain",
    html: null,
    text: "  \n\n\nFirst paragraph.\n\n\n\n\nSecond paragraph after four blank lines.\n\n\nThird paragraph.\n\n\n\n",
    expected: {
      body: lf([
        "First paragraph.",
        "",
        "",
        "",
        "",
        "Second paragraph after four blank lines.",
        "",
        "",
        "Third paragraph.",
      ]),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-emoji-zwj-flags",
    subject: `Launch day ${PARTY}`,
    from: "Bea Lindqvist <bea@example.com>",
    category: "plain",
    html: null,
    text: lf(emojiBody),
    expected: {
      body: lf(emojiBody),
      signature: null,
      quoted: false,
      links: [],
    },
  },
  {
    slug: "plain-cjk-paragraphs",
    subject: "請求書の件 / 采购计划",
    from: "Yamamoto Ken <ken@trading.example>",
    category: "plain",
    html: null,
    text: crlf(cjkBody),
    expected: {
      body: lf(cjkBody),
      signature: null,
      quoted: false,
      links: ["https://billing.example.co.jp/invoices/2026-10"],
    },
  },
  {
    slug: "plain-rtl-hebrew-arabic",
    subject: "הזמנה 48213 / حجز 7731",
    from: "Yael Cohen <yael@example.com>",
    category: "plain",
    html: null,
    text: lf(rtlBody),
    expected: {
      body: lf(rtlBody),
      signature: null,
      quoted: false,
      links: ["https://example.com/support"],
    },
  },
  {
    slug: "plain-long-unbroken-tokens",
    subject: "Incident reference values",
    from: "Sasha Ivanova <sasha@security.example>",
    category: "plain",
    html: null,
    text: lf(unbrokenBody),
    expected: {
      body: lf(unbrokenBody),
      signature: null,
      quoted: false,
      links: [LONG_URL],
    },
  },
  {
    slug: "plain-forwarded-message",
    subject: "Fwd: Venue quote for the December offsite",
    from: "Charlie Lamb <charlie@example.com>",
    category: "plain",
    html: null,
    text: lf(forwardedBody),
    expected: {
      body: lf(forwardedBody),
      signature: null,
      quoted: false,
      links: ["https://venues.example/quotes/8841"],
    },
  },
  {
    slug: "plain-mailing-list-footer",
    subject: "Re: [parser-dev] rewrite status",
    from: "Ingrid Solberg via parser-dev <parser-dev@lists.example.org>",
    category: "plain",
    html: null,
    text: crlf(mailingListBody),
    expected: {
      body: lf(mailingListBody),
      signature: null,
      quoted: false,
      links: [
        "https://ci.example.org/builds/nightly",
        "https://lists.example.org/mailman/listinfo/parser-dev",
      ],
    },
  },
  {
    slug: "plain-one-liner",
    subject: "Re: lunch?",
    from: "Theo Marsh <theo@example.com>",
    category: "plain",
    html: null,
    text: "Sounds good!",
    expected: {
      body: "Sounds good!",
      signature: null,
      quoted: false,
      links: [],
    },
  },
];
