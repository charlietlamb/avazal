import { expect } from "bun:test";
import { TOKEN_REFRESH_FAILED } from "@avazal/google-sync/domain/sync-resource";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import { MailTokens } from "@avazal/mail/services/mailboxes/mail-tokens";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { HttpClient } from "@effect/platform";
import { Duration, Effect, Fiber, Layer, TestClock } from "effect";
import { GmailConfig } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuotaLive } from "../src/transport/quota";

const ACCOUNT = MailAccountId.make("macc_token_retry");
const lookups = { count: 0 };

const failingLookup = () =>
  Effect.suspend(() => {
    lookups.count += 1;
    return Effect.fail(new Transient({ reason: TOKEN_REFRESH_FAILED }));
  });

const Harness = GmailProviderLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      GmailQuotaLive,
      Layer.succeed(GmailConfig, {
        gmailApiUrl: "https://gmail.test",
        pubsubTopic: "projects/test/topics/gmail",
        requestTimeout: Duration.seconds(5),
        revokeUrl: "https://oauth.test/revoke",
      }),
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make(() => Effect.die("no request expected"))
      ),
      Layer.succeed(MailTokens, {
        accessToken: failingLookup,
        refreshAccessToken: failingLookup,
        refreshToken: failingLookup,
      })
    )
  )
);

it.layer(Harness)("Gmail token refresh failures", (it) => {
  it.effect("are not retried, so each call records one failure", () =>
    Effect.gen(function* () {
      const provider = yield* MailProvider;
      const fiber = yield* Effect.fork(
        provider.mailbox(ACCOUNT, "realtime").profile()
      );
      yield* TestClock.adjust(Duration.minutes(1));
      const error = yield* Effect.flip(Fiber.join(fiber));

      expect(error).toMatchObject({ reason: TOKEN_REFRESH_FAILED });
      expect(lookups.count).toBe(1);
    })
  );
});
