import type {
  SharedHost,
  SharedPlace,
  SlackSeat,
} from "@avazal/access/repositories/shared-places";
import type { SharedCard, SharedTarget } from "@avazal/schema/shared/api";
import { Option } from "effect";

export interface SharedReach {
  readonly host: SharedHost;
  readonly place: SharedPlace;
  readonly seat: Option.Option<SlackSeat>;
}

export const placeIn = (
  places: readonly SharedPlace[],
  organizationId: string
) =>
  Option.fromNullable(
    places.find((place) => place.organizationId === organizationId)
  );

export const reachOf = (
  place: SharedPlace,
  seats: readonly SlackSeat[]
): Option.Option<SharedReach> => {
  const seat = Option.fromNullable(
    seats.find((candidate) => candidate.workspaceId === place.workspaceId)
  );
  const inRoster = Option.flatMap(seat, ({ memberExternalId }) =>
    Option.fromNullable(
      place.hosts.find((host) => host.roster.has(memberExternalId))
    )
  );
  const publicHost = Option.exists(seat, ({ guest }) => guest)
    ? Option.none<SharedHost>()
    : Option.fromNullable(place.hosts.find((host) => host.kind === "channel"));
  return Option.orElse(inRoster, () => publicHost).pipe(
    Option.map((host) => ({ host, place, seat }))
  );
};

export const sharerSlackUrlOf = (place: SharedPlace) =>
  Option.map(
    place.sharerId,
    (sharer) =>
      `https://slack.com/app_redirect?${new URLSearchParams({ team: place.workspaceExternalId, channel: sharer })}`
  );

const sourceOf = (place: SharedPlace): SharedCard["source"] => {
  const open = place.hosts.find((host) => host.kind === "channel");
  if (open !== undefined) {
    return { _tag: "Channel", name: open.name ?? "a channel" };
  }
  return place.hosts.length === 0 ? undefined : { _tag: "Private" };
};

export const cardOf = (
  state: SharedCard["state"],
  target: SharedTarget,
  place: SharedPlace
): SharedCard => {
  const source = sourceOf(place);
  return {
    state,
    kind: target._tag === "List" ? "list" : "item",
    workspaceName: place.workspaceName,
    ...Option.match(place.sharerName, {
      onNone: () => ({}),
      onSome: (sharerName) => ({ sharerName }),
    }),
    ...(source === undefined ? {} : { source }),
    ...(state === "denied"
      ? Option.match(sharerSlackUrlOf(place), {
          onNone: () => ({}),
          onSome: (sharerSlackUrl) => ({ sharerSlackUrl }),
        })
      : {}),
  };
};
