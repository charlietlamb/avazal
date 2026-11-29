import {
  type Envelope,
  nextRunState,
  type RunState,
} from "@avazal/schema/agents/runs/events";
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
