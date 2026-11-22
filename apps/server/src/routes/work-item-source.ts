import type { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { type ConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Effect } from "effect";
import type { workItemsStore } from "./work-items-store";

export const readWorkItemSource = (
  store: ReturnType<typeof workItemsStore>,
  surfaces: typeof ChatSurfaces.Service,
  member: Member,
  id: WorkItemId,
  conversationId: ConversationId
) =>
  Effect.gen(function* () {
    const row = yield* store.find(member.organizationId, id);
    if (member.agent || row?.sourceProvider !== "slack") {
      return yield* new WriteNotFound();
    }
    const source = yield* surfaces.tasks(
      member,
      conversationId,
      toExternalId(row.sourceListId),
      { recent: true }
    );
    const task = source.tasks.find(
      (candidate) => candidate.id === row.sourceRowId
    );
    if (source.sourceWorkspaceId !== row.sourceWorkspaceId || !task) {
      return yield* new WriteNotFound();
    }
    return { row, source, task };
  }).pipe(Effect.withSpan("WorkItemSource.read"));
