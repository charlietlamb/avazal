import { describe, expect, test } from "bun:test";
import type { Contact, Thread } from "@avazal/schema/mail";
import { counterpart, firstName, pluralDays } from "@/mail/follow-up-waiting";

const self = { name: "Charlie Lamb", email: "c@avazal.com" } as Contact;
const tom = { name: "Tom Becker", email: "tom@x.com" } as Contact;
const thread = { participants: [tom, self] } as unknown as Thread;

describe("follow-up waiting", () => {
  test("pluralises days", () => {
    expect([pluralDays(1), pluralDays(3), pluralDays(0)]).toEqual([
      "1 day",
      "3 days",
      "0 days",
    ]);
  });

  test("finds the first non-self first name", () => {
    expect(firstName(counterpart(thread, self))).toBe("Tom");
    expect(firstName(undefined)).toBe("them");
  });
});
