import { expect, test } from "bun:test";
import { AGENT_DEADLINES, overdueRuns } from "../src/agent/eve-watch";

const NOW = 1_000_000_000;

test("a turn or tool call past its deadline names its run once", () => {
  expect(
    overdueRuns(
      [
        { kind: "turn", runId: "wrun_slow_turn", since: NOW - 3 * 60_000 - 1 },
        { kind: "turn", runId: "wrun_fresh_turn", since: NOW - 60_000 },
        { kind: "call", runId: "wrun_slow_call", since: NOW - 91_000 },
        { kind: "call", runId: "wrun_slow_turn", since: NOW - 91_000 },
        { kind: "call", runId: "wrun_fresh_call", since: NOW - 89_000 },
      ],
      NOW,
      AGENT_DEADLINES
    )
  ).toEqual(new Set(["wrun_slow_turn", "wrun_slow_call"]));
});
