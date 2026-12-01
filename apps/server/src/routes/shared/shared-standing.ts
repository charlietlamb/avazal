import type { Membership } from "@avazal/auth/membership/membership";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  Guest,
  OrganizationId,
  type Session,
  type UserId,
} from "@avazal/schema/principal";
import type {
  SharedCard,
  SharedRole,
  SharedVisitor,
} from "@avazal/schema/shared/api";
import { Array as Arr, type Context, Effect, Option } from "effect";
import type {
  makeSharedPlaces,
  SharedPlace,
  SlackSeat,
} from "../../repositories/shared-places";
import type { CanvasSnapshotsShape } from "./canvas-snapshots";
import { reachOf, type SharedReach } from "./shared-access";

export interface SharedWriter {
  readonly conversationId: ConversationId;
  readonly session: Session;
}

export interface SharedVisit {
  readonly reach: SharedReach;
  readonly role: SharedRole;
  readonly writer: Option.Option<SharedWriter>;
}

export interface Standing {
  readonly closed: SharedCard["state"];
  readonly place: SharedPlace;
  readonly visit: Option.Option<SharedVisit>;
}

interface StandingDeps {
  readonly membership: Context.Tag.Service<typeof Membership>;
  readonly places: Effect.Effect.Success<typeof makeSharedPlaces>;
  readonly snapshots: CanvasSnapshotsShape;
}

type Found = Arr.NonEmptyReadonlyArray<SharedPlace>;

const MEMBER: SharedRole = { _tag: "Member" };

const LINK: SharedRole = { _tag: "Link" };

export const makeSharedStanding = ({
  membership,
  places,
  snapshots,
}: StandingDeps) => {
  const memberOf = (userId: UserId, organizationId: string) =>
    membership.lookup(userId, OrganizationId.make(organizationId));

  const homeOf = (userId: UserId, found: readonly SharedPlace[]) =>
    Effect.map(
      Effect.forEach(
        found,
        (place) =>
          Effect.map(memberOf(userId, place.organizationId), Option.as(place)),
        { concurrency: "unbounded" }
      ),
      (homes) => Arr.head(Arr.getSomes(homes))
    );

  const asMember = (userId: UserId, home: SharedPlace) =>
    Effect.map(
      places.seats(userId),
      (seats): Standing => ({
        closed: "denied",
        place: home,
        visit: Option.map(reachOf(home, seats), (reach) => ({
          reach,
          role: MEMBER,
          writer: Option.exists(reach.seat, (seat) => seat.connected)
            ? Option.some({
                conversationId: reach.host.id,
                session: { organizationId: home.organizationId, userId },
              })
            : Option.none(),
        })),
      })
    );

  const partnerWriter = (userId: UserId, reach: SharedReach, seat: SlackSeat) =>
    Effect.flatMap(
      places.partnerRoute(userId, reach.place, reach.host, seat),
      Option.match({
        onNone: () => Effect.succeedNone,
        onSome: (route) =>
          Effect.map(
            memberOf(userId, route.organizationId),
            Option.as<SharedWriter>({
              conversationId: route.conversationId,
              session: { organizationId: route.organizationId, userId },
            })
          ),
      })
    );

  const asGuest = (guest: Guest, found: Found) =>
    Effect.flatMap(places.seats(guest.userId), (seats) => {
      const asGuests = seats.map((seat) => ({
        ...seat,
        connected: false,
        guest: true,
      }));
      const seated = Arr.findFirst(found, (place) =>
        Option.flatMap(reachOf(place, asGuests), (reach) =>
          Option.map(reach.seat, (seat) => ({ reach, seat }))
        )
      );
      return Option.match(seated, {
        onNone: () =>
          Effect.succeed<Standing>({
            closed: "request",
            place: found[0],
            visit: Option.none(),
          }),
        onSome: ({ reach, seat }) =>
          Effect.zipWith(
            places.teamName(reach.place, seat),
            partnerWriter(guest.userId, reach, seat),
            (teamName, writer): Standing => ({
              closed: "request",
              place: reach.place,
              visit: Option.some({
                reach,
                role: { _tag: "Guest", teamName },
                writer,
              }),
            }),
            { concurrent: true }
          ),
      });
    });

  const standing = (visitor: SharedVisitor, found: Found) => {
    if (visitor._tag === "SignedOut") {
      return Effect.succeed<Standing>({
        closed: "sign_in",
        place: found[0],
        visit: Option.none(),
      });
    }
    const { userId } = visitor.session;
    const guest = asGuest(Guest.make({ userId }), found);
    return Effect.flatMap(
      homeOf(userId, found),
      Option.match({
        onNone: () => guest,
        onSome: (home) =>
          Effect.flatMap(asMember(userId, home), (member) =>
            Option.isSome(member.visit)
              ? Effect.succeed(member)
              : Effect.map(guest, (seated) =>
                  Option.isSome(seated.visit) ? seated : member
                )
          ),
      })
    );
  };

  const asLink = (found: Found, token: string) =>
    Effect.map(
      Effect.forEach(found, (place) =>
        Effect.map(snapshots.linkGrant(place, token), (grant) =>
          Option.flatMap(grant, () =>
            Option.fromNullable(
              place.hosts.find((host) => host.kind === "channel") ??
                place.hosts[0]
            )
          ).pipe(Option.map((host) => ({ host, place })))
        )
      ),
      (linked) =>
        Option.map(
          Arr.head(Arr.getSomes(linked)),
          ({ host, place }): Standing => ({
            closed: "sign_in",
            place,
            visit: Option.some({
              reach: { host, place, seat: Option.none() },
              role: LINK,
              writer: Option.none(),
            }),
          })
        )
    );

  const canvasStanding = (
    visitor: SharedVisitor,
    found: Found,
    link: string | undefined
  ) =>
    Effect.flatMap(standing(visitor, found), (seen) =>
      Option.isSome(seen.visit) || link === undefined
        ? Effect.succeed(seen)
        : Effect.map(
            asLink(found, link),
            Option.getOrElse(() => seen)
          )
    );

  return { canvasStanding, standing };
};
