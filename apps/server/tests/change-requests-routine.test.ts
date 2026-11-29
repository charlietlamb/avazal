import { describe, expect, test } from "bun:test";
import { ChangeRequestId } from "@avazal/schema/change-requests";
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
