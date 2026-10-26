import { describe, expect, test } from "bun:test";
import { MailTokens } from "@avazal/mail/mail-tokens";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import {
  GooglePeopleLive,
  PeopleConfig,
  PeopleProvider,
} from "../src/services/google-people";

const respond = (status: number, body: unknown) =>
  GooglePeopleLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(PeopleConfig, { apiUrl: "https://people.test" }),
        Layer.succeed(MailTokens, {
          accessToken: () => Effect.succeed(Redacted.make("token")),
          refreshAccessToken: () => Effect.succeed(Redacted.make("token")),
          refreshToken: () => Effect.succeed(Redacted.make("token")),
        }),
        Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) =>
            Effect.succeed(
              HttpClientResponse.fromWeb(
                request,
                new Response(JSON.stringify(body), { status })
              )
            )
          )
        )
      )
    )
  );

const failureFor = (status: number, body: unknown) =>
  Effect.runPromise(
    Effect.flatMap(PeopleProvider, (people) =>
      people.list("macc_x", "connections", Option.none(), Option.none())
    ).pipe(Effect.flip, Effect.provide(respond(status, body)))
  ).then((error) => error._tag);

describe("GooglePeople failures", () => {
  test("a quota 403 is rate limiting, not a revoked grant", async () => {
    expect(
      await failureFor(403, {
        error: {
          status: "PERMISSION_DENIED",
          details: [{ reason: "RATE_LIMIT_EXCEEDED" }],
        },
      })
    ).toBe("RateLimited");
  });

  test("a scope 403 is a revoked contacts grant", async () => {
    expect(
      await failureFor(403, {
        error: {
          status: "PERMISSION_DENIED",
          details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
        },
      })
    ).toBe("ContactsRevoked");
  });
});
