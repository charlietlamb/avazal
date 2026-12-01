import { describe, expect, test } from "bun:test";
import { recipientLabel } from "@/mail/list/recipient-label";

describe("recipientLabel", () => {
  test("names one recipient, counts a second and lists a group", () => {
    expect([
      recipientLabel([]),
      recipientLabel(["Dana"]),
      recipientLabel(["Dana", "Priya"]),
      recipientLabel(["Dana", "Priya", "Jo"]),
    ]).toEqual([null, "Dana", "Dana +1", "Dana, Priya, Jo"]);
  });
});
