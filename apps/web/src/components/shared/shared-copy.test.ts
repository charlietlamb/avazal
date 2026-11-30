import { describe, expect, it } from "bun:test";
import type { SharedCard } from "@avazal/schema/shared/api";
import { assertProperty } from "@avazal/testing/property/runs";
import { hostileText } from "@avazal/testing/property/strings";
import { FastCheck } from "effect";
import { cardCopy, messageLabel } from "@/components/shared/shared-copy";

const AUTUMN = { workspaceName: "Autumn", sharerName: "Charlie Lamb" };

describe("cardCopy", () => {
  it("SP-01: the sign-in card names the sharer and place, never the list", () => {
    expect(
      cardCopy({
        state: "sign_in",
        kind: "list",
        source: { _tag: "Channel", name: "support" },
        ...AUTUMN,
      })
    ).toEqual({
      title: "Sign in to open this list",
      body: "Charlie Lamb shared a todo list from #support at Autumn.",
    });
    expect(
      cardCopy({
        state: "sign_in",
        kind: "item",
        source: { _tag: "Private" },
        ...AUTUMN,
      })
    ).toEqual({
      title: "Sign in to open this item",
      body: "Charlie Lamb shared a todo from a private channel at Autumn.",
    });
  });

  it("SP-04: a member outside the private channel is told who to ask", () => {
    expect(cardCopy({ state: "denied", kind: "list", ...AUTUMN })).toEqual({
      title: "You're not in this channel",
      body: "This list lives in a private channel at Autumn. Ask Charlie Lamb to add you.",
    });
  });

  it("SP-04: the denied card offers to message the sharer by first name", () => {
    expect(messageLabel({ state: "denied", ...AUTUMN })).toBe(
      "Message Charlie"
    );
    expect(messageLabel({ state: "denied", sharerName: "  " })).toBe(
      "Message in Slack"
    );
    expect(messageLabel({ state: "denied" })).toBe("Message in Slack");
  });

  it("SP-05: another company's request names the sharer", () => {
    expect(cardCopy({ state: "request", kind: "list", ...AUTUMN }).body).toBe(
      "Charlie Lamb at Autumn shared this list with you."
    );
  });

  it("a canvas without a snapshot yet says it is being prepared", () => {
    expect(
      cardCopy({
        state: "pending",
        kind: "doc",
        source: { _tag: "Channel", name: "support" },
        ...AUTUMN,
      })
    ).toEqual({
      title: "This doc is being prepared",
      body: "Charlie Lamb shared a doc from #support at Autumn. Avazal is copying it from Slack, and it opens here as soon as it's ready.",
    });
  });

  it("SP-08: a deleted object says the link no longer works", () => {
    expect(cardCopy({ state: "gone", ...AUTUMN })).toEqual({
      title: "This link no longer works",
      body: "Ask Charlie Lamb for a new one.",
    });
    expect(cardCopy({ state: "gone" }).body).toBe(
      "Ask whoever shared it for a new one."
    );
  });

  it("never prints a missing field, whatever the card carries", () => {
    const card: FastCheck.Arbitrary<SharedCard> = FastCheck.record(
      {
        state: FastCheck.constantFrom<SharedCard["state"]>(
          "sign_in",
          "denied",
          "request",
          "gone"
        ),
        kind: FastCheck.constantFrom<"list" | "item">("list", "item"),
        sharerSlackUrl: hostileText(),
        workspaceName: hostileText(),
        sharerName: hostileText(),
        source: FastCheck.oneof(
          FastCheck.constant({ _tag: "Private" as const }),
          hostileText().map((name) => ({ _tag: "Channel" as const, name }))
        ),
      },
      { requiredKeys: ["state"] }
    );
    assertProperty(
      FastCheck.property(card, (shared) => {
        const { body, title } = cardCopy(shared);
        const given = JSON.stringify(shared);
        return (
          title.length > 0 &&
          (given.includes("undefined") ||
            !`${title} ${body}`.includes("undefined")) &&
          (shared.sharerName === undefined || body.includes(shared.sharerName))
        );
      })
    );
  });
});
