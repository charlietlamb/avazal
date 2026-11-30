import type { DescribedRoute } from "@avazal/schema/ambient/triggers/describe";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import { Either } from "effect";
import type { Directory, NamedList } from "./directory";
import {
  findNamed,
  pickChannel,
  pickNamed,
  type Resolution,
} from "./pick-named";

const listsNear = (
  { channels, lists }: Directory,
  channel: string
): readonly NamedList[] => {
  const [home, other] = findNamed(channels, channel);
  const near =
    home === undefined || other !== undefined
      ? []
      : lists.filter(({ conversationId }) => conversationId === home.id);
  return near.length > 0 ? near : lists;
};

const resolveRoute =
  (directory: Directory) =>
  (route: DescribedRoute): Resolution<ReportRoute> => {
    switch (route._tag) {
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
          pickNamed(
            "list",
            ({ name }) => name,
            listsNear(directory, route.channel),
            route.list
          ),
          ({ conversationId, id }): ReportRoute => ({
            _tag: "List",
            conversationId,
            listId: id,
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
