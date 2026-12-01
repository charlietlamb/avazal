import { MessageType, Priority } from "@avazal/schema/ambient/classification";
import type {
  Described,
  DescribedRoute,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import {
  conditionsOf,
  type ReportRoute,
  type TriggerCondition,
  type TriggerDraft,
  type TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Option, Schema } from "effect";
import type { Directory } from "./directory";
import { EXTERNAL_SENDER, placeLabelOf } from "./place-words";
import { agentWord } from "./resolve-agent";

const CUSTOMERS = "customers";

const valuesOf = (
  conditions: readonly TriggerCondition[],
  wanted: TriggerField
) =>
  conditions.flatMap(({ fieldId, op }) =>
    fieldId === wanted && op._tag === "Is" ? op.values : []
  );

const aboutOf = (conditions: readonly TriggerCondition[]) =>
  conditions.flatMap(({ fieldId, op }) =>
    fieldId === "about" && op._tag === "Contains" ? [op.text] : []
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
  if (when._tag === "Schedule") {
    return {
      kind: "schedule",
      days: when.days,
      at: when.at,
      reads: when.reads.map((id) => channelName(directory, id)),
    };
  }
  const { conditions } = when;
  return {
    kind: "message",
    type: valuesOf(conditions, "type").filter(Schema.is(MessageType)),
    priority: valuesOf(conditions, "priority").filter(Schema.is(Priority)),
    from: valuesOf(conditions, "from").map((id) =>
      id === EXTERNAL_SENDER
        ? CUSTOMERS
        : (directory.senders.find((sender) => sender.id === id)?.name ?? id)
    ),
    where: valuesOf(conditions, "where").map(
      (id) => placeLabelOf(id) ?? channelName(directory, id)
    ),
    label: valuesOf(conditions, "label"),
    about: aboutOf(conditions),
    ...Option.match(Arr.head(valuesOf(conditions, "item")), {
      onNone: () => ({}),
      onSome: (key) => ({ item: listName(directory, key) }),
    }),
  };
};

const routeWords =
  (directory: Directory) =>
  (route: ReportRoute): readonly DescribedRoute[] => {
    switch (route._tag) {
      case "Thread":
        return [route];
      case "Channel":
        return [
          {
            _tag: "Channel",
            channel: channelName(directory, route.conversationId),
            mode: route.mode,
          },
        ];
      case "List":
        return [
          {
            _tag: "List",
            channel: channelName(directory, route.conversationId),
            list: listName(directory, itemListKey(route)),
            ...(route.action === undefined ? {} : { action: route.action }),
            ...(route.comment === undefined ? {} : { comment: route.comment }),
          },
        ];
      case "Me":
        return [];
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
    name: draft.name,
    when: whenWords(draft, directory),
    ...(agent === undefined ? {} : { agent }),
    prompt: draft.prompt,
    routes: (draft.routes ?? []).flatMap(routeWords(directory)),
  };
};

export const senderIdsOf = ({ when }: TriggerDraft) =>
  valuesOf(conditionsOf(when), "from");
