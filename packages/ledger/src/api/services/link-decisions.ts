import { Effect, Schema } from "effect";
import { LinkStore } from "../../links/store/link-store";
import { EventId } from "../../schema/ids";
import type { LinkAssertion } from "../../schema/link";
import type {
  LinkDecide,
  LinkDecided,
  LinkDecision,
} from "../../schema/links-list";
import { EventStore } from "../../store/event-store";
import { Caller } from "../caller";
import { asViewer } from "./viewer-of";

export const HUMAN_METHOD = "decision";
const HUMAN_VERSION = "human";

const rows: Record<LinkDecision, Pick<LinkAssertion, "op" | "tier">> = {
  confirm: { op: "assert", tier: "confirmed" },
  reject: { op: "assert", tier: "rejected" },
  undo: { op: "retract", tier: "confirmed" },
};

const isEvent = Schema.is(EventId);

export const decideLink = Effect.fn("LinkDecisions.decide")(function* (
  input: LinkDecide
) {
  const caller = yield* Caller;
  const store = yield* LinkStore;
  const events = yield* EventStore;
  yield* Effect.forEach([input.from, input.to].filter(isEvent), (id) =>
    asViewer(events.event({ id, format: "concise" }))
  );
  const outcome = yield* store
    .assert(caller.orgId, [
      {
        from: input.from,
        to: input.to,
        rel: input.rel,
        ...rows[input.decision],
        confidence: 1,
        method: HUMAN_METHOD,
        linkerVersion: HUMAN_VERSION,
        evidence: [],
        decidedBy: caller.person,
      },
    ])
    .pipe(
      Effect.catchTag("BatchTooLarge", Effect.die),
      Effect.flatMap(([written]) => Effect.orDie(Effect.fromNullable(written)))
    );
  return { ...input, outcome } satisfies LinkDecided;
});
