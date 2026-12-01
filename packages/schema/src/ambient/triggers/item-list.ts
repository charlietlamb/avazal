import { Option, Schema } from "effect";
import { Probability } from "../../ai/probability";
import type { ConversationId, ExternalId } from "../../chat/ids";
import { fileId, parseTarget } from "../../public/ids";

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

export const MatchedItem = Schema.Struct({
  id: Schema.String,
  list: Schema.String,
  title: Schema.String,
  p: Probability,
}).annotations({
  identifier: "MatchedItem",
  description:
    "The open list item a message was about: its task id, list id, title and how sure the match is.",
});
export type MatchedItem = typeof MatchedItem.Type;
