import {
  conditionsOf,
  type ReportRoute,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import { Option } from "effect";
import type { NamedChannel } from "./directory";

const POST_WORDS =
  /(?<!\b(?:a|an|the|this|that|each|every|any|my|your|our|their|blog)\s+)\b(post|posts|posting|publish|announce)\b(?!-)/i;

const posts = (route: ReportRoute) =>
  route._tag !== "List" && route.mode === "post";

const sameSpot = (left: ReportRoute, right: ReportRoute) =>
  left._tag === right._tag &&
  (left._tag !== "Channel" ||
    (right._tag === "Channel" && left.conversationId === right.conversationId));

const toDraft = (route: ReportRoute): ReportRoute =>
  route._tag === "List" ? route : { ...route, mode: "draft" };

export interface GuardedRoutes {
  readonly downgraded: boolean;
  readonly routes: readonly ReportRoute[];
}

export const guardPosts = (
  text: string,
  current: Option.Option<TriggerDraft>,
  routes: readonly ReportRoute[]
): GuardedRoutes => {
  const said = POST_WORDS.test(text);
  const kept = (route: ReportRoute) =>
    Option.exists(current, ({ routes: before = [] }) =>
      before.some((old) => posts(old) && sameSpot(old, route))
    );
  const guarded = routes.map((route) =>
    posts(route) && !said && !kept(route) ? toDraft(route) : route
  );
  return {
    routes: guarded,
    downgraded: guarded.some((route, index) => route !== routes[index]),
  };
};

const placesRead = ({ when }: TriggerDraft) =>
  conditionsOf(when).flatMap(({ fieldId, op }) =>
    fieldId === "where" && op._tag === "Is" ? op.values : []
  );

export const postsInSharedPlace = (
  draft: TriggerDraft,
  channels: readonly NamedChannel[]
) => {
  const shared = new Set<string>(
    channels.filter((channel) => channel.shared).map(({ id }) => id)
  );
  const places = placesRead(draft);
  const watchesShared =
    places.length === 0 ||
    places.some((place) => place === "@slack-connect" || shared.has(place));
  return (draft.routes ?? []).some(
    (route) =>
      posts(route) &&
      (route._tag === "Channel"
        ? shared.has(route.conversationId)
        : watchesShared)
  );
};
