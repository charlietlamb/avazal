import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Transient } from "@avazal/schema/providers/errors";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Either, Ref, Schema } from "effect";
import {
  makeWrites,
  type WriteDeps,
} from "../src/provider/writes/slack-writes";
import type { Params } from "../src/transport/wire";

const entry = (id: string) => ({
  id,
  channel_id: "C1",
  post_at: 1_800_000_000,
  text: id,
});

const listing = (pages: readonly unknown[], failAt?: number) =>
  Effect.gen(function* () {
    const requests: Params[] = [];
    const call: WriteDeps["call"] = (_method, params, schema) =>
      Effect.gen(function* () {
        const index = requests.length;
        requests.push(params);
        if (index === failAt) {
          return yield* new Transient({ reason: "unreachable" });
        }
        const result = yield* Schema.decodeUnknown(schema)(pages[index]).pipe(
          Effect.orDie
        );
        return { result, self: ExternalId.make("U1") };
      });
    const writes = makeWrites({
      call,
      http: yield* HttpClient.HttpClient,
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
    });
    return { result: yield* Effect.either(writes.scheduled()), requests };
  }).pipe(Effect.provide(FetchHttpClient.layer), Effect.runPromise);

test("scheduled listing follows cursors and deduplicates overlapping pages", async () => {
  const { result, requests } = await listing([
    {
      scheduled_messages: [entry("Q1")],
      response_metadata: { next_cursor: "page2" },
    },
    { scheduled_messages: [entry("Q1"), entry("Q2")] },
  ]);
  expect(requests.map((request) => request.cursor)).toEqual([
    undefined,
    "page2",
  ]);
  expect(
    Either.isRight(result) && result.right.map((item) => String(item.id))
  ).toEqual(["Q1", "Q2"]);
});

test("failed later page never returns a misleading partial listing", async () => {
  const { result } = await listing(
    [
      {
        scheduled_messages: [entry("Q1")],
        response_metadata: { next_cursor: "page2" },
      },
    ],
    1
  );
  expect(Either.isLeft(result) && result.left._tag).toBe("Transient");
});

test("repeated pagination cursor fails instead of looping or claiming completeness", async () => {
  const page = {
    scheduled_messages: [entry("Q1")],
    response_metadata: { next_cursor: "same" },
  };
  const { result, requests } = await listing([page, page]);
  expect(requests).toHaveLength(2);
  expect(Either.isLeft(result) && result.left._tag).toBe("Transient");
});
