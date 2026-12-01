import type { DescribedRoute } from "@avazal/schema/ambient/triggers/describe";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory, NamedList } from "./directory";
import {
  clarify,
  findNamed,
  pickChannel,
  pickNamed,
  type Resolution,
} from "./pick-named";

type DescribedList = Extract<DescribedRoute, { readonly _tag: "List" }>;

const listsNear = (
  { channels, lists }: Directory,
  channel: string | undefined
): readonly NamedList[] => {
  const [home, other] =
    channel === undefined ? [] : findNamed(channels, channel);
  const near =
    home === undefined || other !== undefined
      ? []
      : lists.filter(({ conversationId }) => conversationId === home.id);
  return near.length > 0 ? near : lists;
};

export const pickList = (
  directory: Directory,
  list: string,
  channel?: string
): Resolution<NamedList> => {
  const keyed = directory.lists.find(
    ({ conversationId, id }) =>
      itemListKey({ conversationId, listId: id }) === list.trim()
  );
  if (keyed !== undefined) {
    return Either.right(keyed);
  }
  const near = listsNear(directory, channel);
  return Either.mapLeft(
    pickNamed("list", ({ name }) => name, near, list),
    (asked) =>
      asked.choices.length > 0
        ? asked
        : clarify(
            `I couldn't find a list called "${list}". Which list?`,
            near.map(({ name }) => name)
          )
  );
};

const listAction = ({ action, comment }: DescribedList) =>
  action === "update"
    ? { action, ...(comment === true ? { comment } : {}) }
    : {};

const resolveRoute =
  (directory: Directory) =>
  (route: DescribedRoute): Resolution<ReportRoute> => {
    switch (route._tag) {
      case "Me":
        return Either.right(route);
      case "Thread":
        return Either.right({ _tag: "Thread", mode: route.mode });
      case "Channel":
        return Either.map(
          pickChannel(directory.channels, route.channel),
          ({ id }): ReportRoute => ({
            _tag: "Channel",
            conversationId: id,
            mode: route.mode,
          })
        );
      case "List":
        return Either.map(
          pickList(directory, route.list, route.channel),
          ({ conversationId, id }): ReportRoute => ({
            _tag: "List",
            conversationId,
            listId: id,
            ...listAction(route),
          })
        );
      default:
        return route satisfies never;
    }
  };

export const resolveRoutes = (
  routes: readonly DescribedRoute[],
  directory: Directory
) => Either.all(routes.map(resolveRoute(directory)));
