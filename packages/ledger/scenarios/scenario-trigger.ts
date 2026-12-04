import { Effect } from "effect";
import type { LedgerEvent } from "../src/event";
import { EventStore, Viewer } from "../src/store";
import type { Scenario } from "./corpus/scenario";
import { isTrustedLink } from "./projection/projection-schema";
import type { makeScenarioProjection } from "./projection/scenario-projection";
import { recordFire } from "./scenario-ledger";

type Projection = Effect.Effect.Success<
  ReturnType<typeof makeScenarioProjection>
>;
type Snapshot = Effect.Effect.Success<ReturnType<Projection["snapshot"]>>;
type Scope = Parameters<typeof recordFire>[0];
export interface Accepted {
  readonly delivery: string;
  readonly event: LedgerEvent;
}

const touches = (event: LedgerEvent, work: Snapshot["workItems"][number]) =>
  work.members.includes(event.subject) ||
  work.sharedTouches.includes(event.subject);

const ask = /^(?:can|could|would) (?:we|you)\b|^please\b/iu;
const afterLastCommit = (
  work: Snapshot["workItems"][number],
  accepted: readonly Accepted[],
  close: LedgerEvent
) => {
  const members = accepted.filter(({ event }) =>
    work.members.includes(event.subject)
  );
  const lastCommit = members
    .filter(
      ({ event }) =>
        event.type === "github.commit.pushed" ||
        event.type === "github.pull_request.synchronize"
    )
    .reduce(
      (latest, { event }) => Math.max(latest, Date.parse(event.occurredAt)),
      0
    );
  return members
    .filter(({ event }) => {
      const time = Date.parse(event.occurredAt);
      return (
        event.type.startsWith("slack.message.") &&
        ask.test(event.text ?? "") &&
        time > lastCommit &&
        time <= Date.parse(close.occurredAt)
      );
    })
    .map(({ delivery }) => delivery);
};

const trustedRequirements = (
  required: NonNullable<NonNullable<Scenario["triggers"]>[number]["requires"]>,
  snapshot: Snapshot,
  works: Snapshot["workItems"]
) =>
  required.every(
    (edge) =>
      snapshot.links.some(
        (link) =>
          link.rel !== "mentions" &&
          isTrustedLink(link) &&
          link.rel === edge.rel &&
          link.fromSubject === edge.from &&
          link.toSubject === edge.to
      ) &&
      works.some(
        (work) =>
          work.members.includes(edge.from) && work.members.includes(edge.to)
      )
  );

const matchTrigger = (
  trigger: NonNullable<Scenario["triggers"]>[number],
  event: LedgerEvent,
  snapshot: Snapshot,
  closed: Snapshot["workItems"],
  currentWork: Snapshot["workItems"]
) => {
  const isClose = trigger.eventType === "avazal.work.closed";
  const eventMatches = isClose
    ? closed.length > 0
    : trigger.eventType === event.type;
  const trusted = trustedRequirements(
    trigger.requires ?? [],
    snapshot,
    isClose ? closed : currentWork
  );
  const matched =
    eventMatches &&
    trusted &&
    (trigger.subject === undefined || trigger.subject === event.subject);
  return { matched, eventMatches, trusted };
};

export const makeTriggerProbe = (
  scope: Scope,
  scenario: Scenario,
  orgId: string
) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const fired: { trigger: string; delivery: string }[] = [];
    const closeAsks: {
      workSubject: string;
      delivery: string;
      open: readonly string[];
    }[] = [];
    const evaluate = (
      accepted: readonly Accepted[],
      current: Accepted,
      snapshot: Snapshot,
      created: boolean
    ) =>
      Effect.gen(function* () {
        const { event, delivery } = current;
        const currentWork = snapshot.workItems.filter((work) =>
          touches(event, work)
        );
        const closed = currentWork.filter(
          ({ lifecycle }) =>
            lifecycle.state === "closed" && lifecycle.closedAtSeq === event.seq
        );
        const native = yield* store
          .matchDeploy(event)
          .pipe(Effect.provideService(Viewer, { orgId }));
        if (created) {
          for (const work of closed) {
            closeAsks.push({
              workSubject: event.subject,
              delivery,
              open: afterLastCommit(work, accepted, event),
            });
          }
        }
        const considered = yield* Effect.forEach(
          scenario.triggers ?? [],
          (trigger) =>
            Effect.gen(function* () {
              const { matched, eventMatches, trusted } = matchTrigger(
                trigger,
                event,
                snapshot,
                closed,
                currentWork
              );
              const emitted = matched
                ? yield* recordFire(scope, trigger.id, event.id)
                : false;
              if (emitted) {
                fired.push({ trigger: trigger.id, delivery });
              }
              return {
                trigger: trigger.id,
                eventMatches,
                trusted,
                matched,
                emitted,
              };
            })
        );
        return { native, considered };
      });
    return { evaluate, fired, closeAsks };
  });
