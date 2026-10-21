import { describe, expect, test } from "bun:test";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { ProviderUnavailable } from "@avazal/mail/errors";
import { MailboxNeedsReconnect } from "@avazal/mail/outbox-domain";
import { Duration, Effect } from "effect";
import { composeSendFailure } from "../src/routes/mail/compose-errors";
import { replyFailure } from "../src/routes/mail/draft-errors";

const failureOf = (effect: Effect.Effect<never, { readonly _tag: string }>) =>
  Effect.runSync(
    Effect.flip(effect).pipe(
      Effect.map((error) => [
        error._tag,
        "message" in error ? error.message : null,
      ])
    )
  );

describe("send error mappers", () => {
  test("provider failures on send become typed transport errors, never defects", () => {
    expect(
      [
        new AuthRevoked(),
        new MailboxNeedsReconnect(),
        new RateLimited({ retryAfter: Duration.millis(1500) }),
        new Transient({ reason: "socket hang up" }),
        new ProviderUnavailable({ provider: "gmail" }),
      ].map((error) => failureOf(composeSendFailure(error)))
    ).toEqual([
      ["ReconnectRequired", "Gmail needs reconnecting"],
      ["ReconnectRequired", "Gmail needs reconnecting"],
      ["RateLimited", "Gmail is rate limiting requests"],
      ["ServerUnreachable", "Gmail is not reachable right now"],
      ["ServerUnreachable", "Gmail is not reachable right now"],
    ]);
    expect(
      Effect.runSync(
        Effect.flip(
          composeSendFailure(
            new RateLimited({ retryAfter: Duration.millis(1500) })
          )
        )
      )
    ).toMatchObject({ retryAfterSeconds: 2 });
  });

  test("reply failures map the same way", () => {
    expect(failureOf(replyFailure(new AuthRevoked()))).toEqual([
      "ReconnectRequired",
      "Gmail needs reconnecting",
    ]);
  });
});
