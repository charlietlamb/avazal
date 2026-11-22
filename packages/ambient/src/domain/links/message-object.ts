import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";

export const messageObject = (
  message: MessageRef,
  thread: string | null = null
): ObjectRef => ({
  _tag: "Avazal",
  id: message.conversationId as ObjectId,
  message: message.id,
  thread,
});

export const messageOf = (ref: ObjectRef): MessageRef | null =>
  ref._tag === "Avazal" && ref.message !== null
    ? {
        source: ref.id.startsWith("mthr_") ? "mail" : "chat",
        conversationId: ref.id,
        id: ref.message,
      }
    : null;
