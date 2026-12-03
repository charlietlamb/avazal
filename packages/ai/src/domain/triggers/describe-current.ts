import type {
  Described,
  DescribedRoute,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import {
  conditionsOf,
  EXTERNAL_SENDER,
  type ReportRoute,
  scheduleOf,
  type TriggerCondition,
  type TriggerDraft,
  type TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Option } from "effect";
import type { Directory } from "./directory";
import { placeLabelOf } from "./place-words";
import { agentWord } from "./resolve-agent";

const CUSTOMERS = "customers";

const valuesOf = (
  conditions: readonly TriggerCondition[],
  wanted: TriggerField,
  tag: "Is" | "IsNot" = "Is"
) =>
  conditions.flatMap(({ fieldId, op }) =>
    fieldId === wanted && op._tag === tag ? op.values : []
  );

const channelName = ({ channels }: Directory, id: string) =>
  channels.find((channel) => channel.id === id)?.name ?? id;

const listName = ({ lists }: Directory, key: string) =>
  lists.find(
    ({ conversationId, id }) =>
      itemListKey({ conversationId, listId: id }) === key
  )?.name ?? key;

const whenWords = (
  { when }: TriggerDraft,
  directory: Directory
): DescribedWhen => {
  const schedule = scheduleOf(when);
  if (Option.isSome(schedule)) {
    const { days, at, reads } = schedule.value;
    return {
      kind: "schedule",
      days,
      at,
      reads: reads.map((id) => channelName(directory, id)),
    };
  }
  const conditions = conditionsOf(when);
  const senderName = (id: string) =>
    id === EXTERNAL_SENDER
      ? CUSTOMERS
      : (directory.senders.find((sender) => sender.id === id)?.name ?? id);
  const placeName = (id: string) =>
    placeLabelOf(id) ?? channelName(directory, id);
  const notFrom = valuesOf(conditions, "from", "IsNot").map(senderName);
  const notIn = valuesOf(conditions, "where", "IsNot").map(placeName);
  return {
    kind: "message",
    from: valuesOf(conditions, "from").map(senderName),
    where: valuesOf(conditions, "where").map(placeName),
    ...(notFrom.length === 0 ? {} : { notFrom }),
    ...(notIn.length === 0 ? {} : { notIn }),
    every: !when.fitsPrompt,
    ...Option.match(Arr.head(valuesOf(conditions, "item")), {
      onNone: () => ({}),
      onSome: (key) => ({ item: listName(directory, key) }),
    }),
  };
};

const routeWords =
  (directory: Directory) =>
  (route: ReportRoute): DescribedRoute => {
    switch (route._tag) {
      case "Me":
      case "Thread":
        return route;
      case "Channel":
        return {
          _tag: "Channel",
          channel: channelName(directory, route.conversationId),
          mode: route.mode,
        };
      case "List":
        return {
          _tag: "List",
          channel: channelName(directory, route.conversationId),
          list: listName(directory, itemListKey(route)),
          ...(route.action === undefined ? {} : { action: route.action }),
          ...(route.comment === undefined ? {} : { comment: route.comment }),
        };
      default:
        return route satisfies never;
    }
  };

export const describeCurrent = (
  draft: TriggerDraft,
  directory: Directory
): Described => {
  const agent = agentWord(draft.agent, directory.keys);
  return {
    when: whenWords(draft, directory),
    ...(agent === undefined ? {} : { agent }),
    routes: (draft.routes ?? []).map(routeWords(directory)),
    ...(draft.sensitivity === undefined
      ? {}
      : { sensitivity: draft.sensitivity }),
  };
};

export const senderIdsOf = ({ when }: TriggerDraft) => [
  ...valuesOf(conditionsOf(when), "from"),
  ...valuesOf(conditionsOf(when), "from", "IsNot"),
];
