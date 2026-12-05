import { Effect } from "effect";
import { LinkStore } from "../../links/store/link-store";
import type { ActorKey } from "../../schema/envelope";
import type { PersonId } from "../../schema/ids";
import type { PeopleMerge } from "../../schema/people-list";
import { Caller } from "../caller";
import { HUMAN_METHOD } from "./link-decisions";

interface Join {
  readonly actor: ActorKey;
  readonly personId: PersonId;
}

const decide = (join: Join, tier: "confirmed" | "rejected") =>
  Effect.gen(function* () {
    const caller = yield* Caller;
    const store = yield* LinkStore;
    const [outcome] = yield* store.identify(caller.orgId, [
      {
        ...join,
        tier,
        op: "assert",
        confidence: 1,
        method: HUMAN_METHOD,
        decidedBy: caller.person,
      },
    ]);
    return {
      ...join,
      outcome: yield* Effect.orDie(Effect.fromNullable(outcome)),
    };
  });

export const decideJoin = Effect.fn("IdentityDecisions.decide")(
  (input: Join & { readonly decision: "confirm" | "reject" }) =>
    decide(
      { actor: input.actor, personId: input.personId },
      input.decision === "confirm" ? "confirmed" : "rejected"
    )
);

export const linkJoin = Effect.fn("IdentityDecisions.link")((join: Join) =>
  decide(join, "confirmed")
);

export const unlinkJoin = Effect.fn("IdentityDecisions.unlink")((join: Join) =>
  decide(join, "rejected")
);

export const mergePeople = Effect.fn("IdentityDecisions.merge")(function* (
  pair: PeopleMerge
) {
  const caller = yield* Caller;
  const store = yield* LinkStore;
  const moved = yield* store.merge(caller.orgId, pair, {
    method: HUMAN_METHOD,
    decidedBy: caller.person,
  });
  return { from: pair.from, into: pair.into, moved };
});
