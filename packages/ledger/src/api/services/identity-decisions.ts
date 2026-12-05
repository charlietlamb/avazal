import { Effect } from "effect";
import { LinkStore } from "../../links/store/link-store";
import type { ActorKey } from "../../schema/envelope";
import type { IdentityAssertion } from "../../schema/identity";
import type { PersonId } from "../../schema/ids";
import { Caller } from "../caller";
import { HUMAN_METHOD } from "./link-decisions";
import { asViewer } from "./viewer-of";

interface Join {
  readonly actor: ActorKey;
  readonly personId: PersonId;
}

type Verdict = "confirmed" | "rejected";

const decide = (joins: readonly (Join & { readonly tier: Verdict })[]) =>
  Effect.gen(function* () {
    const caller = yield* Caller;
    const store = yield* LinkStore;
    const assertions = joins.map(
      (join): IdentityAssertion => ({
        ...join,
        op: "assert",
        confidence: 1,
        method: HUMAN_METHOD,
        decidedBy: caller.person,
      })
    );
    const written = yield* store.identify(caller.orgId, assertions);
    return yield* Effect.forEach(joins, ({ actor, personId }, index) =>
      Effect.map(
        Effect.orDie(Effect.fromNullable(written[index])),
        (outcome) => ({
          actor,
          personId,
          outcome,
        })
      )
    );
  });

const one = (join: Join, tier: Verdict) =>
  decide([{ ...join, tier }]).pipe(
    Effect.flatMap(([decided]) => Effect.fromNullable(decided)),
    Effect.orDie
  );

export const decideJoin = Effect.fn("IdentityDecisions.decide")(
  (input: Join & { readonly decision: "confirm" | "reject" }) =>
    one(input, input.decision === "confirm" ? "confirmed" : "rejected")
);

export const linkJoin = Effect.fn("IdentityDecisions.link")((join: Join) =>
  one(join, "confirmed")
);

export const unlinkJoin = Effect.fn("IdentityDecisions.unlink")((join: Join) =>
  one(join, "rejected")
);

export const mergePeople = Effect.fn("IdentityDecisions.merge")(
  function* (input: { readonly from: PersonId; readonly into: PersonId }) {
    const store = yield* LinkStore;
    const joins = yield* asViewer(store.identities({ person: input.from }));
    const moved = yield* decide(
      joins.flatMap(({ actor }) => [
        { actor, personId: input.from, tier: "rejected" as const },
        { actor, personId: input.into, tier: "confirmed" as const },
      ])
    );
    return {
      ...input,
      moved: moved.filter(({ personId }) => personId === input.into),
    };
  }
);
