import { describe, expect, test } from "bun:test";
import { ChangeRequestId } from "@avazal/schema/change-requests";
import { retryAfterSeconds } from "../src/change-requests/routine-client";
import { routinePayload } from "../src/change-requests/routine-payload";

const id = ChangeRequestId.make("creq_0123456789abcdefghjk");

describe("routinePayload", () => {
  test("names the request, branch and requester above the request", () => {
    expect(
      routinePayload({
        id,
        requester: { name: "Maya Chen", email: "maya@northwind.test" },
        prompt: "Rename Later to Saved",
      })
    ).toBe(
      [
        "Change request: creq_0123456789abcdefghjk",
        "Branch: claude/cr-creq_0123456789abcdefghjk",
        "Requested by: Maya Chen <maya@northwind.test>",
        "",
        "Request:",
        "Rename Later to Saved",
      ].join("\n")
    );
  });

  test("falls back to the email when the requester has no name", () => {
    expect(
      routinePayload({
        id,
        requester: { name: "  ", email: "maya@northwind.test" },
        prompt: "Rename Later to Saved",
      })
    ).toContain("Requested by: maya@northwind.test\n");
  });
});

describe("retryAfterSeconds", () => {
  test("reads whole and fractional seconds", () => {
    expect(retryAfterSeconds("120")).toBe(120);
    expect(retryAfterSeconds("1.2")).toBe(2);
  });

  test("defaults to a minute when the header is missing or unreadable", () => {
    expect(retryAfterSeconds(undefined)).toBe(60);
    expect(retryAfterSeconds("Wed, 21 Oct 2026 07:28:00 GMT")).toBe(60);
    expect(retryAfterSeconds("0")).toBe(60);
  });
});
