import type { StartSnapshot } from "@avazal/agents/repositories/run-store-shape";
import { canSee, isShared, type Rosters } from "@avazal/chat/domain/rosters";
import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import {
  hasSource,
  isPlaced,
  placesOf,
  posts,
  ReportRoute,
  readsOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { PreapprovedTool, RunPlace } from "@avazal/schema/principal";
import { Body } from "@avazal/schema/public/body";
import type { TaskFields } from "@avazal/schema/public/tasks";
import type { ItemMove } from "@avazal/schema/tasks/item-move";
import { Array as Arr, Option, Schema } from "effect";

interface FiredItem {
  readonly ask?: true;
  readonly id: string;
  readonly list: string;
  readonly move: ItemMove;
}

export interface Fire {
  readonly items?: readonly FiredItem[];
  readonly source: string | null;
}

export interface ThreadFire extends Fire {
  readonly threadRootId?: string;
}

export type Downgrade =
  | { readonly _tag: "HiddenRead"; readonly conversationId: string }
  | { readonly _tag: "UnknownPlace" }
  | { readonly _tag: "SharedNeedsAvazal" }
  | { readonly _tag: "SharedList" }
  | { readonly _tag: "NoThread" }
  | { readonly _tag: "NoItem" };

type RouteEffect =
  | "post"
  | "draft"
  | "ask"
  | "list"
  | "update"
  | "dm"
  | "dropped";

type UpdateInput = keyof typeof TaskFields | "id";

const UPDATE_INPUTS = ["id", "status", "done"] satisfies UpdateInput[];

const COMMENT_INPUTS = ["target", ...Object.keys(Body.fields)];

export interface EffectiveRoute {
  readonly effect: RouteEffect;
  readonly reason: Downgrade | null;
  readonly route: ReportRoute;
}

export interface Approvals {
  readonly places: readonly string[];
  readonly preapproved: readonly PreapprovedTool[];
  readonly reads: readonly string[];
  readonly routes: readonly EffectiveRoute[];
}

type RoutedTrigger = Pick<Trigger, "agent" | "routes" | "when">;

interface Setting {
  readonly agent: Trigger["agent"];
  readonly declared: readonly string[];
  readonly hasItem: boolean;
  readonly matched: boolean;
  readonly rosters: Rosters;
  readonly source: string | null;
}

export interface RouteSnapshot {
  readonly reads: readonly string[] | null;
  readonly routes: readonly ReportRoute[];
  readonly source: string | null;
}

const TITLE_CODE_POINTS = 200;
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const unique = <T>(items: readonly T[]) => [...new Set(items)];

export const isSharedId = (rosters: Rosters, id: string) => {
  const place = rosters.places.get(id);
  return place !== undefined && isShared(place, rosters.homeOrg);
};

const canSeeId = (rosters: Rosters, read: string, destination: string) => {
  const from = rosters.places.get(read);
  const to = rosters.places.get(destination);
  return from !== undefined && to !== undefined && canSee(from, to, rosters);
};

const hiddenFrom = (
  rosters: Rosters,
  reads: readonly string[],
  destination: string
): Downgrade | undefined => {
  if (!rosters.places.has(destination)) {
    return { _tag: "UnknownPlace" };
  }
  const hidden = reads.find((read) => !canSeeId(rosters, read, destination));
  return hidden === undefined
    ? undefined
    : { _tag: "HiddenRead", conversationId: hidden };
};

const effective = (
  route: ReportRoute,
  effect: RouteEffect,
  reason: Downgrade | null = null
): EffectiveRoute => ({ effect, reason, route });

const declaredReads = (when: Trigger["when"]) => readsOf(when).map(String);

const routedReads = ({ routes, when }: RoutedTrigger) =>
  hasSource(when, "Schedule") && readsOf(when).length === 0
    ? placesOf(routes).map(String)
    : [];

export const scheduleReads = (trigger: RoutedTrigger) => [
  ...declaredReads(trigger.when),
  ...routedReads(trigger),
];

const sourceReads = ({ source, matched }: Setting) =>
  matched && source !== null ? [source] : [];

const postReads = (setting: Setting) => [
  ...sourceReads(setting),
  ...setting.declared,
];

const listReads = (setting: Setting) =>
  setting.source !== null && isSharedId(setting.rosters, setting.source)
    ? setting.declared
    : postReads(setting);

const mustAsk = ({ agent, rosters }: Setting, destination: string) =>
  agent?._tag !== "Avazal" && isSharedId(rosters, destination);

const threadRoute = (
  route: Extract<ReportRoute, { readonly _tag: "Thread" }>,
  setting: Setting
) => {
  if (setting.source === null || !setting.matched) {
    return effective(route, "dropped", { _tag: "NoThread" });
  }
  if (route.mode === "draft") {
    return effective(route, "draft");
  }
  if (!setting.rosters.places.has(setting.source)) {
    return effective(route, "draft", { _tag: "UnknownPlace" });
  }
  return mustAsk(setting, setting.source)
    ? effective(route, "ask", { _tag: "SharedNeedsAvazal" })
    : effective(route, "post");
};

const channelRoute = (
  route: Extract<ReportRoute, { readonly _tag: "Channel" }>,
  setting: Setting
) => {
  if (route.mode === "draft") {
    return effective(route, "draft");
  }
  const hidden = hiddenFrom(
    setting.rosters,
    postReads(setting),
    route.conversationId
  );
  if (hidden !== undefined) {
    return effective(route, "draft", hidden);
  }
  return mustAsk(setting, route.conversationId)
    ? effective(route, "ask", { _tag: "SharedNeedsAvazal" })
    : effective(route, "post");
};

const listRoute = (
  route: Extract<ReportRoute, { readonly _tag: "List" }>,
  setting: Setting
) => {
  if (isSharedId(setting.rosters, route.conversationId)) {
    return effective(route, "dropped", { _tag: "SharedList" });
  }
  if (route.action === "update" && !setting.hasItem) {
    return effective(route, "dropped", { _tag: "NoItem" });
  }
  const hidden = hiddenFrom(
    setting.rosters,
    listReads(setting),
    route.conversationId
  );
  if (hidden !== undefined) {
    return effective(route, "dropped", hidden);
  }
  return effective(route, route.action === "update" ? "update" : "list");
};

const effectiveRoute = (route: ReportRoute, setting: Setting) => {
  switch (route._tag) {
    case "Thread":
      return threadRoute(route, setting);
    case "Channel":
      return channelRoute(route, setting);
    case "List":
      return listRoute(route, setting);
    case "Me":
      return effective(route, "dm");
    default:
      return route satisfies never;
  }
};

const postPlaces = (routes: readonly EffectiveRoute[], source: string | null) =>
  routes.flatMap(({ effect, route }) => {
    if (effect !== "post") {
      return [];
    }
    if (route._tag === "Channel") {
      return [route.conversationId];
    }
    return route._tag === "Thread" && source !== null ? [source] : [];
  });

const destinationsOf = (routes: readonly EffectiveRoute[]) =>
  routes.flatMap(({ effect, route }) =>
    (effect === "post" || effect === "list" || effect === "update") &&
    isPlaced(route)
      ? [route.conversationId]
      : []
  );

const updates = (routes: readonly EffectiveRoute[]) =>
  routes.flatMap(({ effect, route }) =>
    effect === "update" && route._tag === "List" ? [route] : []
  );

const preapprovedBy = (
  routes: readonly EffectiveRoute[]
): readonly PreapprovedTool[] => [
  ...(routes.some(({ effect }) => effect === "post")
    ? (["messages_create"] as const)
    : []),
  ...(updates(routes).length > 0 ? (["tasks_update"] as const) : []),
  ...(updates(routes).some(({ comment }) => comment === true)
    ? (["comments_create"] as const)
    : []),
];

const pinnedPlaces = (
  routes: readonly EffectiveRoute[],
  items: readonly FiredItem[] = []
): readonly RunPlace[] =>
  updates(routes).flatMap((route) =>
    items
      .filter(({ list }) => list === itemListKey(route))
      .flatMap(({ id, move, ask }) => {
        const asked = ask === true ? { ask } : {};
        return [
          { task: id, inputs: UPDATE_INPUTS, move, ...asked },
          ...(route.comment === true
            ? [{ task: id, inputs: COMMENT_INPUTS, ...asked }]
            : []),
        ];
      })
  );

export const approvalsFor = (
  trigger: RoutedTrigger,
  fire: Fire,
  rosters: Rosters
): Approvals => {
  const setting: Setting = {
    agent: trigger.agent,
    declared: declaredReads(trigger.when),
    hasItem: (fire.items ?? []).length > 0,
    matched: hasSource(trigger.when, "Message"),
    rosters,
    source: fire.source,
  };
  const routes = trigger.routes.map((route) => effectiveRoute(route, setting));
  const destinations = destinationsOf(routes);
  return {
    places: unique(postPlaces(routes, fire.source)),
    preapproved: preapprovedBy(routes),
    reads: unique([
      ...sourceReads(setting),
      ...setting.declared.filter((read) =>
        destinations.every((destination) =>
          canSeeId(rosters, read, destination)
        )
      ),
    ]),
    routes,
  };
};

export const placesNamed = (trigger: RoutedTrigger, fire: Fire) =>
  unique([
    ...(fire.source === null ? [] : [fire.source]),
    ...declaredReads(trigger.when),
    ...placesOf(trigger.routes),
  ]);

const conversationIdOf = Schema.decodeUnknownOption(ConversationId);

const placeOf =
  (fire: ThreadFire) =>
  ({ route }: EffectiveRoute): readonly RunPlace[] => {
    if (route._tag === "Channel") {
      return [{ conversationId: route.conversationId }];
    }
    if (route._tag !== "Thread" || fire.threadRootId === undefined) {
      return [];
    }
    const { threadRootId } = fire;
    return Option.toArray(
      Option.map(conversationIdOf(fire.source), (conversationId) => ({
        conversationId,
        threadRootId,
      }))
    );
  };

export const runApprovalsOf = (
  trigger: RoutedTrigger,
  fire: ThreadFire,
  rosters: Rosters
): StartSnapshot => {
  const approvals = approvalsFor(trigger, fire, rosters);
  const confined =
    hasSource(trigger.when, "Schedule") ||
    approvals.preapproved.length > 0 ||
    approvals.routes.some(({ effect }) => effect === "list");
  return {
    preapproved: approvals.preapproved,
    places: [
      ...approvals.routes
        .filter(({ effect }) => effect === "post")
        .flatMap(placeOf(fire)),
      ...pinnedPlaces(approvals.routes, fire.items),
    ],
    reads: confined
      ? Arr.getSomes(
          unique([...approvals.reads, ...routedReads(trigger)]).map((read) =>
            conversationIdOf(read)
          )
        )
      : null,
    routes: draftedRoutes(
      approvals.routes.filter(observed).map(({ route }) => route)
    ),
  };
};

const observed = ({ effect }: EffectiveRoute) =>
  effect === "list" ||
  effect === "update" ||
  effect === "dm" ||
  effect === "draft";

export const routesFor = (
  routes: readonly EffectiveRoute[],
  report: string
): readonly ReportRoute[] =>
  routes
    .filter(
      (route) =>
        observed(route) && (route.effect === "update" || report.trim() !== "")
    )
    .map(({ route }) => route);

export const snapshotPlaces = ({ reads, routes, source }: RouteSnapshot) =>
  unique([
    ...(source === null ? [] : [source]),
    ...(reads ?? []),
    ...placesOf(routes),
  ]);

export const settledEffects = (
  snapshot: RouteSnapshot,
  rosters: Rosters
): readonly EffectiveRoute[] => {
  const setting: Setting = {
    agent: null,
    declared: (snapshot.reads ?? []).filter((read) => read !== snapshot.source),
    hasItem: true,
    matched: snapshot.source !== null,
    rosters,
    source: snapshot.source,
  };
  return snapshot.routes.map((route) => effectiveRoute(route, setting));
};

const firstLine = (report: string) =>
  report
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

const codePointsIn = (text: string) => Array.from(text).length;

export const listRowTitle = (report: string) => {
  const segments = Array.from(
    GRAPHEMES.segment(firstLine(report)),
    ({ segment }) => segment
  );
  const ends = Arr.scan(
    segments,
    0,
    (used, segment) => used + codePointsIn(segment)
  ).slice(1);
  return Arr.takeWhile(
    segments,
    (_, index) => (ends[index] ?? Number.POSITIVE_INFINITY) <= TITLE_CODE_POINTS
  ).join("");
};

export const runRoutes = Schema.decodeUnknownOption(Schema.Array(ReportRoute));

export const hasPost = (routes: readonly ReportRoute[]) => routes.some(posts);

export const draftedRoutes = (
  routes: readonly ReportRoute[]
): readonly ReportRoute[] =>
  routes.map((route) =>
    posts(route) ? { ...route, mode: "draft" as const } : route
  );
