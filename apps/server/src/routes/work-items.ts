import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat/chat-errors";
import { readWorkItemSource } from "./work-item-source";
import { workItemsStore } from "./work-items-store";

export const WorkApiLive = HttpApiBuilder.group(AvazalApi, "work", (handlers) =>
  Effect.gen(function* () {
    const store = workItemsStore(yield* Database);
    const surfaces = yield* ChatSurfaces;
    return handlers.handle("setMergeRule", ({ path, payload }) =>
      Effect.gen(function* () {
        const member = yield* CurrentMember;
        yield* readWorkItemSource(
          store,
          surfaces,
          member,
          path.id,
          payload.conversationId
        );
        const rule = yield* store.setMergeRule(
          member.organizationId,
          path.id,
          member.userId,
          payload.enabled
        );
        return rule ?? (yield* new WriteNotFound());
      }).pipe(answered("WorkApi.setMergeRule"))
    );
  })
);
