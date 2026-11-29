import { describe, expect, test } from "bun:test";
import { checkDraft } from "@avazal/ai/domain/drafts/check-draft";
import { Draft } from "@avazal/schema/mail/ai";
import { Either } from "effect";
import { DEMO_PRESETS } from "../src/dev/demo-presets";

const scripted = Object.entries(DEMO_PRESETS).flatMap(([name, { event }]) =>
  event._tag === "Email" && event.draft !== undefined
    ? [{ name, email: event, draft: event.draft }]
    : []
);

describe("demo presets", () => {
  test.each(scripted)("$name scripts a draft the draft checker accepts", ({
    email,
    draft,
  }) => {
    const verdict = checkDraft(Draft.make({ body: draft, gaps: [] }), {
      offeredTimes: [],
      ownerName: "Charlie Lamb",
      length: null,
      ownerStatements: [],
      signOff: null,
      signature: null,
      texts: [email.subject, email.text],
    });
    expect(Either.isRight(verdict) ? "accepted" : verdict.left.rule).toBe(
      "accepted"
    );
  });
});
