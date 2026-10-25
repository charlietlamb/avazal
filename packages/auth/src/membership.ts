import { Database } from "@avazal/db/client";
import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import {
  Member,
  type OrganizationId,
  type UserId,
} from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { Auth } from "./auth";
import {
  findMember,
  type MemberRow,
  makeEnsureMembership,
  makeResolveMember,
} from "./ensure-membership";

export interface MembershipShape {
  readonly lookup: (
    userId: UserId,
    organizationId: OrganizationId
  ) => Effect.Effect<Option.Option<Member>>;
  readonly resolve: (
    userId: UserId,
    active: Option.Option<OrganizationId>
  ) => Effect.Effect<Option.Option<Member>>;
}

export class Membership extends Context.Tag("@avazal/auth/Membership")<
  Membership,
  MembershipShape
>() {}

const decodeMember = Schema.decodeUnknownOption(Member);

const toMember = (userId: UserId, row: MemberRow | undefined) =>
  Option.flatMap(Option.fromNullable(row), (found) =>
    decodeMember({
      _tag: "Member",
      userId,
      organizationId: found.organizationId,
      memberId: found.id,
      role: parseOrganizationRole(found.role),
    })
  );

export const MembershipLive = Layer.effect(
  Membership,
  Effect.gen(function* () {
    const db = yield* Database;
    const auth = yield* Auth;
    const resolveMember = makeResolveMember(
      db,
      makeEnsureMembership(db, () => auth.api)
    );

    const lookup = Effect.fn("Membership.lookup")(
      function* (userId: UserId, organizationId: OrganizationId) {
        const row = yield* Effect.promise(() =>
          findMember(db, userId, organizationId)
        );
        return toMember(userId, row);
      },
      (effect, userId, organizationId) =>
        Effect.annotateLogs(effect, { userId, organizationId })
    );

    const resolve = Effect.fn("Membership.resolve")(
      function* (userId: UserId, active: Option.Option<OrganizationId>) {
        const row = yield* Effect.promise(() =>
          resolveMember(userId, Option.getOrUndefined(active))
        );
        return toMember(userId, row);
      },
      (effect, userId) => Effect.annotateLogs(effect, { userId })
    );

    return Membership.of({ lookup, resolve });
  })
);
