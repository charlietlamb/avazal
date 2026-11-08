import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Either, Ref } from "effect";
import {
  makeWrites,
  type WriteDeps,
} from "../../src/provider/writes/slack-writes";

const sentMessage = (raw: unknown) =>
  Effect.gen(function* () {
    const calls: string[] = [];
    const call: WriteDeps["call"] = (method) =>
      Effect.sync(() => {
        calls.push(method);
      }).pipe(Effect.zipRight(Effect.dieMessage("no Slack calls expected")));
    const writes = makeWrites({
      call,
      http: yield* HttpClient.HttpClient,
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
    });
    const result = yield* Effect.either(
      writes.sentMessage(ExternalId.make("C1"), raw)
    );
    return { result, calls };
  }).pipe(Effect.provide(FetchHttpClient.layer), Effect.runPromise);

describe("sentMessage", () => {
  test("Slack's own copy of a session-sent message becomes a stored message without calling Slack again", async () => {
    const { result, calls } = await sentMessage({
      type: "message",
      ts: "1793817904.503049",
      user: "U0SELF",
      client_msg_id: "0b7f2c1e-5d3a-4c8e-9f10-2a3b4c5d6e7f",
      text: "<@U0AUTUMN> ping",
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "user", user_id: "U0AUTUMN" },
                { type: "text", text: " ping" },
              ],
            },
          ],
        },
      ],
    });
    expect(calls).toEqual([]);
    const upserted = Either.isRight(result)
      ? result.right.changes.find((change) => change._tag === "MessageUpserted")
      : undefined;
    expect(Either.isRight(result) && result.right.messageId).toBe(
      ExternalId.make("1793817904.503049")
    );
    expect(
      upserted?._tag === "MessageUpserted" ? upserted.message.author : null
    ).toEqual({ _tag: "Member", memberId: ExternalId.make("U0SELF") });
  });

  test("anything that isn't a Slack message is refused", async () => {
    const { result } = await sentMessage({ hello: "world" });
    expect(Either.isLeft(result) && result.left._tag).toBe("Rejected");
  });
});
