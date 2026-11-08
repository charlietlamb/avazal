import { describe, expect, test } from "bun:test";
import { failureLine } from "./delivery-failure-copy";

describe("failureLine", () => {
  test("names the recipient, the plain reason and the code", () => {
    expect(
      failureLine({
        recipient: "maya@contoso.example",
        statusCode: "5.7.515",
        class: "policy",
        receiver: "contoso.example",
        summary:
          "Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements",
        reportedAt: new Date(0),
      })
    ).toBe(
      "Not delivered to maya@contoso.example. Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements (5.7.515)."
    );
  });
});
