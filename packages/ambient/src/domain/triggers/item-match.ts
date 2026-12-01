import { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  type ItemList,
  itemListKey,
  type MatchedItem,
} from "@avazal/schema/ambient/triggers/item-list";
import { itemId } from "@avazal/schema/public/ids";
import { titleShare } from "@avazal/schema/refs/title-match";
import { Array as Arr, Option, Order } from "effect";
import { explicitReferences } from "../links/explicit";
import { messageObject } from "../links/message-object";

export interface OpenItem extends ItemList {
  readonly itemId: string;
  readonly title: string;
}

export interface ItemMessage {
  readonly message: MessageRef;
  readonly text: string;
  readonly urls: readonly string[];
}

interface Scored {
  readonly item: OpenItem;
  readonly p: Probability;
}

const SURE = Probability.make(1);

const refKeyOf = (fileId: string, item: string) => `${fileId}/${item}`;

const linkedItems = (message: ItemMessage) =>
  new Set(
    explicitReferences({
      self: messageObject(message.message),
      teams: null,
      text: message.text,
      urls: message.urls,
    }).flatMap(({ to }) =>
      to._tag === "ChatList" && to.item !== null
        ? [refKeyOf(to.fileId, to.item)]
        : []
    )
  );

const strongest = Order.combine(
  Order.mapInput(Order.reverse(Order.number), ({ p }: Scored) => p),
  Order.mapInput(
    Order.reverse(Order.number),
    ({ item }: Scored) => item.title.length
  )
);

export const matchedItem = (
  items: readonly OpenItem[],
  message: ItemMessage
): MatchedItem | undefined => {
  const linked = linkedItems(message);
  const scored = items
    .map(
      (item): Scored => ({
        item,
        p: linked.has(refKeyOf(item.listId, item.itemId))
          ? SURE
          : Probability.make(titleShare(item.title, message.text)),
      })
    )
    .filter(({ p }) => p > 0);
  return Option.getOrUndefined(
    Option.map(Arr.head(Arr.sort(scored, strongest)), ({ item, p }) => ({
      id: itemId(item.conversationId, item.listId, item.itemId),
      list: itemListKey(item),
      title: item.title,
      p,
    }))
  );
};
