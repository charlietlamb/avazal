import { describe, expect, test } from "bun:test";
import { EMPTY_COMPOSE } from "@/mail/compose/compose-saver";
import { summarizeCompose } from "@/mail/compose/compose-summary";

describe("summarizeCompose", () => {
  test("names the recipients, subject and first body line", () => {
    expect(
      summarizeCompose({
        ...EMPTY_COMPOSE,
        to: ["Sam Patel <sam@avazal.com>", "lena@meridian.test"],
        subject: "Northwind partner call",
        body: "\n  Hey Sam, the partners want Wednesday.  \nThanks",
      })
    ).toEqual({
      to: "To Sam Patel +1",
      subject: "Northwind partner call",
      preview: "Hey Sam, the partners want Wednesday.",
    });
  });

  test("skips a greeting line in the preview", () => {
    expect(
      summarizeCompose({
        ...EMPTY_COMPOSE,
        to: ["Jordan Lee <jordan@lumenhealth.com>"],
        body: "Hi all,\n\nQuick update for October:",
      })
    ).toEqual({
      to: "To Jordan Lee",
      subject: "(no subject)",
      preview: "Quick update for October:",
    });
  });

  test("falls back when a fresh draft is still empty", () => {
    expect(
      summarizeCompose({ ...EMPTY_COMPOSE, subject: " ", body: "\n" })
    ).toEqual({ to: "No recipients", subject: "(no subject)", preview: "" });
  });
});
