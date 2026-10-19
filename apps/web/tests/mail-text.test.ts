import { expect, test } from "bun:test";
import { parseAddressList, senderName } from "../src/mail/addresses";
import {
  dayRange,
  listTime,
  messageTime,
  typicalReply,
} from "../src/mail/mail-time";
import { splitMessageText } from "../src/mail/message-text";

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

test("splits the reply from quoted history", () => {
  expect(
    splitMessageText(
      "Works for me.\n\nDaniel\n\nOn Thu, Oct 16, 2026 at 10:02 AM Lena wrote:\n> 6 months?"
    )
  ).toEqual({
    paragraphs: ["Works for me.", "Daniel"],
    quoted: "On Thu, Oct 16, 2026 at 10:02 AM Lena wrote:\n> 6 months?",
  });
  expect(splitMessageText("> only quoted")).toEqual({
    paragraphs: ["> only quoted"],
    quoted: null,
  });
});

test("formats list and message times against today", () => {
  const now = new Date("2026-10-19T10:15:00Z");
  expect(listTime(new Date("2026-10-19T09:58:00Z"), now, UTC)).toBe("9:58");
  expect(listTime(new Date("2026-10-17T14:30:00Z"), now, UTC)).toBe("Oct 17");
  expect(messageTime(new Date("2026-10-19T09:12:00Z"), now, UTC)).toBe(
    "Today 9:12"
  );
  expect(
    dayRange(
      new Date("2026-10-10T11:00:00Z"),
      new Date("2026-10-14T17:00:00Z"),
      UTC
    )
  ).toBe("Oct 10 – 14");
});

test("a day range across months names both months", () => {
  expect(
    dayRange(
      new Date("2026-10-31T11:00:00Z"),
      new Date("2026-11-01T09:00:00Z"),
      UTC
    )
  ).toBe("Oct 31 – Nov 1");
});

test("describes typical reply habits", () => {
  expect(typicalReply(null)).toBeNull();
  expect(typicalReply(0.5)).toBe("usually replies within an hour");
  expect(typicalReply(4)).toBe("usually replies within 4 hours");
  expect(typicalReply(20)).toBe("usually replies within a day");
  expect(typicalReply(60)).toBe("usually replies within 3 days");
});
