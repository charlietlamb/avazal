import { describe, expect, test } from "bun:test";
import { summarizeCompose } from "@/mail/compose-summary";
import { fixtureState } from "@/mail/fixtures";

const [northwind] = fixtureState().compose;

describe("summarizeCompose", () => {
  test("names the recipients, subject and first body line", () => {
    expect(northwind && summarizeCompose(northwind)).toEqual({
      to: "To: Sam Patel",
      subject: "Northwind partner call",
      preview:
        "Hey Sam, the Northwind partners want to meet Wednesday or Thursday afternoon. They have questions on the data pipeline, mainly retention and where data lives.",
    });
  });

  test("falls back when a fresh draft is still empty", () => {
    expect(
      northwind &&
        summarizeCompose({ ...northwind, to: [], subject: " ", body: "\n" })
    ).toEqual({ to: "No recipients", subject: "No subject", preview: "" });
  });
});
