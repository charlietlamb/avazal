import { describe, expect, test } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import { Effect, Ref, Schema } from "effect";
import {
  makeWrites,
  type WriteDeps,
} from "../../src/provider/writes/slack-writes";

const content: RichText = {
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "fixed" }] }],
};

const editWithout = (response: unknown) =>
  Effect.gen(function* () {
    const call: WriteDeps["call"] = (_method, _params, schema) =>
      Effect.map(
        Schema.decodeUnknown(schema)(response).pipe(Effect.orDie),
        (result) => ({ result, self: ExternalId.make("U0SELF") })
      );
    const writes = makeWrites({
      call,
      http: yield* HttpClient.HttpClient,
      titles: yield* Ref.make<ReadonlyMap<string, string>>(new Map()),
    });
    return yield* writes.edit(
      ExternalId.make("C1"),
      ExternalId.make("1.000001"),
      content
    );
  }).pipe(Effect.provide(FetchHttpClient.layer), Effect.runPromise);

const upserted = (changes: readonly ChatChange[]) =>
  changes.flatMap((change) =>
    change._tag === "MessageUpserted" ? [change.message] : []
  );

describe("edit without Slack's copy of the message", () => {
  test("builds the edited message locally from the sent content", async () => {
    const [message] = upserted(
      await editWithout({ channel: "C1", ts: "1.000001" })
    );
    expect(message?.id).toBe(ExternalId.make("1.000001"));
    expect(message?.author).toEqual({
      _tag: "Member",
      memberId: ExternalId.make("U0SELF"),
    });
    expect(message && plainText(message.content)).toBe("fixed");
    expect(message?.editedAt).not.toBeNull();
  });
});

describe("edit with Slack's copy of the message", () => {
  test("takes the id from the response because Slack's copy has no ts", async () => {
    const [message] = upserted(
      await editWithout({
        channel: "C1",
        ts: "1.000001",
        message: {
          type: "message",
          user: "U0SELF",
          text: "fixed",
          edited: { user: "U0SELF", ts: "2.000000" },
          blocks: [],
        },
      })
    );
    expect(message?.id).toBe(ExternalId.make("1.000001"));
    expect(message && plainText(message.content)).toBe("fixed");
    expect(message?.editedAt).not.toBeNull();
  });
});
