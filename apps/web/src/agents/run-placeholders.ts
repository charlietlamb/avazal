import type { RunState } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { groupRuns } from "@/agents/run-sections";

const AT = new Date(0);

const ROWS: readonly (readonly [RunState, string])[] = [
  ["needs_input", "Placeholder run waiting on you"],
  ["needs_input", "Placeholder run asking"],
  ["working", "Placeholder running task"],
  ["working", "Placeholder run working"],
  ["review", "Placeholder idle run with a title"],
  ["review", "Placeholder idle run"],
  ["review", "Placeholder idle run title long"],
  ["review", "Placeholder idle"],
  ["review", "Placeholder idle run one"],
];

export const PLACEHOLDER_SECTIONS = groupRuns(
  ROWS.map(
    ([state, title], index): RunView => ({
      id: AgentRunId.make(`arun_placeholder_${index}`),
      harness: "fake",
      connectionId: null,
      access: "key",
      deviceId: null,
      title,
      target: null,
      state,
      externalUrl: null,
      replyId: null,
      source: { _tag: "Direct" },
      bound: false,
      requesterId: "",
      lastSeq: 0,
      createdAt: AT,
      updatedAt: AT,
    })
  )
);
