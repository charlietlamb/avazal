import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ScheduledSend } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { Effect, Ref } from "effect";
import type { SandboxState } from "./chat-sandbox-message";

interface SandboxPendingDeps {
  readonly nextMicros: Effect.Effect<number>;
  readonly state: Ref.Ref<SandboxState>;
}

export const makeSandboxPending = ({
  state,
  nextMicros,
}: SandboxPendingDeps): Pick<
  ChatSession,
  "schedule" | "scheduled" | "unschedule" | "upload"
> => ({
  schedule: (conversationId, request) =>
    Effect.gen(function* () {
      if (request.fileIds.length > 0) {
        return yield* new Rejected({ reason: "files cannot be scheduled" });
      }
      const entry: ScheduledSend = {
        id: ExternalId.make(`Q${yield* nextMicros}`),
        conversationId,
        threadRootId: request.threadRootId ?? null,
        sendAt: request.sendAt,
        content: request.content,
      };
      yield* Ref.update(state, (current) => ({
        ...current,
        scheduled: [...current.scheduled, entry],
      }));
      return entry;
    }),
  scheduled: () => Effect.map(Ref.get(state), (current) => current.scheduled),
  unschedule: (_conversationId, scheduledId) =>
    Ref.update(state, (current) => ({
      ...current,
      scheduled: current.scheduled.filter((entry) => entry.id !== scheduledId),
    })),
  upload: (request) =>
    Effect.gen(function* () {
      const id = ExternalId.make(`F${yield* nextMicros}`);
      const file: ChatFile = {
        id,
        name: request.name,
        title: request.title ?? request.name,
        mimeType: request.mimeType,
        fileType: request.name.split(".").at(-1) ?? null,
        mode: request.snippetType === undefined ? "hosted" : "snippet",
        size: request.bytes.byteLength,
        imageSize: null,
        access: "ok",
        deletedAt: null,
      };
      yield* Ref.update(state, (current) => ({
        ...current,
        files: new Map(current.files).set(id, file),
      }));
      return id;
    }),
});
