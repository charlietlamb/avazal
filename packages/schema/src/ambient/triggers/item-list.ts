import { Option, Schema } from "effect";
import { Probability } from "../../ai/probability";
import type { ConversationId, ExternalId } from "../../chat/ids";
import { fileId, parseTarget } from "../../public/ids";
import { ItemMove } from "../../tasks/item-move";

export interface ItemList {
  readonly conversationId: ConversationId;
  readonly listId: ExternalId;
}

export const itemListKey = ({ conversationId, listId }: ItemList) =>
  fileId(conversationId, listId);

export const itemListOf = (key: string): Option.Option<ItemList> =>
  Option.flatMap(parseTarget(key), (target) =>
    target._tag === "ChatFile"
      ? Option.some({
          conversationId: target.conversationId,
          listId: target.fileId,
        })
      : Option.none()
  );

const ItemRef = {
  id: Schema.String,
  list: Schema.String,
  title: Schema.String,
};

export const ItemVerdict = Schema.Struct({
  ...ItemRef,
  about: Probability,
  move: ItemMove,
  moveP: Probability,
}).annotations({
  identifier: "ItemVerdict",
  description:
    "What the model judged a message says about one list item: how sure it is the message is about it, and the status move it implies.",
});
export type ItemVerdict = typeof ItemVerdict.Type;

export const MatchedItem = Schema.Struct({
  ...ItemRef,
  p: Probability,
  move: ItemMove,
  ask: Schema.optional(Schema.Literal(true)).annotations({
    description:
      "Set when the message could mean this item or another one just as well, so the run asks the owner before changing it.",
  }),
}).annotations({
  identifier: "MatchedItem",
  description:
    "A list item a message was about: its task id, list id, title, the status move the message implies, how sure the match is, and whether the owner is asked first.",
});
export type MatchedItem = typeof MatchedItem.Type;
