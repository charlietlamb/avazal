import { WHEN_SOURCES } from "@avazal/schema/ambient/triggers/sources";
import type {
  ReportRoute,
  WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import { channelName } from "@/triggers/past-matches";

export type RouteMode = "draft" | "post";

export const ROUTE_MODES: readonly RouteMode[] = ["draft", "post"];

export interface RouteNames {
  readonly channel: (conversationId: string) => string;
  readonly list: (listId: string) => string;
}

export const routeNames = (
  channels: readonly Pick<Conversation, "id" | "name">[],
  lists: readonly CanvasEntry[]
): RouteNames => ({
  channel: (conversationId) => channelName(conversationId, channels),
  list: (listId) => {
    const list = lists.find(({ fileId }) => fileId === listId);
    return list === undefined ? "a list" : (list.title ?? "Untitled list");
  },
});

export const routeKey = (route: ReportRoute) => {
  switch (route._tag) {
    case "Thread":
      return "thread";
    case "Channel":
      return `channel:${route.conversationId}`;
    case "List":
      return `list:${route.listId}`;
    default:
      return route satisfies never;
  }
};

const verb = (mode: RouteMode) => (mode === "post" ? "Posts" : "Drafts");

export const routeLabel = (route: ReportRoute, names: RouteNames) => {
  switch (route._tag) {
    case "Thread":
      return `${verb(route.mode)} in the thread`;
    case "Channel":
      return `${verb(route.mode)} in #${names.channel(route.conversationId)}`;
    case "List":
      return `Adds to ${names.list(route.listId)}`;
    default:
      return route satisfies never;
  }
};

export const allows = (kind: WhenKind, route: ReportRoute) =>
  WHEN_SOURCES[kind].allowedRoutes.includes(route._tag);

export const routesAllowed = (kind: WhenKind, routes: readonly ReportRoute[]) =>
  routes.filter((route) => allows(kind, route));

export const channelMode = (
  routes: readonly ReportRoute[],
  conversationId: string
) => {
  const route = routes.find(
    (existing) => routeKey(existing) === `channel:${conversationId}`
  );
  return route?._tag === "Channel" ? route.mode : null;
};

export const withRoute = (
  routes: readonly ReportRoute[],
  route: ReportRoute
) => {
  const key = routeKey(route);
  return routes.some((existing) => routeKey(existing) === key)
    ? routes.map((existing) => (routeKey(existing) === key ? route : existing))
    : [...routes, route];
};

export const withoutRoute = (
  routes: readonly ReportRoute[],
  route: ReportRoute
) => routes.filter((existing) => routeKey(existing) !== routeKey(route));
