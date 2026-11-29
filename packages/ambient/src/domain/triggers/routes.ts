import type {
  ReportRoute,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";

export type PlaceKind = "channel" | "private" | "group" | "dm" | "self";

export type SharedState = "none" | "external" | "pending";

export interface RosterMember {
  readonly id: string;
  readonly isGuest: boolean;
  readonly orgExternalId: string | null;
}

export interface Place {
  readonly conversationId: string;
  readonly kind: PlaceKind;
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

export type Downgrade =
  | { readonly _tag: "HiddenRead"; readonly conversationId: string }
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

const isForeign = (member: RosterMember, homeOrg: string) =>
  member.isGuest ||
  (member.orgExternalId !== null && member.orgExternalId !== homeOrg);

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

const firstHidden = (
  rosters: Rosters,
  reads: readonly string[],
  destination: string
) =>
  reads.find((read) => !canSeeId(rosters, read, destination)) ??
  (rosters.places.has(destination) ? undefined : destination);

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

const hiddenReadFor = (conversationId: string): Downgrade => ({
  _tag: "HiddenRead",
  conversationId,
});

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
  const hidden = firstHidden(
    setting.rosters,
    postReads(setting),
    route.conversationId
  );
  if (hidden !== undefined) {
    return effective(route, "draft", hiddenReadFor(hidden));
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
  const hidden = firstHidden(
    setting.rosters,
    listReads(setting),
    route.conversationId
  );
  return hidden === undefined
    ? effective(route, "list")
    : effective(route, "dropped", hiddenReadFor(hidden));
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

const channelPostPlaces = (routes: readonly EffectiveRoute[]) =>
  routes.flatMap(({ effect, route }) =>
    effect === "post" && route._tag === "Channel" ? [route.conversationId] : []
  );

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
    places: unique([
      ...(fire.source === null ? [] : [fire.source]),
      ...channelPostPlaces(routes),
    ]),
    preapproved: routes.some(({ effect }) => effect === "post")
      ? ["messages_send"]
      : [],
    reads: unique(
      declaredReads(trigger.when).filter((read) =>
        destinations.every((destination) =>
          canSeeId(rosters, read, destination)
        )
      )
    ),
    routes,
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
  let title = "";
  let used = 0;
  for (const { segment } of GRAPHEMES.segment(firstLine(report))) {
    used += codePointsIn(segment);
    if (used > TITLE_CODE_POINTS) {
      break;
    }
    title += segment;
  }
  return title;
};
