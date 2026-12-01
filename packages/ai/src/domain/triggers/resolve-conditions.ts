import type { DescribedWhen } from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import type {
  TriggerCondition,
  TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { EXTERNAL_SENDER } from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory } from "./directory";
import { pickChannel, pickNamed, type Resolver } from "./pick-named";
import { isCustomerWord, placeIdOf } from "./place-words";
import { pickList } from "./resolve-routes";

type MessageWords = Extract<DescribedWhen, { readonly kind: "message" }>;

const among =
  (_tag: "Is" | "IsNot") =>
  (fieldId: TriggerField, values: readonly string[]): TriggerCondition[] =>
    values.length === 0
      ? []
      : [{ fieldId, op: { _tag, values: [...new Set(values)] } }];

const isAmong = among("Is");
const isNotAmong = among("IsNot");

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
    notFrom: Either.all((when.notFrom ?? []).map(senderId(directory))),
    where: Either.all((when.where ?? []).map(placeId(directory))),
    notIn: Either.all((when.notIn ?? []).map(placeId(directory))),
    item: Either.all(
      (when.item === undefined ? [] : [when.item]).map((list) =>
        Either.map(pickList(directory, list), ({ conversationId, id }) =>
          itemListKey({ conversationId, listId: id })
        )
      )
    ),
  }).pipe(
    Either.map(
      ({ from, notFrom, where, notIn, item }): readonly TriggerCondition[] => [
        ...isAmong("where", where),
        ...isNotAmong("where", notIn),
        ...isAmong("from", from),
        ...isNotAmong("from", notFrom),
        ...isAmong("item", item),
      ]
    )
  );

export const sendersAsked = (when: DescribedWhen): readonly string[] =>
  when.kind === "message"
    ? [...(when.from ?? []), ...(when.notFrom ?? [])].filter(
        (word) => !isCustomerWord(word)
      )
    : [];
