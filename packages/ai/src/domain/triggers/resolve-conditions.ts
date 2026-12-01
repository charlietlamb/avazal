import type { DescribedWhen } from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import type {
  TriggerCondition,
  TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory } from "./directory";
import { pickChannel, pickNamed, type Resolver } from "./pick-named";
import { EXTERNAL_SENDER, isCustomerWord, placeIdOf } from "./place-words";
import { pickList } from "./resolve-routes";

type MessageWords = Extract<DescribedWhen, { readonly kind: "message" }>;

const isAmong = (
  fieldId: TriggerField,
  values: readonly string[]
): readonly TriggerCondition[] =>
  values.length === 0 ? [] : [{ fieldId, op: { _tag: "Is", values } }];

const containing = (text: string): TriggerCondition => ({
  fieldId: "about",
  op: { _tag: "Contains", text },
});

const senderId =
  ({ senders }: Directory): Resolver<string> =>
  (word) =>
    isCustomerWord(word)
      ? Either.right(EXTERNAL_SENDER)
      : Either.map(
          pickNamed("person", ({ name }) => name, senders, word),
          ({ id }) => id
        );

const placeId =
  ({ channels }: Directory): Resolver<string> =>
  (word) => {
    const place = placeIdOf(word);
    return place === undefined
      ? Either.map(pickChannel(channels, word), ({ id }) => id)
      : Either.right(place);
  };

export const messageConditions = (when: MessageWords, directory: Directory) =>
  Either.all({
    from: Either.all((when.from ?? []).map(senderId(directory))),
    where: Either.all((when.where ?? []).map(placeId(directory))),
    item: Either.all(
      (when.item === undefined ? [] : [when.item]).map((list) =>
        Either.map(pickList(directory, list), ({ conversationId, id }) =>
          itemListKey({ conversationId, listId: id })
        )
      )
    ),
  }).pipe(
    Either.map(({ from, where, item }): readonly TriggerCondition[] => [
      ...isAmong("type", when.type ?? []),
      ...isAmong("priority", when.priority ?? []),
      ...isAmong("where", where),
      ...isAmong("from", from),
      ...isAmong("label", when.label ?? []),
      ...(when.about ?? []).map(containing),
      ...isAmong("item", item),
    ])
  );

export const sendersAsked = (when: DescribedWhen): readonly string[] =>
  when.kind === "message"
    ? (when.from ?? []).filter((word) => !isCustomerWord(word))
    : [];
