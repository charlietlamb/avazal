import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { MailAccountId } from "@avazal/mail/account";
import { MailProvider } from "@avazal/mail/mail-provider";
import { MailTokens } from "@avazal/mail/mail-tokens";
import { FetchHttpClient } from "@effect/platform";
import { Console, Duration, Effect, Layer, Redacted } from "effect";
import { GmailConfig } from "../../src/config";
import { GmailProviderLive } from "../../src/gmail-provider";
import { GmailQuota, GmailQuotaLive } from "../../src/quota";

const BUDGET_UNITS = 1000;
const SAMPLE = 50;

const FakeBackedLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const token = yield* Effect.promise(async () => {
      const response = await fetch(fake.tokenUrl, {
        method: "POST",
        body: new URLSearchParams({ grant_type: "authorization_code" }),
      });
      return ((await response.json()) as { access_token: string }).access_token;
    });
    return Layer.mergeAll(
      Layer.succeed(GmailConfig, {
        gmailApiUrl: fake.baseUrl,
        revokeUrl: fake.revokeUrl,
        pubsubTopic: "projects/perf/topics/gmail",
        requestTimeout: Duration.seconds(30),
      }),
      Layer.succeed(MailTokens, {
        accessToken: () => Effect.succeed(Redacted.make(token)),
        refreshAccessToken: () => Effect.succeed(Redacted.make(token)),
        refreshToken: () => Effect.succeed(Redacted.make(token)),
      })
    );
  })
);

const measure = Effect.gen(function* () {
  const fake = yield* GmailFake;
  for (let index = 0; index < SAMPLE + 10; index += 1) {
    yield* fake.deliver({
      from: `sender${index}@example.com`,
      subject: `Message ${index}`,
      text: "body",
      internalDate: index * 1000,
    });
  }
  const mailbox = (yield* MailProvider).mailbox(
    MailAccountId.make("macc_perf"),
    "backfill"
  );
  const page = yield* mailbox.listPage({ pageSize: SAMPLE });
  const headers = yield* mailbox.fetchMessages(page.providerMessageIds);
  const units = yield* (yield* GmailQuota).spent;
  const recordedApiCalls = (yield* fake.requests()).filter(
    (request) => request.path !== "/token"
  ).length;
  yield* Console.log(
    `headers=${headers.length} quotaUnits=${units} budget=${BUDGET_UNITS} recordedApiCalls=${recordedApiCalls} ${units <= BUDGET_UNITS ? "PASS" : "FAIL"}`
  );
  if (headers.length !== SAMPLE || units > BUDGET_UNITS) {
    return yield* Effect.die("quota budget exceeded");
  }
});

Effect.runPromise(
  measure.pipe(
    Effect.provide(
      GmailProviderLive.pipe(
        Layer.provideMerge(GmailQuotaLive),
        Layer.provideMerge(FakeBackedLive),
        Layer.provideMerge(FetchHttpClient.layer),
        Layer.provideMerge(GmailFakeLive)
      )
    ),
    Effect.scoped
  )
);
