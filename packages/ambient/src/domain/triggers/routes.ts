import type {
  ReportRoute,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { RunApprovals, RunPlace } from "@avazal/schema/principal";
import { Array as Arr, Option, Schema } from "effect";
import { authorKindOf } from "./facts";

export interface RosterMember {
  readonly id: string;
  readonly isGuest: boolean;
  readonly orgExternalId: string | null;
}

export interface Place {
  readonly conversationId: string;
  readonly kind: ConversationKind;
  readonly members: readonly RosterMember[];
  readonly shared: SharedState;
}

export interface Rosters {
  readonly homeOrg: string;
  readonly places: ReadonlyMap<string, Place>;
}

export interface Fire {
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
  | { readonly _tag: "NoThread" };

type RouteEffect = "post" | "draft" | "ask" | "list" | "dropped";

export interface EffectiveRoute {
  readonly effect: RouteEffect;
  readonly reason: Downgrade | null;
  readonly route: ReportRoute;
}

export interface Approvals {
  readonly places: readonly string[];
  readonly preapproved: readonly "messages_send"[];
  readonly reads: readonly string[];
  readonly routes: readonly EffectiveRoute[];
}

type RoutedTrigger = Pick<Trigger, "agent" | "routes" | "when">;

interface Setting {
  readonly agent: Trigger["agent"];
  readonly rosters: Rosters;
  readonly source: string | null;
  readonly when: Trigger["when"];
}

const TITLE_CODE_POINTS = 200;
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const unique = <T>(items: readonly T[]) => [...new Set(items)];

const OUTSIDERS: readonly string[] = ["guest", "external"];

const isForeign = (member: RosterMember, homeOrg: string) =>
  OUTSIDERS.includes(
    authorKindOf({
      appExternalId: null,
      authorExternalId: member.id,
      homeOrg,
      isGuest: member.isGuest,
      memberKind: null,
      orgExternalId: member.orgExternalId,
    })
  );

const isShared = (place: Place, homeOrg: string) =>
  place.shared !== "none" ||
  place.members.some((member) => isForeign(member, homeOrg));

const isOpenInternal = (place: Place, homeOrg: string) =>
  place.kind === "channel" && !isShared(place, homeOrg);

const holdsEveryMember = (read: Place, destination: Place) => {
  const readers = new Set(read.members.map(({ id }) => id));
  return (
    destination.members.length > 0 &&
    destination.members.every(({ id }) => readers.has(id))
  );
};

export const canSee = (read: Place, destination: Place, rosters: Rosters) => {
  const openToAll =
    isOpenInternal(read, rosters.homeOrg) &&
    !isShared(destination, rosters.homeOrg);
  return destination.kind === "channel"
    ? openToAll
    : openToAll || holdsEveryMember(read, destination);
};

const isSharedId = (rosters: Rosters, id: string) => {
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

const declaredReads = (when: Trigger["when"]) =>
  when._tag === "Schedule" ? when.reads.map(String) : [];

const sourceReads = ({ source, when }: Setting) =>
  when._tag === "Message" && source !== null ? [source] : [];

const postReads = (setting: Setting) => [
  ...sourceReads(setting),
  ...declaredReads(setting.when),
];

const listReads = (setting: Setting) =>
  setting.source !== null && isSharedId(setting.rosters, setting.source)
    ? declaredReads(setting.when)
    : postReads(setting);

const mustAsk = ({ agent, rosters }: Setting, destination: string) =>
  agent?._tag !== "Avazal" && isSharedId(rosters, destination);

const threadRoute = (
  route: Extract<ReportRoute, { readonly _tag: "Thread" }>,
  setting: Setting
) => {
  if (setting.source === null || setting.when._tag !== "Message") {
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
  const hidden = hiddenFrom(
    setting.rosters,
    listReads(setting),
    route.conversationId
  );
  return hidden === undefined
    ? effective(route, "list")
    : effective(route, "dropped", hidden);
};

const effectiveRoute = (route: ReportRoute, setting: Setting) => {
  switch (route._tag) {
    case "Thread":
      return threadRoute(route, setting);
    case "Channel":
      return channelRoute(route, setting);
    case "List":
      return listRoute(route, setting);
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
    (effect === "post" || effect === "list") && route._tag !== "Thread"
      ? [route.conversationId]
      : []
  );

export const approvalsFor = (
  trigger: RoutedTrigger,
  fire: Fire,
  rosters: Rosters
): Approvals => {
  const setting: Setting = {
    agent: trigger.agent,
    rosters,
    source: fire.source,
    when: trigger.when,
  };
  const routes = trigger.routes.map((route) => effectiveRoute(route, setting));
  const destinations = destinationsOf(routes);
  return {
    places: unique(postPlaces(routes, fire.source)),
    preapproved: routes.some(({ effect }) => effect === "post")
      ? ["messages_send"]
      : [],
    reads: unique([
      ...sourceReads(setting),
      ...declaredReads(trigger.when).filter((read) =>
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
    ...trigger.routes.flatMap((route) =>
      route._tag === "Thread" ? [] : [route.conversationId]
    ),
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
): RunApprovals => {
  const approvals = approvalsFor(trigger, fire, rosters);
  const confined =
    approvals.preapproved.length > 0 ||
    approvals.routes.some(({ effect }) => effect === "list");
  return {
    preapproved: approvals.preapproved,
    places: approvals.routes
      .filter(({ effect }) => effect === "post")
      .flatMap(placeOf(fire)),
    reads: confined
      ? Arr.getSomes(approvals.reads.map((read) => conversationIdOf(read)))
      : null,
  };
};

export const routesFor = (
  routes: readonly EffectiveRoute[],
  report: string
): readonly ReportRoute[] =>
  report.trim() === ""
    ? []
    : routes.flatMap(({ effect, route }) =>
        effect === "list" || (effect === "draft" && route._tag === "Channel")
          ? [route]
          : []
      );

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
