import { expect } from "bun:test";
import { TOKEN_REFRESH_FAILED } from "@avazal/google-sync/domain/sync-resource";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import { MailTokens } from "@avazal/mail/services/mailboxes/mail-tokens";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import {
  ConfigProvider,
  Duration,
  Effect,
  Fiber,
  Layer,
  Redacted,
  TestClock,
} from "effect";
import { GmailConfigLive } from "../src/config";
import { GmailProviderLive } from "../src/gmail-provider";
import { GmailQuotaLive } from "../src/transport/quota";

const ACCOUNT = MailAccountId.make("macc_token_retry");
const lookups = { count: 0 };

const failingLookup = () =>
  Effect.suspend(() => {
    lookups.count += 1;
    return Effect.fail(new Transient({ reason: TOKEN_REFRESH_FAILED }));
  });

const providerWith = (
  http: HttpClient.HttpClient,
  tokens: typeof MailTokens.Service
) =>
  GmailProviderLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        GmailQuotaLive,
        GmailConfigLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map()))
          )
        ),
        Layer.succeed(HttpClient.HttpClient, http),
        Layer.succeed(MailTokens, tokens)
      )
    )
  );

const Harness = providerWith(
  HttpClient.make(() => Effect.die("no request expected")),
  {
    pinnedAccessToken: failingLookup,
    accessToken: failingLookup,
    refreshAccessToken: failingLookup,
    refreshToken: failingLookup,
  }
);

const grant = {
  ref: { accountId: "provider", providerId: "gmail", userId: "owner" },
  pin: { rowId: "credential", version: "version" },
};

const unexpectedLookup = () => Effect.dieMessage("unpinned token lookup");
const unauthorizedProfile = providerWith(
  HttpClient.make((request) =>
    Effect.sync(() => {
      expect(request.headers.authorization).toBe("Bearer pinned");
      expect(new URL(request.url).pathname).toEndWith("/profile");
      return HttpClientResponse.fromWeb(
        request,
        new Response(null, { status: 401 })
      );
    })
  ),
  {
    pinnedAccessToken: (selected) =>
      Effect.sync(() => {
        expect(selected).toEqual(grant);
        return Redacted.make("pinned");
      }),
    accessToken: unexpectedLookup,
    refreshAccessToken: unexpectedLookup,
    refreshToken: unexpectedLookup,
  }
);

it.layer(unauthorizedProfile)("Pinned Gmail profile", (it) => {
  it.effect("does not fall back to a different credential on a 401", () =>
    Effect.gen(function* () {
      const provider = yield* MailProvider;
      const result = yield* Effect.flip(
        provider.mailbox(ACCOUNT, "realtime").profile(grant)
      );
      expect(result._tag).toBe("AuthRevoked");
    })
  );
});

it.layer(Harness)("Gmail without a push topic", (it) => {
  it.effect("refuses to register a watch without calling Google", () =>
    Effect.gen(function* () {
      const provider = yield* MailProvider;
      const error = yield* Effect.flip(
        provider.mailbox(ACCOUNT, "realtime").ensureWatch()
      );
      expect(error).toMatchObject({
        reason: "Gmail push topic is not configured",
      });
    })
  );

  it.effect("still makes profile calls without retrying token failures", () =>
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
