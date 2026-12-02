import type {
  Described,
  DescribedRoute,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import {
  type PromptRef,
  type PromptRefKind,
  refsOf,
  refText,
} from "@avazal/schema/ambient/triggers/prompt";
import { EXTERNAL_SENDER } from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory } from "./directory";
import { clarify, normalise, type Resolution } from "./pick-named";
import { placeIdOf, placeLabelOf } from "./place-words";

const isVisible =
  ({ channels, keys, lists, me, senders }: Directory) =>
  ({ id, kind }: PromptRef) => {
    switch (kind) {
      case "channel":
        return (
          placeLabelOf(id) !== undefined ||
          channels.some((channel) => channel.id === id)
        );
      case "person":
        return (
          id === EXTERNAL_SENDER ||
          me.includes(id) ||
          senders.some((entry) => entry.id === id)
        );
      case "agent":
        return keys.some((key) => key.id === id && key.status === "ok");
      case "list":
        return lists.some(
          ({ conversationId, id: listId }) =>
            itemListKey({ conversationId, listId }) === id
        );
      default:
        return kind satisfies never;
    }
  };

export const checkRefs = (
  refs: readonly PromptRef[],
  directory: Directory
): Resolution<readonly PromptRef[]> => {
  const missing = refs.find((ref) => !isVisible(directory)(ref));
  return missing === undefined
    ? Either.right(refs)
    : Either.left(
        clarify(`I couldn't find ${refText(missing)}. Pick it from the list.`)
      );
};

const idOf =
  (refs: readonly PromptRef[], kind: PromptRefKind) => (word: string) =>
    refs.find(
      (ref) => ref.kind === kind && normalise(ref.label) === normalise(word)
    )?.id ?? word;

const withUnplaced = (
  words: readonly string[],
  refs: readonly PromptRef[],
  kind: PromptRefKind,
  placedElsewhere: readonly string[] = []
) => {
  const ids = refsOf(refs, kind);
  const placed = [...words, ...placedElsewhere];
  return [...words, ...ids.filter((id) => !placed.includes(id))];
};

const channelsOf = (route: DescribedRoute): readonly string[] => {
  switch (route._tag) {
    case "Me":
    case "Thread":
      return [];
    case "Channel":
      return [route.channel];
    case "List":
      return route.channel === undefined ? [] : [route.channel];
    default:
      return route satisfies never;
  }
};

const ME: DescribedRoute = { _tag: "Me" };

const DMS = "@dms";

const namesMe =
  (refs: readonly PromptRef[], me: readonly string[]) => (word: string) =>
    placeIdOf(word) === DMS || me.includes(idOf(refs, "person")(word));

const routeWith =
  (refs: readonly PromptRef[], me: readonly string[]) =>
  (route: DescribedRoute): DescribedRoute => {
    const channel = idOf(refs, "channel");
    switch (route._tag) {
      case "Me":
      case "Thread":
        return route;
      case "Channel":
        return namesMe(refs, me)(channel(route.channel))
          ? ME
          : { ...route, channel: channel(route.channel) };
      case "List":
        return {
          ...route,
          list: idOf(refs, "list")(route.list),
          ...(route.channel === undefined
            ? {}
            : { channel: channel(route.channel) }),
        };
      default:
        return route satisfies never;
    }
  };

const whenWith = (
  when: DescribedWhen,
  refs: readonly PromptRef[],
  routed: readonly string[],
  me: readonly string[]
): DescribedWhen => {
  const channels = idOf(refs, "channel");
  if (when.kind === "schedule") {
    return {
      ...when,
      reads: withUnplaced(
        (when.reads ?? []).map(channels),
        refs,
        "channel",
        routed
      ),
    };
  }
  const { item } = when;
  const people = idOf(refs, "person");
  const notIn = (when.notIn ?? []).map(channels);
  const notFrom = (when.notFrom ?? []).map(people);
  return {
    ...when,
    where: withUnplaced((when.where ?? []).map(channels), refs, "channel", [
      ...routed,
      ...notIn,
    ]),
    notIn,
    from: withUnplaced((when.from ?? []).map(people), refs, "person", [
      ...notFrom,
      ...me,
    ]),
    notFrom,
    ...(item === undefined ? {} : { item: idOf(refs, "list")(item) }),
  };
};

const sendersOf = (when: DescribedWhen): readonly string[] =>
  when.kind === "message"
    ? [...(when.from ?? []), ...(when.notFrom ?? [])]
    : [];

const messagesMe = (
  routes: readonly DescribedRoute[],
  mentioned: boolean
): readonly DescribedRoute[] => {
  const others = routes.filter(({ _tag }) => _tag !== "Me");
  return mentioned || others.length < routes.length ? [...others, ME] : others;
};

export const anchored = (
  described: Described,
  refs: readonly PromptRef[],
  me: readonly string[] = []
): Described => {
  const routes = described.routes.map(routeWith(refs, me));
  const when = whenWith(described.when, refs, routes.flatMap(channelsOf), me);
  const [agent] = refsOf(refs, "agent");
  const placed = sendersOf(when);
  return {
    ...described,
    ...(agent === undefined ? {} : { agent }),
    when,
    routes: messagesMe(
      routes,
      refsOf(refs, "person").some(
        (id) => me.includes(id) && !placed.includes(id)
      )
    ),
  };
};
