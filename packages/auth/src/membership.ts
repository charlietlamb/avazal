import { Database } from "@avazal/db/client";
import { Context, Effect, Layer } from "effect";
import { Auth } from "./auth";
import {
  makeEnsureMembership,
  makeResolveOrganization,
} from "./ensure-membership";

export interface MembershipShape {
  readonly resolve: (
    userId: string,
    activeOrganizationId: string | null | undefined
  ) => Effect.Effect<string | undefined>;
}

export class Membership extends Context.Tag("@avazal/auth/Membership")<
  Membership,
  MembershipShape
>() {}

export const MembershipLive = Layer.effect(
  Membership,
  Effect.gen(function* () {
    const db = yield* Database;
    const auth = yield* Auth;
    const resolve = makeResolveOrganization(
      db,
      makeEnsureMembership(db, () => auth.api)
    );
    return Membership.of({
      resolve: (userId, activeOrganizationId) =>
        Effect.promise(() => resolve(userId, activeOrganizationId)).pipe(
          Effect.withSpan("Membership.resolve"),
          Effect.annotateLogs({ userId })
        ),
    });
  })
);
