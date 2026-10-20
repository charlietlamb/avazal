import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const ROW_COUNT = 1500;
const LOG_LINE_COUNT = 5000;
const CELL_STYLE = "padding:4px 8px;border-bottom:1px solid #eee";

const ledgerRows = Array.from(
  { length: ROW_COUNT },
  (_, i) =>
    `<tr><td style="${CELL_STYLE}">Row ${i + 1}</td><td style="${CELL_STYLE}">Item reference ${String(i + 1).padStart(6, "0")} for the archived inventory export</td><td style="${CELL_STYLE};text-align:right">${((i + 1) * 3.17).toFixed(2)}</td><td style="${CELL_STYLE}">Warehouse ${(i % 12) + 1}, aisle ${(i % 40) + 1}, shelf ${(i % 9) + 1}</td></tr>\n`
).join("");

const ledgerText = Array.from(
  { length: ROW_COUNT },
  (_, i) =>
    `Row ${i + 1}  Item reference ${String(i + 1).padStart(6, "0")} for the archived inventory export  ${((i + 1) * 3.17).toFixed(2)}`
).join("\r\n");

const logLines = Array.from(
  { length: LOG_LINE_COUNT },
  (_, i) =>
    `Line ${i + 1}: worker ${(i % 8) + 1} finished batch ${Math.floor(i / 8) + 1} without errors`
);

export const EXTREME_EMAILS: readonly EmailFixture[] = [
  {
    slug: "extreme-empty-html-body",
    subject: "(no content)",
    from: "Nora Feld <nora.feld@mail.example>",
    category: "extreme",
    html: "<html><body></body></html>",
    text: "",
    expected: {
      surface: { light: "app", dark: "app" },
      present: [],
      folded: [],
      quoted: false,
      absent: ["<script"],
    },
  },
  {
    slug: "extreme-whitespace-only-html",
    subject: "Sent from my phone",
    from: "Iker Salazar <iker.salazar@mail.example>",
    category: "extreme",
    html: `<html><head></head><body><div>&nbsp;</div><div><br></div>\n<br>\n<br>&nbsp;&nbsp;&nbsp;<br />\n   \n<p>&nbsp;</p><div style="">  <br>  </div></body></html>`,
    text: "\r\n\r\n\r\n",
    expected: {
      surface: { light: "app", dark: "app" },
      present: [],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "extreme-empty-plain-body",
    subject: "(no subject)",
    from: "Wren Doyle <wren.doyle@mail.example>",
    category: "extreme",
    html: null,
    text: "",
    expected: { body: "", signature: null, quoted: false, links: [] },
  },
  {
    slug: "extreme-html-only-no-text-part",
    subject: "Booking confirmed: Saturday 14:00",
    from: "Cutters & Co <bookings@cuttersco.example>",
    category: "extreme",
    html: `<html><body><h2>Booking confirmed</h2><p>Hi Aisha, your appointment is confirmed for <b>Saturday at 14:00</b>.</p><ul><li>Service: Cut and finish</li><li>Stylist: Jonas</li></ul><p>Need to change it? <a href="https://cuttersco.example/booking/8841">Manage booking</a></p></body></html>`,
    text: [
      "Booking confirmed",
      "Hi Aisha, your appointment is confirmed for Saturday at 14:00.",
      "Service: Cut and finish",
      "Stylist: Jonas",
      "Need to change it? Manage booking",
    ].join("\n"),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Booking confirmed",
        "your appointment is confirmed for",
        "Service: Cut and finish",
        "Manage booking",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "extreme-text-only-no-html",
    subject: "Keys",
    from: "Yusuf Demir <yusuf.demir@mail.example>",
    category: "extreme",
    html: null,
    text: [
      "Spare keys are under the blue pot by the back door.",
      "Alarm code is on the fridge.",
      "",
      "-- ",
      "Yusuf",
    ].join("\r\n"),
    expected: {
      body: "Spare keys are under the blue pot by the back door.\nAlarm code is on the fridge.",
      signature: "Yusuf",
      quoted: false,
      links: [],
    },
  },
  {
    slug: "extreme-very-long-html-table",
    subject: "Full inventory export (1500 rows)",
    from: "Export Service <export@stockroom.example>",
    category: "extreme",
    html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Inventory export</title></head><body style="margin:0;padding:0;background-color:#f6f6f6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;background-color:#ffffff;font-family:Arial,sans-serif;font-size:13px"><tr><td colspan="4" style="padding:16px 8px;font-size:18px">Inventory export</td></tr>
${ledgerRows}<tr><td colspan="4" style="padding:16px 8px">End of export</td></tr></table></td></tr></table></body></html>`,
    text: `Inventory export\r\n${ledgerText}\r\nEnd of export`,
    expected: {
      surface: { light: "paper", dark: "paper" },
      present: [
        "Inventory export",
        "Row 1",
        "Row 750",
        "Row 1500",
        "End of export",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "extreme-very-long-plain-text",
    subject: "Batch worker log",
    from: "Batch Runner <runner@jobs.example>",
    category: "extreme",
    html: null,
    text: logLines.join("\r\n"),
    expected: {
      body: logLines.join("\n"),
      signature: null,
      quoted: false,
      links: [],
    },
  },
];
