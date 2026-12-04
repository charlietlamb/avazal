import { describe, expect, test } from "bun:test";
import {
  PubSubSigner,
  PubSubSignerLive,
} from "@avazal/testing/aws/pubsub-signer";
import { ConfigProvider, Effect, Layer } from "effect";
import {
  PushVerifier,
  PushVerifierLive,
} from "../../src/adapters/push-verifier";

const INVOKER = "gmail-push-invoker@avazal-prod.iam.gserviceaccount.com";
const CURRENT = "https://api.avazal.com/webhooks/gmail";
const WORKSPACE = "https://api.work.avazal.com/webhooks/gmail";
const FOREIGN = "https://api.example.com/webhooks/gmail";

const verdicts = (settings: Record<string, string>, audiences: string[]) =>
  Effect.gen(function* () {
    const signer = yield* PubSubSigner;
    const verifier = yield* Effect.provide(
      PushVerifier,
      PushVerifierLive.pipe(
        Layer.provide(
          Layer.setConfigProvider(
            ConfigProvider.fromMap(
              new Map(
                Object.entries({
                  GMAIL_PUSH_JWKS_URL: signer.jwksUrl,
                  ...settings,
                })
              )
            )
          )
        )
      )
    );
    return yield* Effect.forEach(audiences, (audience) =>
      signer.sign({ audience, email: INVOKER }).pipe(
        Effect.flatMap((token) => verifier.verify(`Bearer ${token}`)),
        Effect.as("accepted"),
        Effect.catchAll(() => Effect.succeed("rejected"))
      )
    );
  }).pipe(Effect.provide(PubSubSignerLive), Effect.scoped, Effect.runPromise);

describe("push verifier audiences", () => {
  test("accepts the webhook on every Workspace API origin and nothing else by default", async () => {
    expect(await verdicts({}, [CURRENT, WORKSPACE, FOREIGN])).toEqual([
      "accepted",
      "accepted",
      "rejected",
    ]);
  });

  test("an explicit audience list replaces the defaults", async () => {
    expect(
      await verdicts({ GMAIL_PUSH_AUDIENCE: `${FOREIGN}, ${WORKSPACE}` }, [
        CURRENT,
        WORKSPACE,
        FOREIGN,
      ])
    ).toEqual(["rejected", "accepted", "accepted"]);
  });
});
