import { isFinal, type RunState, type StepKind } from "./events";
import type { Step, Transcript, TranscriptPart } from "./transcript";

const STEPS_SHOWN = 3;
const STEP_LENGTH = 60;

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
  queued: "Starting",
  working: "Running",
  needs_input: "Needs you",
  review: "Ready for review",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

const CODE_FENCE = "```";

const firstLine = (text: string) => {
  let fenced = false;
  let code = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith(CODE_FENCE)) {
      fenced = !fenced;
    } else if (line !== "" && !fenced) {
      return line;
    } else if (code === "") {
      code = line;
    }
  }
  return code;
};

export const oneLine = (text: string, max: number) => {
  const line = firstLine(text);
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const latestLine = (text: string, max: number) => {
  const line =
    text
      .split("\n")
      .map((raw) => raw.trim())
      .findLast((raw) => raw !== "" && !raw.startsWith(CODE_FENCE)) ?? "";
  return line.length > max ? `…${line.slice(1 - max)}` : line;
};

export const isBusy = (state: RunState) =>
  state === "queued" || state === "working";

export const isLive = (state: RunState) =>
  isBusy(state) || state === "needs_input";

export const latestPart = <T extends TranscriptPart["_tag"]>(
  transcript: Transcript,
  tag: T
) =>
  transcript.parts.findLast(
    (part): part is Extract<TranscriptPart, { _tag: T }> => part._tag === tag
  );

export const openQuestion = (transcript: Transcript) => {
  const question = latestPart(transcript, "Question");
  return question?.answer === null ? question : undefined;
};

export const askingNow = (transcript: Transcript) =>
  transcript.state === "needs_input" ? openQuestion(transcript) : undefined;

export const stepText = (step: Step) =>
  `${stepVerb(step)} ${oneLine(step.title, STEP_LENGTH)}`.trim();

export const transcriptSteps = (transcript: Transcript) =>
  transcript.parts.flatMap((part) => (part._tag === "Steps" ? part.steps : []));

export const recentSteps = (transcript: Transcript) =>
  transcriptSteps(transcript).slice(-STEPS_SHOWN);

export const summaryLine = (transcript: Transcript) => {
  const question = isFinal(transcript.state)
    ? undefined
    : openQuestion(transcript);
  if (question !== undefined) {
    return firstLine(question.text);
  }
  if (transcript.state !== "done" && transcript.reason !== null) {
    return transcript.reason;
  }
  const text = latestPart(transcript, "Text");
  return text === undefined
    ? STATE_LABEL[transcript.state]
    : firstLine(text.text);
};

const isActing = (part: TranscriptPart | undefined) =>
  part?._tag === "Steps" &&
  part.steps.some((step) => step.outcome === "running");

const streamingText = (transcript: Transcript) => {
  const last = transcript.parts.at(-1);
  return last?._tag === "Text" && last.streaming ? last : undefined;
};

export const waitingLine = (transcript: Transcript) => {
  if (!isBusy(transcript.state)) {
    return;
  }
  if (transcript.state === "queued") {
    return "Starting…";
  }
  return isActing(transcript.parts.at(-1)) ||
    streamingText(transcript) !== undefined
    ? undefined
    : "Thinking…";
};

export const activityLine = (transcript: Transcript) => {
  const text = isBusy(transcript.state) ? streamingText(transcript) : undefined;
  return text === undefined
    ? waitingLine(transcript)
    : latestLine(text.text, STEP_LENGTH) || "Writing…";
};

export const liveLine = (transcript: Transcript) => {
  const question = askingNow(transcript);
  if (question !== undefined) {
    return oneLine(question.text, STEP_LENGTH);
  }
  const activity = activityLine(transcript);
  if (activity !== undefined) {
    return activity;
  }
  const step = recentSteps(transcript).at(-1);
  return step === undefined ? STATE_LABEL[transcript.state] : stepText(step);
};
