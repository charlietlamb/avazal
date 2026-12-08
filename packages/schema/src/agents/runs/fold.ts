import {
  isFinal,
  nextRunState,
  type RunState,
} from "@avazal/harnesses/schema/run-state";
import { Match } from "effect";
import type { Envelope, Outcome, RunEvent } from "./events";
import type {
  PullRequestPart,
  ReportPart,
  RunArtifact,
  RunUsage,
  Step,
  StepsPart,
  Transcript,
  TranscriptPart,
} from "./transcript";

const OUTPUT_LIMIT = 8000;
const LONE_LOW = /^[\uDC00-\uDFFF]/;

const tail = (text: string) => {
  const kept = text.slice(-OUTPUT_LIMIT);
  return LONE_LOW.test(kept) ? kept.slice(1) : kept;
};

type Parts = readonly TranscriptPart[];

const closeSteps = (parts: Parts, at: Date): Parts => {
  const last = parts.at(-1);
  return last?._tag === "Steps" && last.endedAt === null
    ? [...parts.slice(0, -1), { ...last, endedAt: at }]
    : parts;
};

const append = (parts: Parts, part: TranscriptPart, at: Date): Parts => [
  ...closeSteps(parts, at),
  part,
];

const replace = <Tag extends TranscriptPart["_tag"]>(
  parts: Parts,
  tag: Tag,
  id: string,
  update: (part: Extract<TranscriptPart, { _tag: Tag }>) => TranscriptPart
): Parts | null => {
  const index = parts.findLastIndex(
    (part) => part._tag === tag && part.id === id
  );
  if (index === -1) {
    return null;
  }
  const next = [...parts];
  next[index] = update(parts[index] as Extract<TranscriptPart, { _tag: Tag }>);
  return next;
};

const holds = (stepId: string) => (part: TranscriptPart) =>
  part._tag === "Steps" && part.steps.some((step) => step.id === stepId);

const updateStep = (
  parts: Parts,
  stepId: string,
  update: (step: Step) => Step
): Parts => {
  const index = parts.findLastIndex(holds(stepId));
  if (index === -1) {
    return parts;
  }
  const group = parts[index] as StepsPart;
  const next = [...parts];
  next[index] = {
    ...group,
    steps: group.steps.map((step) =>
      step.id === stepId ? update(step) : step
    ),
  };
  return next;
};

const startStep = (parts: Parts, step: Step, at: Date): Parts => {
  if (parts.some(holds(step.id))) {
    return parts;
  }
  const last = parts.at(-1);
  if (last?._tag === "Steps" && last.endedAt === null) {
    return [...parts.slice(0, -1), { ...last, steps: [...last.steps, step] }];
  }
  return append(
    parts,
    { _tag: "Steps", id: step.id, steps: [step], startedAt: at, endedAt: null },
    at
  );
};

const settleStep = (step: Step, state: RunState): Step =>
  step.outcome === "running" && isFinal(state)
    ? { ...step, outcome: state === "done" ? "ok" : "failed" }
    : step;

const settlePart = (part: TranscriptPart, state: RunState): TranscriptPart =>
  Match.value(part).pipe(
    Match.tag("Text", (text) =>
      text.streaming ? { ...text, streaming: false } : text
    ),
    Match.tag("Steps", (group) => ({
      ...group,
      steps: group.steps.map((step) => settleStep(step, state)),
    })),
    Match.orElse(() => part)
  );

const settle = (parts: Parts, at: Date, state: RunState): Parts =>
  closeSteps(
    parts.map((part) => settlePart(part, state)),
    at
  );

const withOutcome = (
  outcomes: readonly Outcome[],
  { url, title }: Pick<PullRequestPart, "url" | "title">
): readonly Outcome[] =>
  outcomes.some((outcome) => outcome.url === url)
    ? outcomes
    : [...outcomes, { label: title ?? url, url }];

const pullRequestsOf = (parts: Parts) =>
  parts.filter((part): part is PullRequestPart => part._tag === "PullRequest");

const report = (parts: Parts, part: ReportPart, at: Date): Parts =>
  append(
    parts.filter((existing) => existing._tag !== "Report"),
    {
      ...part,
      outcomes: pullRequestsOf(parts).reduce(withOutcome, part.outcomes),
    },
    at
  );

const LATE: ReadonlySet<RunEvent["_tag"]> = new Set([
  "Asked",
  "StepStarted",
  "StepOutput",
]);

const isEcho = (parts: Parts, text: string) =>
  parts.some(
    (part) =>
      part._tag === "User" &&
      part.via !== "vendor" &&
      part.text.trim() === text.trim()
  );

const foldParts = (parts: Parts, event: RunEvent, at: Date): Parts =>
  Match.valueTags(event, {
    TextDelta: ({ partId, delta }) =>
      replace(parts, "Text", partId, (part) => ({
        ...part,
        text: part.text + delta,
      })) ??
      append(
        parts,
        { _tag: "Text", id: partId, text: delta, streaming: true },
        at
      ),
    TextDone: ({ partId, text }) =>
      replace(parts, "Text", partId, (part) => ({
        ...part,
        text,
        streaming: false,
      })) ??
      append(parts, { _tag: "Text", id: partId, text, streaming: false }, at),
    StepStarted: ({ stepId, kind, title, detail }) =>
      startStep(
        parts,
        {
          id: stepId,
          kind,
          title,
          detail: detail ?? null,
          output: "",
          outcome: "running",
          summary: null,
          risk: null,
          undo: null,
          undoneBy: null,
        },
        at
      ),
    StepOutput: ({ stepId, chunk }) =>
      updateStep(parts, stepId, (step) => ({
        ...step,
        output: tail(step.output + chunk),
      })),
    StepFinished: ({ stepId, outcome, summary, title, risk, undo }) =>
      updateStep(parts, stepId, (step) => ({
        ...step,
        outcome,
        summary: summary ?? step.summary,
        title: title ?? step.title,
        risk: risk ?? step.risk,
        undo: undo ?? step.undo,
      })),
    Undone: ({ stepId, by }) =>
      updateStep(parts, stepId, (step) =>
        step.undo === null ? step : { ...step, undoneBy: by }
      ),
    Asked: ({ questionId, text, options, detail, link, action, approval }) =>
      append(
        parts,
        {
          _tag: "Question",
          id: questionId,
          text,
          options,
          detail: detail ?? null,
          link: link ?? null,
          action: action ?? null,
          ...(approval ? { approval } : {}),
          answer: null,
        },
        at
      ),
    Answered: ({ questionId, answer, by, decision }) =>
      replace(parts, "Question", questionId, (part) => ({
        ...part,
        answer: { text: answer, by, decision: decision ?? null },
      })) ?? parts,
    Reported: ({ summary, status, outcomes, source }) =>
      report(
        parts,
        { _tag: "Report", id: "report", summary, status, outcomes, source },
        at
      ),
    UserMessage: ({ messageId, text, by, via, delivery, images }) =>
      via === "vendor" && isEcho(parts, text)
        ? parts
        : append(
            settle(parts, at, "working"),
            {
              _tag: "User",
              id: messageId,
              text,
              images: images ?? [],
              by,
              via,
              delivery: delivery ?? null,
              at,
            },
            at
          ),
    StateChanged: ({ state }) =>
      state === "working" || state === "queued"
        ? parts
        : settle(parts, at, state),
    PullRequest: ({ url, title, number, state }) => {
      const next = {
        _tag: "PullRequest" as const,
        id: url,
        url,
        title: title ?? null,
        number: number ?? null,
        state: state ?? "open",
      };
      const folded =
        replace(parts, "PullRequest", url, (part) => ({
          ...next,
          title: next.title ?? part.title,
          number: next.number ?? part.number,
        })) ?? append(parts, next, at);
      return (
        replace(folded, "Report", "report", (part) => ({
          ...part,
          outcomes: withOutcome(part.outcomes, next),
        })) ?? folded
      );
    },
    Usage: () => parts,
    Artifact: () => parts,
  });

const artifactsAfter = (
  { artifacts }: Transcript,
  event: RunEvent
): readonly RunArtifact[] =>
  event._tag === "Artifact"
    ? [
        ...artifacts.filter(({ id }) => id !== event.artifactId),
        {
          id: event.artifactId,
          kind: event.kind,
          title: event.title,
          items: event.items,
        },
      ]
    : artifacts;

const usageAfter = ({ usage }: Transcript, event: RunEvent): RunUsage =>
  event._tag === "Usage"
    ? {
        model: event.model ?? usage.model,
        costUsd: event.costUsd ?? usage.costUsd,
      }
    : usage;

const stateAfter = (transcript: Transcript, event: RunEvent) =>
  event._tag === "StateChanged"
    ? nextRunState(transcript.state, event.state)
    : transcript.state;

const reasonAfter = (transcript: Transcript, event: RunEvent) =>
  event._tag === "StateChanged" && !isFinal(transcript.state)
    ? (event.detail ?? null)
    : transcript.reason;

const partsAfter = (transcript: Transcript, { event, at }: Envelope): Parts => {
  if (!isFinal(transcript.state)) {
    return foldParts(transcript.parts, event, at);
  }
  return LATE.has(event._tag)
    ? transcript.parts
    : settle(foldParts(transcript.parts, event, at), at, transcript.state);
};

export const fold = (transcript: Transcript, envelope: Envelope): Transcript =>
  envelope.seq <= transcript.lastSeq
    ? transcript
    : {
        artifacts: artifactsAfter(transcript, envelope.event),
        parts: partsAfter(transcript, envelope),
        reason: reasonAfter(transcript, envelope.event),
        state: stateAfter(transcript, envelope.event),
        lastSeq: envelope.seq,
        startedAt: transcript.startedAt ?? envelope.at,
        updatedAt: envelope.at,
        usage: usageAfter(transcript, envelope.event),
      };

export const foldAll = (
  transcript: Transcript,
  envelopes: Iterable<Envelope>
): Transcript => Array.from(envelopes).reduce(fold, transcript);
