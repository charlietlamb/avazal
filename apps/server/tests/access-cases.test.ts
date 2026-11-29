import { describe, expect, test } from "bun:test";
import { NotVisible } from "@avazal/access/domain/errors";
import { NotPermitted } from "@avazal/schema/access/errors";
import { Effect } from "effect";
import { forwardFailure, replyFailure } from "../src/routes/mail/errors";

const statusOf = (failure: Effect.Effect<never, { readonly _tag: string }>) =>
  Effect.runSync(Effect.flip(failure))._tag;

describe("access cases", () => {
  test.each([
    ["reply", replyFailure],
    ["forward", forwardFailure],
  ] as const)("%s answers an unseen thread with the same 404 as a missing one and a refused action with 403", (_, failure) => {
    expect(statusOf(failure(new NotVisible({ kind: "MailThread" })))).toBe(
      "NotFound"
    );
    expect(statusOf(failure(new NotPermitted()))).toBe("Forbidden");
  });
});
