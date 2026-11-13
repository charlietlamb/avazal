import { Match } from "effect";
import { type Envelope, isFinal, type RunEvent } from "./events";
import type { Step, StepsPart, Transcript, TranscriptPart } from "./transcript";

const OUTPUT_LIMIT = 8000;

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

const updateStep = (
  parts: Parts,
  stepId: string,
  update: (step: Step) => Step
): Parts => {
  const index = parts.findLastIndex(
    (part) =>
      part._tag === "Steps" && part.steps.some((step) => step.id === stepId)
  );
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

const settle = (parts: Parts, at: Date): Parts =>
  closeSteps(
    parts.map((part) =>
      part._tag === "Text" && part.streaming
        ? { ...part, streaming: false }
        : part
    ),
    at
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
        },
        at
      ),
    StepOutput: ({ stepId, chunk }) =>
      updateStep(parts, stepId, (step) => ({
        ...step,
        output: (step.output + chunk).slice(-OUTPUT_LIMIT),
      })),
    StepFinished: ({ stepId, outcome, summary }) =>
      updateStep(parts, stepId, (step) => ({
        ...step,
        outcome,
        summary: summary ?? step.summary,
      })),
    Asked: ({ questionId, text, options }) =>
      append(
        parts,
        { _tag: "Question", id: questionId, text, options, answer: null },
        at
      ),
    Answered: ({ questionId, answer, by }) =>
      replace(parts, "Question", questionId, (part) => ({
        ...part,
        answer: { text: answer, by },
      })) ?? parts,
    UserMessage: ({ messageId, text, by, via, delivery }) =>
      append(
        settle(parts, at),
        {
          _tag: "User",
          id: messageId,
          text,
          by,
          via,
          delivery: delivery ?? null,
          at,
        },
        at
      ),
    StateChanged: ({ state }) =>
      state === "working" || state === "queued" ? parts : settle(parts, at),
    PullRequest: ({ url, title, number, state }) => {
      const next = {
        _tag: "PullRequest" as const,
        id: url,
        url,
        title: title ?? null,
        number: number ?? null,
        state: state ?? "open",
      };
      return (
        replace(parts, "PullRequest", url, (part) => ({
          ...next,
          title: next.title ?? part.title,
          number: next.number ?? part.number,
        })) ?? append(parts, next, at)
      );
    },
  });

const stateAfter = (transcript: Transcript, event: RunEvent) => {
  if (event._tag === "StateChanged") {
    return isFinal(transcript.state) ? transcript.state : event.state;
  }
  return transcript.state;
};

export const fold = (transcript: Transcript, envelope: Envelope): Transcript =>
  envelope.seq <= transcript.lastSeq
    ? transcript
    : {
        parts: foldParts(transcript.parts, envelope.event, envelope.at),
        state: stateAfter(transcript, envelope.event),
        lastSeq: envelope.seq,
        startedAt: transcript.startedAt ?? envelope.at,
        updatedAt: envelope.at,
      };

export const foldAll = (
  transcript: Transcript,
  envelopes: Iterable<Envelope>
): Transcript => Array.from(envelopes).reduce(fold, transcript);
