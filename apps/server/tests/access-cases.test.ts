import { describe, expect, test } from "bun:test";
import { NotVisible } from "@avazal/access/domain/errors";
import { NotPermitted } from "@avazal/schema/access/errors";
import {
  AuthRevoked,
  ProviderNotVisible,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Duration, Effect } from "effect";
import { accessCases } from "../src/http/access-cases";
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

  test("no provider failure shares a tag with an access denial, so none can become a 404 or 403", () => {
    const providerTags = [
      new RateLimited({ retryAfter: Duration.zero }),
      new AuthRevoked(),
      new Transient({ reason: "" }),
      new ProviderNotVisible({ reason: "" }),
    ].map((error) => error._tag);
    expect(providerTags.filter((tag) => tag in accessCases)).toEqual([]);
  });
});
