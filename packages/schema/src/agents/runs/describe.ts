import { isFinal, type RunState, type StepKind } from "./events";
import type { Step, Transcript } from "./transcript";

const COUNTED: ReadonlyArray<readonly [StepKind, (count: number) => string]> = [
  ["read", (n) => `read ${n} ${n === 1 ? "file" : "files"}`],
  ["search", (n) => `ran ${n} ${n === 1 ? "search" : "searches"}`],
  ["run", (n) => `ran ${n} ${n === 1 ? "command" : "commands"}`],
  ["edit", (n) => `edited ${n} ${n === 1 ? "file" : "files"}`],
  ["web", (n) => `opened ${n} ${n === 1 ? "page" : "pages"}`],
  ["tool", (n) => `used ${n} ${n === 1 ? "tool" : "tools"}`],
];

const SECOND = 1000;
const MINUTE = 60;
const HOUR = 60;

export const elapsed = (from: Date, to: Date) => {
  const seconds = Math.max(
    0,
    Math.round((to.getTime() - from.getTime()) / SECOND)
  );
  if (seconds < MINUTE) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / MINUTE);
  if (minutes < HOUR) {
    return `${minutes}m`;
  }
  return `${Math.floor(minutes / HOUR)}h ${minutes % HOUR}m`;
};

const STEP_VERB: Readonly<Record<StepKind, string>> = {
  read: "Read",
  search: "Searched",
  run: "Ran",
  edit: "Edited",
  web: "Opened",
  tool: "Used",
};

const ACTIVE_VERB: Readonly<Record<StepKind, string>> = {
  read: "Reading",
  search: "Searching",
  run: "Running",
  edit: "Editing",
  web: "Opening",
  tool: "Using",
};

export const stepVerb = (step: Step) =>
  (step.outcome === "running" ? ACTIVE_VERB : STEP_VERB)[step.kind];

export const describeSteps = (steps: readonly Step[]) =>
  COUNTED.flatMap(([kind, phrase]) => {
    const count = steps.filter((step) => step.kind === kind).length;
    return count === 0 ? [] : [phrase(count)];
  }).join(", ");

export const STATE_LABEL: Readonly<Record<RunState, string>> = {
  queued: "Queued",
  working: "Running",
  needs_input: "Needs you",
  review: "Ready for review",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

const firstLine = (text: string) => text.trim().split("\n")[0] ?? "";

export const summaryLine = (transcript: Transcript) => {
  const question = isFinal(transcript.state)
    ? undefined
    : transcript.parts.findLast(
        (part) => part._tag === "Question" && part.answer === null
      );
  if (question?._tag === "Question") {
    return firstLine(question.text);
  }
  const text = transcript.parts.findLast((part) => part._tag === "Text");
  return text?._tag === "Text"
    ? firstLine(text.text)
    : STATE_LABEL[transcript.state];
};
