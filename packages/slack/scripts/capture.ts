import { mkdir } from "node:fs/promises";
import { Effect, Schema } from "effect";
import { MessagePage } from "../src/schemas/responses";
import { SlackWire } from "../src/transport/wire";
import { botCaller, SANDBOX_CHANNELS, SandboxWire } from "./sandbox";

const Raw = Schema.Unknown;
const SECRET_KEYS = new Set(["token", "access_token", "email", "phone"]);

const scrub = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(scrub);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        SECRET_KEYS.has(key) ? "scrubbed" : scrub(inner),
      ])
    );
  }
  return value;
};

const capture = Effect.gen(function* () {
  const wire = yield* SlackWire;
  const caller = yield* botCaller;
  const directory = new URL("../../fakes/fixtures/slack/", import.meta.url);
  yield* Effect.promise(() => mkdir(directory, { recursive: true }));
  for (const channel of SANDBOX_CHANNELS) {
    const history = yield* wire.call(
      "conversations.history",
      { channel, limit: 15, include_all_metadata: true },
      Raw,
      caller
    );
    yield* Schema.decodeUnknown(MessagePage)(history);
    const file = new URL(`${channel}.history.json`, directory);
    yield* Effect.promise(() =>
      Bun.write(file, `${JSON.stringify(scrub(history), null, 2)}\n`)
    );
    console.log(`wrote ${file.pathname}`);
  }
});

await Effect.runPromise(capture.pipe(Effect.provide(SandboxWire)));
