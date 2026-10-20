import iconv from "iconv-lite";

interface WirePart {
  readonly body?: { readonly attachmentId?: string; readonly data?: string };
  readonly filename?: string;
  readonly headers?: readonly {
    readonly name: string;
    readonly value: string;
  }[];
  readonly mimeType: string;
  readonly parts?: readonly WirePart[];
}

export interface BodyFixture {
  readonly expected: {
    readonly html: string | undefined;
    readonly text: string;
  };
  readonly name: string;
  readonly payload: WirePart;
}

const encoded = (bytes: Buffer) => bytes.toString("base64url");

const part = (
  mimeType: string,
  bytes: Buffer,
  contentType = `${mimeType}; charset="utf-8"`,
  transfer = "quoted-printable"
): WirePart => ({
  mimeType,
  headers: [
    { name: "Content-Type", value: contentType },
    { name: "Content-Transfer-Encoding", value: transfer },
  ],
  body: { data: encoded(bytes) },
});

const utf8 = (mimeType: string, text: string) =>
  part(mimeType, Buffer.from(text, "utf8"));

const charset = (mimeType: string, text: string, name: string) =>
  part(mimeType, iconv.encode(text, name), `${mimeType}; charset=${name}`);

const multipart = (
  subtype: string,
  ...parts: readonly WirePart[]
): WirePart => ({
  mimeType: `multipart/${subtype}`,
  headers: [
    {
      name: "Content-Type",
      value: `multipart/${subtype}; boundary="b_${subtype}"`,
    },
  ],
  parts,
});

const CP1252_PUNCTUATION = Buffer.from([
  0x93, 0x51, 0x75, 0x6f, 0x74, 0x65, 0x64, 0x94, 0x20, 0x96, 0x20, 0x69, 0x74,
  0x92, 0x73, 0x20, 0x80, 0x35, 0x30, 0x85, 0x20, 0x97, 0x20, 0x64, 0x6f, 0x6e,
  0x65,
]);
const CP1252_PUNCTUATION_TEXT = "“Quoted” – it’s €50… — done";

const LATIN1_HTML_BYTES = Buffer.from(
  '<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1252"></head><body><p>R\xe9union \xe0 Gen\xe8ve \x96 caf\xe9</p></body></html>',
  "latin1"
);

const LONG_ROWS = Array.from(
  { length: 2000 },
  (_, index) => `<tr><td>Row ${index + 1}</td><td>&euro;${index}.00</td></tr>`
).join("");

export const BODY_FIXTURES: readonly BodyFixture[] = [
  {
    name: "iso-8859-1 plain text with accents",
    payload: charset("text/plain", "Réunion à Genève, ça va?", "iso-8859-1"),
    expected: { html: undefined, text: "Réunion à Genève, ça va?" },
  },
  {
    name: "windows-1252 smart punctuation in a plain body",
    payload: part(
      "text/plain",
      CP1252_PUNCTUATION,
      "text/plain; charset=windows-1252"
    ),
    expected: { html: undefined, text: CP1252_PUNCTUATION_TEXT },
  },
  {
    name: "iso-8859-1 label carrying windows-1252 punctuation decodes as windows-1252",
    payload: part(
      "text/plain",
      CP1252_PUNCTUATION,
      'text/plain; charset="ISO-8859-1"'
    ),
    expected: { html: undefined, text: CP1252_PUNCTUATION_TEXT },
  },
  {
    name: "a charset parameter with spaces and capitals",
    payload: part(
      "text/plain",
      Buffer.from("Grüße aus Köln", "latin1"),
      "text/plain; format=fixed; CHARSET = ISO-8859-1"
    ),
    expected: { html: undefined, text: "Grüße aus Köln" },
  },
  {
    name: "iso-8859-15 euro sign",
    payload: charset("text/plain", "Prix: 20 € TTC", "iso-8859-15"),
    expected: { html: undefined, text: "Prix: 20 € TTC" },
  },
  {
    name: "koi8-r Cyrillic",
    payload: charset("text/plain", "Привет, мир", "koi8-r"),
    expected: { html: undefined, text: "Привет, мир" },
  },
  {
    name: "shift_jis Japanese",
    payload: charset("text/plain", "お世話になっております。", "shift_jis"),
    expected: { html: undefined, text: "お世話になっております。" },
  },
  {
    name: "iso-2022-jp Japanese",
    payload: part(
      "text/plain",
      Buffer.from([
        27, 36, 66, 50, 113, 53, 68, 36, 79, 76, 64, 70, 124, 36, 71, 36, 57,
        27, 40, 66,
      ]),
      'text/plain; charset="ISO-2022-JP"',
      "7bit"
    ),
    expected: { html: undefined, text: "会議は明日です" },
  },
  {
    name: "gb2312 Chinese",
    payload: charset("text/plain", "采购计划已更新", "gb2312"),
    expected: { html: undefined, text: "采购计划已更新" },
  },
  {
    name: "ks_c_5601-1987 Korean from Outlook",
    payload: charset("text/plain", "회의 일정 안내", "euc-kr"),
    expected: { html: undefined, text: "회의 일정 안내" },
  },
  {
    name: "big5 Traditional Chinese",
    payload: charset("text/plain", "會議紀錄", "big5"),
    expected: { html: undefined, text: "會議紀錄" },
  },
  {
    name: "an HTML part with no charset parameter uses its meta charset",
    payload: part("text/html", LATIN1_HTML_BYTES, "text/html"),
    expected: {
      html: '<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1252"></head><body><p>Réunion à Genève – café</p></body></html>',
      text: "Réunion à Genève – café",
    },
  },
  {
    name: "a part with no charset that is not valid UTF-8 falls back to windows-1252",
    payload: part(
      "text/plain",
      Buffer.from("Caf\xe9 cr\xe8me \x96 4\x80", "latin1"),
      "text/plain"
    ),
    expected: { html: undefined, text: "Café crème – 4€" },
  },
  {
    name: "a part with no charset that is valid UTF-8 stays UTF-8",
    payload: part(
      "text/plain",
      Buffer.from("Café ✓ 東京", "utf8"),
      "text/plain"
    ),
    expected: { html: undefined, text: "Café ✓ 東京" },
  },
  {
    name: "an unknown charset label falls back to UTF-8",
    payload: part(
      "text/plain",
      Buffer.from("Plain ✓", "utf8"),
      "text/plain; charset=x-unknown-8bit"
    ),
    expected: { html: undefined, text: "Plain ✓" },
  },
  {
    name: "a UTF-8 byte order mark is dropped",
    payload: part(
      "text/plain",
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("Hello")]),
      "text/plain; charset=utf-8"
    ),
    expected: { html: undefined, text: "Hello" },
  },
  {
    name: "alternative keeps the plain and the HTML part",
    payload: multipart(
      "alternative",
      utf8("text/plain", "Hi Sam,\r\n\r\nSee you at 3.\r\n"),
      utf8(
        "text/html",
        "<div>Hi Sam,</div><div><br></div><div>See you at 3.</div>"
      )
    ),
    expected: {
      html: "<div>Hi Sam,</div><div><br></div><div>See you at 3.</div>",
      text: "Hi Sam,\n\nSee you at 3.",
    },
  },
  {
    name: "alternative with a calendar part ignores the calendar",
    payload: multipart(
      "alternative",
      utf8("text/plain", "You are invited"),
      utf8("text/html", "<p>You are invited</p>"),
      utf8("text/calendar", "BEGIN:VCALENDAR\r\nEND:VCALENDAR")
    ),
    expected: { html: "<p>You are invited</p>", text: "You are invited" },
  },
  {
    name: "alternative whose HTML part is empty shows the plain part",
    payload: multipart(
      "alternative",
      utf8("text/plain", "The real content"),
      utf8("text/html", "  \r\n")
    ),
    expected: { html: undefined, text: "The real content" },
  },
  {
    name: "alternative whose HTML is only a related part",
    payload: multipart(
      "alternative",
      utf8("text/plain", "Logo below"),
      multipart("related", utf8("text/html", "<p>Logo below</p>"), {
        mimeType: "image/png",
        filename: "logo.png",
        headers: [
          { name: "Content-ID", value: "<logo@x>" },
          { name: "Content-Disposition", value: "inline" },
        ],
        body: { data: encoded(Buffer.from([0x89, 0x50])) },
      })
    ),
    expected: { html: "<p>Logo below</p>", text: "Logo below" },
  },
  {
    name: "mixed with an alternative body and attachments",
    payload: multipart(
      "mixed",
      multipart(
        "alternative",
        utf8("text/plain", "Report attached."),
        utf8("text/html", "<p>Report attached.</p>")
      ),
      {
        mimeType: "application/pdf",
        filename: "report.pdf",
        headers: [
          {
            name: "Content-Disposition",
            value: 'attachment; filename="report.pdf"',
          },
        ],
        body: { attachmentId: "att_1" },
      }
    ),
    expected: { html: "<p>Report attached.</p>", text: "Report attached." },
  },
  {
    name: "a signed message renders the signed body and drops the signature",
    payload: multipart(
      "signed",
      multipart(
        "alternative",
        utf8("text/plain", "Signed content"),
        utf8("text/html", "<p>Signed content</p>")
      ),
      {
        mimeType: "application/pkcs7-signature",
        filename: "smime.p7s",
        headers: [
          {
            name: "Content-Disposition",
            value: 'attachment; filename="smime.p7s"',
          },
        ],
        body: { attachmentId: "att_sig" },
      }
    ),
    expected: { html: "<p>Signed content</p>", text: "Signed content" },
  },
  {
    name: "a base64 HTML part with Windows line endings",
    payload: part(
      "text/html",
      Buffer.from("<p>One</p>\r\n<p>Two</p>\r\n", "utf8"),
      "text/html; charset=UTF-8",
      "base64"
    ),
    expected: { html: "<p>One</p>\r\n<p>Two</p>\r\n", text: "One\n\nTwo" },
  },
  {
    name: "old Mac CR-only line endings",
    payload: utf8("text/plain", "One\rTwo\r\rThree"),
    expected: { html: undefined, text: "One\nTwo\n\nThree" },
  },
  {
    name: "HTML-only text decodes Latin-1 named entities",
    payload: utf8(
      "text/html",
      "<p>R&eacute;union &agrave; Gen&egrave;ve &ndash; &Uuml;bersicht, &szlig;, &ntilde;, &copy; 2026, 10&deg;C, &frac12;&nbsp;price, &iquest;Qu&eacute;?</p>"
    ),
    expected: {
      html: "<p>R&eacute;union &agrave; Gen&egrave;ve &ndash; &Uuml;bersicht, &szlig;, &ntilde;, &copy; 2026, 10&deg;C, &frac12;&nbsp;price, &iquest;Qu&eacute;?</p>",
      text: "Réunion à Genève – Übersicht, ß, ñ, © 2026, 10°C, ½ price, ¿Qué?",
    },
  },
  {
    name: "HTML-only text maps windows-1252 numeric references like browsers do",
    payload: utf8(
      "text/html",
      "<p>&#147;Hello&#148; &#150; &#128;5 &#133;</p>"
    ),
    expected: {
      html: "<p>&#147;Hello&#148; &#150; &#128;5 &#133;</p>",
      text: "“Hello” – €5 …",
    },
  },
  {
    name: "Outlook Word HTML becomes clean text",
    payload: utf8(
      "text/html",
      `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><!--[if gte mso 9]><xml><o:OfficeDocumentSettings><o:AllowPNG/></o:OfficeDocumentSettings></xml><![endif]--><style><!--
p.MsoNormal{margin:0cm;font-size:11.0pt;font-family:"Calibri",sans-serif;}
--></style></head><body lang="EN-GB"><div class="WordSection1"><p class="MsoNormal">Hi Priya,<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Thanks for the update.<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Kind regards,<o:p></o:p></p><p class="MsoNormal">Tom<o:p></o:p></p></div></body></html>`
    ),
    expected: {
      html: `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><!--[if gte mso 9]><xml><o:OfficeDocumentSettings><o:AllowPNG/></o:OfficeDocumentSettings></xml><![endif]--><style><!--
p.MsoNormal{margin:0cm;font-size:11.0pt;font-family:"Calibri",sans-serif;}
--></style></head><body lang="EN-GB"><div class="WordSection1"><p class="MsoNormal">Hi Priya,<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Thanks for the update.<o:p></o:p></p><p class="MsoNormal"><o:p>&nbsp;</o:p></p><p class="MsoNormal">Kind regards,<o:p></o:p></p><p class="MsoNormal">Tom<o:p></o:p></p></div></body></html>`,
      text: "Hi Priya,\n\nThanks for the update.\n\nKind regards,\nTom",
    },
  },
  {
    name: "a hidden preheader does not lead the derived text",
    payload: utf8(
      "text/html",
      '<body><span style="display:none;max-height:0;overflow:hidden">Preview text you should not see</span><table><tr><td><h1>Weekly digest</h1><p>Three updates this week.</p></td></tr></table></body>'
    ),
    expected: {
      html: '<body><span style="display:none;max-height:0;overflow:hidden">Preview text you should not see</span><table><tr><td><h1>Weekly digest</h1><p>Three updates this week.</p></td></tr></table></body>',
      text: "Weekly digest\n\nThree updates this week.",
    },
  },
  {
    name: "a very long HTML-only message",
    payload: utf8("text/html", `<table>${LONG_ROWS}</table>`),
    expected: {
      html: `<table>${LONG_ROWS}</table>`,
      text: Array.from(
        { length: 2000 },
        (_, index) => `Row ${index + 1} €${index}.00`
      ).join("\n"),
    },
  },
];
