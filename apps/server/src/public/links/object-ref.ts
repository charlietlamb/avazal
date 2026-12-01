import { EffectRejected } from "@avazal/schema/ambient/effects";
import { parseTarget, type Target } from "@avazal/schema/public/ids";
import { isObjectId } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { Effect, Option } from "effect";

const avazal = (id: string): Option.Option<ObjectRef> =>
  isObjectId(id)
    ? Option.some({ _tag: "Avazal", id, message: null, thread: null })
    : Option.none();

const refOf = (target: Target): Option.Option<ObjectRef> => {
  switch (target._tag) {
    case "Conversation":
      return Option.some({
        _tag: "ChatRef",
        conversation: target.conversationId,
        message: null,
        thread: null,
      });
    case "ChatMessage":
      return Option.some({
        _tag: "ChatRef",
        conversation: target.conversationId,
        message: target.messageId,
        thread: null,
      });
    case "ListItem":
      return Option.some({
        _tag: "ChatList",
        fileId: target.fileId,
        item: target.itemId,
      });
    case "Prefixed":
      return avazal(target.id);
    default:
      return Option.none();
  }
};

/* The thing an id or a link names, as the ambient link store knows it. */
export const objectRefOf = (id: string) =>
  Option.orElse(Option.flatMap(parseTarget(id), refOf), () =>
    Option.fromNullable(parseRef(id))
  ).pipe(
    Effect.mapError(
      () =>
        new EffectRejected({
          message: `${id} can't be linked. Link a conversation, message, email thread, Slack List task, document, event or run by id, or a Linear issue, Slack, Gmail or Google link.`,
        })
    )
  );
