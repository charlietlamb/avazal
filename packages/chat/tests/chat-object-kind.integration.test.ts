import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { ConversationId } from "@avazal/schema/chat-ids";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { ChatProviders, makeChatProviders } from "../src/ports/chat-provider";
import { makeChatObjectKind } from "../src/repositories/chat-object-kind";
import {
  ChatTestLive,
  conversation,
  joined,
  setUpWorkspace,
  x,
} from "./chat-fixtures";

const live = Layer.succeed(ChatProviders, makeChatProviders([])).pipe(
  Layer.provideMerge(ChatTestLive)
);

it.effect(
  "chat object kind finds joined conversations by title and resolves them to summaries",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const kind = yield* makeChatObjectKind;
      const seeded = yield* setUpWorkspace("object-kind");
      const launch = x("C0LAUNCH");
      const hidden = x("C0HIDDEN");
      yield* seeded.apply([
        conversation(launch, { name: "launch-plan" }),
        conversation(hidden, { name: "launch-hidden" }),
        joined(launch),
      ]);
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.externalId, launch))
      );
      if (row === undefined) {
        return yield* Effect.dieMessage("Missing conversation");
      }
      const id = Schema.decodeUnknownSync(ConversationId)(row.id);

      const found = yield* kind.search(seeded.owner, "launch", 10);
      const resolved = yield* kind.resolve(seeded.owner, [
        { _tag: "ChatRef", conversation: launch, message: null, thread: null },
      ]);

      expect(found).toEqual([id]);
      expect([...resolved.values()]).toEqual([
        {
          _tag: "Conversation",
          id,
          url: objectUrl(id, null),
          title: "launch-plan",
          kind: "channel",
          workspaceId: seeded.workspaceId,
          message: null,
          thread: null,
        },
      ]);
    }).pipe(Effect.provide(live))
);
