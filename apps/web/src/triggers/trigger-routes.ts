import {
  type ListRoute,
  routeAllowed,
  type TriggerScope,
  updatesItem,
  type ReportRoute as WorkspaceRoute,
  type TriggerSource as WorkspaceSource,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import { IN_AVAZAL_LABEL } from "@/triggers/gmail-trigger";
import { channelName } from "@/triggers/past-matches";
import type { ReportRoute, WhenSources } from "@/triggers/trigger-model";

export type RouteMode = "draft" | "post";

export const ROUTE_MODES: readonly RouteMode[] = ["draft", "post"];

export interface RouteNames {
  readonly channel: (conversationId: string) => string;
  readonly list: (listId: string) => string;
  readonly owner: OwnerWords;
}

interface OwnerWords {
  readonly pick: string;
  readonly pill: string;
}

const OWNER_WORDS: Readonly<Record<TriggerScope, OwnerWords>> = {
  personal: { pick: "Message me", pill: "Messages you" },
  team: { pick: "Message the owner", pill: "Messages the owner" },
};

export const MESSAGE_OWNER: WorkspaceRoute = { _tag: "Me" };

export const listTitle = ({ title }: Pick<CanvasEntry, "title">) =>
  title ?? "Untitled list";

export const routeNames = (
  channels: readonly Pick<Conversation, "id" | "name">[],
  lists: readonly CanvasEntry[],
  scope: TriggerScope
): RouteNames => ({
  owner: OWNER_WORDS[scope],
  channel: (conversationId) => channelName(conversationId, channels),
  list: (listId) => {
    const list = lists.find(({ fileId }) => fileId === listId);
    return list === undefined ? "a list" : listTitle(list);
  },
});

export type ItemMode = "status" | "comment";

export const ITEM_MODES: readonly ItemMode[] = ["status", "comment"];

export const itemRoute = (
  list: Pick<CanvasEntry, "conversationId" | "fileId">,
  mode: ItemMode
): ReportRoute => ({
  _tag: "List",
  conversationId: list.conversationId,
  listId: list.fileId,
  action: "update",
  ...(mode === "comment" ? { comment: true } : {}),
});

export const routeKey = (route: ReportRoute) => {
  switch (route._tag) {
    case "Thread":
      return "thread";
    case "Channel":
      return `channel:${route.conversationId}`;
    case "List":
      return updatesItem(route)
        ? `item:${route.listId}`
        : `list:${route.listId}`;
    case "Me":
      return "me";
    case "InAvazal":
      return "in-avazal";
    default:
      return route satisfies never;
  }
};

export const itemMode = (
  routes: readonly ReportRoute[],
  listId: string
): ItemMode | null => {
  const route = routes.find(
    (existing) => routeKey(existing) === `item:${listId}`
  );
  if (route?._tag !== "List") {
    return null;
  }
  return route.comment === true ? "comment" : "status";
};

const verb = (mode: RouteMode) => (mode === "post" ? "Posts" : "Drafts");

const listLabel = (route: ListRoute, names: RouteNames) => {
  const list = names.list(route.listId);
  if (!updatesItem(route)) {
    return `Adds to ${list}`;
  }
  return route.comment === true
    ? `Updates the item in ${list} and comments`
    : `Updates the item in ${list}`;
};

export const routeLabel = (route: ReportRoute, names: RouteNames) => {
  switch (route._tag) {
    case "Thread":
      return `${verb(route.mode)} in the thread`;
    case "Channel":
      return `${verb(route.mode)} in #${names.channel(route.conversationId)}`;
    case "List":
      return listLabel(route, names);
    case "Me":
      return names.owner.pill;
    case "InAvazal":
      return IN_AVAZAL_LABEL;
    default:
      return route satisfies never;
  }
};

export const workspaceRoutes = (routes: readonly ReportRoute[]) =>
  routes.filter((route): route is WorkspaceRoute => route._tag !== "InAvazal");

const workspaceWhen = ({ sources }: WhenSources) => ({
  sources: sources.filter(
    (source): source is WorkspaceSource => source._tag !== "GmailReceived"
  ),
});

export const workspaceRouteAllowed = (
  when: WhenSources,
  route: WorkspaceRoute
) => routeAllowed(workspaceWhen(when), route);

export const routesAllowed = (
  when: WhenSources,
  routes: readonly ReportRoute[]
) => {
  const allowedWhen = workspaceWhen(when);
  return workspaceRoutes(routes).filter((route) =>
    routeAllowed(allowedWhen, route)
  );
};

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
