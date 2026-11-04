import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import {
  Duration,
  Effect,
  Fiber,
  Logger,
  Redacted,
  Schema,
  TestClock,
} from "effect";
import { authorizedClient, decodeGoogleJson } from "../src/services/google-api";

const token = () => Effect.succeed(Redacted.make("token"));

it.effect("a stalled Google request fails as Transient after the timeout", () =>
  Effect.gen(function* () {
    const client = authorizedClient(
      HttpClient.make(() => Effect.never),
      { accessToken: token, refreshAccessToken: token },
      "calendar",
      Duration.seconds(30)
    );
    const fiber = yield* Effect.fork(
      client("acct", HttpClientRequest.get("https://google.test/events"))
    );
    yield* TestClock.adjust(Duration.seconds(30));
    const error = yield* Effect.flip(Fiber.join(fiber));

    expect(error).toMatchObject({
      _tag: "Transient",
      reason: "calendar request timed out",
    });
  })
);

it.effect("an undecodable body logs the failing path, never the payload", () =>
  Effect.gen(function* () {
    const lines: string[] = [];
    const error = yield* decodeGoogleJson(
      Schema.Struct({ items: Schema.Array(Schema.String) }),
      JSON.stringify({ items: [{ subject: "canary-subject" }] }),
      "calendar response unreadable"
    ).pipe(
      Effect.flip,
      Effect.provide(
        Logger.replace(
          Logger.defaultLogger,
          Logger.map(Logger.logfmtLogger, (line) => {
            lines.push(line);
          })
        )
      )
    );

    expect(error).toMatchObject({
      _tag: "Transient",
      reason: "calendar response unreadable",
    });
    expect(lines.join("\n")).toContain("items.0");
    expect(lines.join("\n")).not.toContain("canary");
  })
);
