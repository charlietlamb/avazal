import { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  type ItemList,
  type ItemVerdict,
  itemListKey,
  itemListOf,
  type MatchedItem,
} from "@avazal/schema/ambient/triggers/item-list";
import {
  itemListsOf,
  type Trigger,
  updatesItem,
} from "@avazal/schema/ambient/triggers/trigger";
import { itemId } from "@avazal/schema/public/ids";
import { titleShare } from "@avazal/schema/refs/title-match";
import { Array as Arr, Option, Order } from "effect";
import { explicitReferences } from "../links/explicit";
import { messageObject } from "../links/message-object";

export interface ListItem extends ItemList {
  readonly done: boolean;
  readonly itemId: string;
  readonly title: string;
  readonly updatedAt: Date;
}

export interface ItemMessage {
  readonly message: MessageRef;
  readonly text: string;
  readonly urls: readonly string[];
}

export interface Shortlisted {
  readonly done: boolean;
  readonly id: string;
  readonly linked: boolean;
  readonly list: string;
  readonly title: string;
}

interface Ranked extends Shortlisted {
  readonly share: number;
  readonly updatedAt: Date;
}

export const ITEM_SHORTLIST = 8;

const linkedItems = (message: ItemMessage) =>
  new Set(
    explicitReferences({
      self: messageObject(message.message),
      teams: null,
      text: message.text,
      urls: message.urls,
    }).flatMap(({ to }) =>
      to._tag === "ChatList" && to.item !== null
        ? [`${to.fileId}/${to.item}`]
        : []
    )
  );

const byRelevance = Order.combine(
  Order.combine(
    Order.mapInput(
      Order.reverse(Order.boolean),
      ({ linked }: Ranked) => linked
    ),
    Order.mapInput(Order.reverse(Order.number), ({ share }: Ranked) => share)
  ),
  Order.combine(
    Order.mapInput(Order.boolean, ({ done }: Ranked) => done),
    Order.mapInput(
      Order.reverse(Order.Date),
      ({ updatedAt }: Ranked) => updatedAt
    )
  )
);

export const shortlist = (
  items: readonly ListItem[],
  message: ItemMessage
): readonly Shortlisted[] => {
  const linked = linkedItems(message);
  const ranked = items.map(
    (item): Ranked => ({
      id: itemId(item.conversationId, item.listId, item.itemId),
      list: itemListKey(item),
      title: item.title,
      done: item.done,
      linked: linked.has(`${item.listId}/${item.itemId}`),
      share: titleShare(item.title, message.text),
      updatedAt: item.updatedAt,
    })
  );
  return Arr.sort(ranked, byRelevance)
    .slice(0, ITEM_SHORTLIST)
    .map(({ id, list, title, done, linked }) => ({
      id,
      list,
      title,
      done,
      linked,
    }));
};

const watchedLists = (trigger: Trigger) =>
  new Set(
    Arr.getSomes(itemListsOf(trigger.when).map(itemListOf)).map(itemListKey)
  );

const byConfidence = Order.mapInput(
  Order.reverse(Order.number),
  ({ p }: MatchedItem) => p
);

export const judgedItems = (
  verdicts: readonly ItemVerdict[],
  updates: boolean
): readonly MatchedItem[] =>
  Arr.sort(
    verdicts.flatMap(({ id, list, title, about, move, moveP }) =>
      updates && move === "none"
        ? []
        : [{ id, list, title, move, p: updates ? moveP : about }]
    ),
    byConfidence
  );

export const matchedItems = (
  trigger: Trigger,
  verdicts: readonly ItemVerdict[]
): readonly MatchedItem[] => {
  const lists = watchedLists(trigger);
  return judgedItems(
    verdicts.filter(({ list }) => lists.has(list)),
    trigger.routes.some(updatesItem)
  );
};

export const surest = (items: readonly MatchedItem[]) =>
  Option.match(Arr.head(items), {
    onNone: () => Probability.make(0),
    onSome: ({ p }) => p,
  });
