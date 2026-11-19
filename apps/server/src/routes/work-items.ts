import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { toExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat/chat-errors";
import { workItemsStore } from "./work-items-store";

export const WorkApiLive = HttpApiBuilder.group(AvazalApi, "work", (handlers) =>
  Effect.gen(function* () {
    const store = workItemsStore(yield* Database);
    const surfaces = yield* ChatSurfaces;
    return handlers.handle("setMergeRule", ({ path, payload }) =>
      Effect.gen(function* () {
        const member = yield* CurrentMember;
        const row = yield* store.find(member.organizationId, path.id);
        if (member.agent || row?.sourceProvider !== "slack") {
          return yield* new WriteNotFound();
        }
        const source = yield* surfaces.tasks(
          member,
          payload.conversationId,
          toExternalId(row.sourceListId)
        );
        if (
          source.sourceWorkspaceId !== row.sourceWorkspaceId ||
          !source.tasks.some((task) => task.id === row.sourceRowId)
        ) {
          return yield* new WriteNotFound();
        }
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
