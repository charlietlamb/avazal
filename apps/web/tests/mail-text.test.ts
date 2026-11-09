import { expect, test } from "bun:test";
import {
  formatAddress,
  parseAddressList,
  senderName,
} from "../src/mail/compose/recipients/addresses";
import { listTime, messageTime, typicalReply } from "../src/mail/mail-time";

const UTC = "UTC";

test("parses quoted display names and bare addresses in one list", () => {
  expect(
    parseAddressList('"Ortiz, Daniel" <Daniel@HarborPM.com>, sam@avazal.com')
  ).toEqual([
    { name: "Ortiz, Daniel", email: "daniel@harborpm.com" },
    { name: "sam", email: "sam@avazal.com" },
  ]);
  expect(senderName("", "billing@stripe.com")).toBe("billing");
});

test("keeps the casing of sender display names", () => {
  expect(senderName("Alexander Belanger", "alex@hatchet.run")).toBe(
    "Alexander Belanger"
  );
  expect(senderName("Sentry <noreply@sentry.io>", "noreply@sentry.io")).toBe(
    "Sentry"
  );
  expect(senderName("billing@stripe.com", "billing@stripe.com")).toBe(
    "billing"
  );
});

test("formats addresses, quoting names that need it", () => {
  expect(
    [
      { name: "", email: "sam@avazal.com" },
      { name: "sam", email: "sam@avazal.com" },
      { name: "Sam Lee", email: "sam@avazal.com" },
      { name: "Ortiz, Daniel", email: "daniel@harborpm.com" },
      { name: 'Dan "DJ" Ortiz', email: "daniel@harborpm.com" },
      { name: "a@b", email: "c@d.com" },
      { name: "Lee (Ops)", email: "lee@avazal.com" },
    ].map(formatAddress)
  ).toEqual([
    "sam@avazal.com",
    "sam@avazal.com",
    "Sam Lee <sam@avazal.com>",
    '"Ortiz, Daniel" <daniel@harborpm.com>',
    `"Dan 'DJ' Ortiz" <daniel@harborpm.com>`,
    '"a@b" <c@d.com>',
    '"Lee (Ops)" <lee@avazal.com>',
  ]);
});

test("formats list and message times against today", () => {
  const now = new Date("2026-10-19T10:15:00Z");
  expect(listTime(new Date("2026-10-19T09:58:00Z"), now, UTC)).toBe("9:58");
  expect(listTime(new Date("2026-10-17T14:30:00Z"), now, UTC)).toBe("Oct 17");
  expect(messageTime(new Date("2026-10-19T09:12:00Z"), now, UTC)).toBe(
    "Today 9:12"
  );
});

test("describes typical reply habits", () => {
  expect(typicalReply(null)).toBeNull();
  expect(typicalReply(0.5)).toBe("usually replies within an hour");
  expect(typicalReply(4)).toBe("usually replies within 4 hours");
  expect(typicalReply(20)).toBe("usually replies within a day");
  expect(typicalReply(60)).toBe("usually replies within 3 days");
});
