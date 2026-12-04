import {
  nextRunState,
  type RunState,
} from "@avazal/harnesses/schema/run-state";
import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import type { RunOutcome } from "@avazal/schema/agents/runs/run";
import type { RunNoticeOutcome } from "@avazal/schema/ambient/effects";
import { Array as Arr, Option } from "effect";

export interface SettledOutcome {
  readonly outcome: RunNoticeOutcome;
  readonly seq: number;
}

const OUTCOMES: Readonly<Partial<Record<RunState, RunNoticeOutcome>>> = {
  needs_input: "asks",
  review: "finished",
  done: "finished",
  failed: "failed",
};

export const outcomeOf = (state: RunState) =>
  Option.fromNullable(OUTCOMES[state]);

type EventOf<T extends RunEvent["_tag"]> = Extract<
  RunEvent,
  { readonly _tag: T }
>;

const lastOf = <T extends RunEvent["_tag"]>(
  events: readonly RunEvent[],
  tag: T,
  keep: (event: EventOf<T>) => boolean
) =>
  events.findLast(
    (event): event is EventOf<T> =>
      event._tag === tag && keep(event as EventOf<T>)
  );

export const NO_REASON = "The agent stopped without saying why.";

export const runOutcomeOf = (events: readonly RunEvent[]): RunOutcome => {
  const report = lastOf(events, "Reported", () => true);
  const failed = lastOf(
    events,
    "StateChanged",
    ({ state }) => state === "failed"
  );
  const step = lastOf(
    events,
    "StepFinished",
    ({ outcome }) => outcome === "failed"
  );
  const reportFailed = report?.status === "failed";
  return {
    summary: report?.summary || null,
    outputs: report?.outcomes ?? [],
    failure:
      failed === undefined && !reportFailed
        ? null
        : {
            reason:
              failed?.detail ||
              (reportFailed ? report.summary : "") ||
              NO_REASON,
            detail: step?.summary || step?.title || null,
          },
  };
};

export const settledOutcomes = (
  previous: RunState,
  envelopes: readonly Envelope[]
): readonly SettledOutcome[] => {
  const [, settled] = Arr.mapAccum(
    envelopes,
    previous,
    (state, { event, seq }) => {
      if (event._tag !== "StateChanged") {
        return [state, Option.none<SettledOutcome>()];
      }
      const next = nextRunState(state, event.state);
      const before = outcomeOf(state);
      return [
        next,
        outcomeOf(next).pipe(
          Option.filter((outcome) => !Option.contains(before, outcome)),
          Option.map((outcome) => ({ outcome, seq }))
        ),
      ];
    }
  );
  return Arr.getSomes(settled);
};
