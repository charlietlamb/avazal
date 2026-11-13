import type { StepKind } from "@avazal/schema/agents/runs/events";

const KINDS: ReadonlyArray<readonly [RegExp, StepKind]> = [
  [/web|fetch|browse|url/i, "web"],
  [/bash|shell|exec|terminal|command/i, "run"],
  [/grep|glob|search|find/i, "search"],
  [/edit|write|patch|replace|create/i, "edit"],
  [/read|view|open|cat/i, "read"],
];

export const stepKind = (tool: string): StepKind =>
  KINDS.find(([pattern]) => pattern.test(tool))?.[1] ?? "tool";
