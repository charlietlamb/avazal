import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { automatedRule } from "../../src/domain/rules";
import { factsWith, personFacts } from "../facts/facts-fixture";

const ruleFor = (changes: Parameters<typeof factsWith>[0]) =>
  Option.getOrNull(automatedRule(factsWith(changes)));

const withHeader = (name: string, value: string) => ({
  headers: { ...personFacts.headers, [name]: value },
});

describe("automatedRule", () => {
  test("a person's email hits no rule", () => {
    expect(Option.getOrNull(automatedRule(personFacts))).toBeNull();
  });

  test("Gmail automated categories are rule hits, personal is not", () => {
    expect(ruleFor({ gmailLabels: ["INBOX", "CATEGORY_PROMOTIONS"] })).toBe(
      "gmail_category"
    );
    expect(ruleFor({ gmailLabels: ["CATEGORY_SOCIAL"] })).toBe(
      "gmail_category"
    );
    expect(ruleFor({ gmailLabels: ["CATEGORY_UPDATES"] })).toBe(
      "gmail_category"
    );
    expect(ruleFor({ gmailLabels: ["CATEGORY_FORUMS"] })).toBe(
      "gmail_category"
    );
    expect(ruleFor({ gmailLabels: ["INBOX", "CATEGORY_PERSONAL"] })).toBeNull();
  });

  test("list headers mark mail automated", () => {
    expect(
      ruleFor(withHeader("list-unsubscribe", "<mailto:u@news.example>"))
    ).toBe("list_unsubscribe");
    expect(ruleFor(withHeader("list-id", "<team.lists.example>"))).toBe(
      "list_id"
    );
  });

  test("bulk precedence matches bulk, list, and junk only", () => {
    expect(ruleFor(withHeader("precedence", "Bulk"))).toBe("bulk_precedence");
    expect(ruleFor(withHeader("precedence", "list"))).toBe("bulk_precedence");
    expect(ruleFor(withHeader("precedence", "junk"))).toBe("bulk_precedence");
    expect(ruleFor(withHeader("precedence", "first-class"))).toBeNull();
  });

  test("auto-submitted matches anything but no", () => {
    expect(ruleFor(withHeader("auto-submitted", "auto-generated"))).toBe(
      "auto_submitted"
    );
    expect(ruleFor(withHeader("auto-submitted", "no"))).toBeNull();
  });

  test("auto response suppression and mailing service headers", () => {
    expect(ruleFor(withHeader("x-auto-response-suppress", "All"))).toBe(
      "auto_response_suppress"
    );
    expect(ruleFor(withHeader("feedback-id", "1:2:stripe"))).toBe(
      "mailing_service"
    );
    expect(ruleFor(withHeader("x-ses-outgoing", "2026.10.18"))).toBe(
      "mailing_service"
    );
    expect(ruleFor(withHeader("x-mailgun-sid", "abc"))).toBe("mailing_service");
    expect(ruleFor(withHeader("x-sg-eid", "abc"))).toBe("mailing_service");
    expect(ruleFor(withHeader("x-mc-user", "abc"))).toBe("mailing_service");
    expect(ruleFor(withHeader("x-campaign", "fall"))).toBe("mailing_service");
  });

  test("no-reply senders are automated, ordinary local parts are not", () => {
    const from = (email: string) => ruleFor({ from: { email } });
    expect(from("noreply@stripe.com")).toBe("no_reply_sender");
    expect(from("no-reply@accounts.google.com")).toBe("no_reply_sender");
    expect(from("do-not-reply@bank.example")).toBe("no_reply_sender");
    expect(from("notifications@github.com")).toBe("no_reply_sender");
    expect(from("noah@startup.example")).toBeNull();
    expect(from("reply@startup.example")).toBeNull();
  });

  test("reply-to and threading headers are captured but are not rules", () => {
    expect(
      ruleFor({
        headers: {
          "reply-to": "maya@fund.example",
          "in-reply-to": "<a0@acme.test>",
          references: "<a0@acme.test>",
        },
      })
    ).toBeNull();
  });
});
