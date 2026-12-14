import { Option } from "effect";
import {
  type EventLabels,
  type JobSpec,
  labelledVerdict,
  type StoredJob,
  sameSpec,
  settled,
  specOf,
} from "./ask-needs";
import {
  type AskPlan,
  type AskWrite,
  type OpenAsk,
  planAsks,
  type Verdict,
} from "./ask-plan";
import type { CueEvent } from "./cues/addressees";
import { ASK_CUES } from "./cues/ask-cues";
import { RESOLVE_CUES } from "./cues/resolve-cues";

export const CUE_TYPES = [
  ...new Set([
    ...ASK_CUES.map((cue) => cue.type),
    ...RESOLVE_CUES.filter((cue) => cue.judge._tag === "required").flatMap(
      (cue) => cue.types
    ),
  ]),
];

export const verdictOf =
  (judge: boolean): Verdict =>
  (cue) => {
    if (cue.judge._tag === "none") {
      return true;
    }
    return judge ? "judge" : cue.judge._tag === "filter";
  };

export interface SeqEvent {
  readonly event: CueEvent;
  readonly seq: number;
}

export interface BatchInput {
  readonly authors: ReadonlyMap<string, string>;
  readonly channel?: ReadonlyMap<string, readonly { readonly root: string }[]>;
  readonly events: readonly SeqEvent[];
  readonly held: ReadonlySet<string>;
  readonly jobs: ReadonlyMap<string, StoredJob>;
  readonly judge: boolean;
  readonly labels: ReadonlyMap<string, EventLabels>;
  readonly open: readonly OpenAsk[];
  readonly orgId: string;
  readonly rootOf: (subject: string) => string;
  readonly since: Date;
  readonly speakers: ReadonlyMap<string, string>;
}

export interface Batch {
  readonly enqueue: readonly JobSpec[];
  readonly held: ReadonlySet<string>;
  readonly holdAt: Option.Option<number>;
  readonly writes: readonly AskWrite[];
}

const NO_LABELS: EventLabels = new Map();

type Step =
  | { readonly _tag: "write"; readonly writes: readonly AskWrite[] }
  | { readonly _tag: "hold"; readonly enqueue: Option.Option<JobSpec> };

const stepOf = (
  input: BatchInput,
  event: CueEvent,
  channel: boolean,
  planWith: (verdict: Verdict) => AskPlan
): Step => {
  if (!input.judge) {
    return { _tag: "write", writes: planWith(verdictOf(false)).writes };
  }
  const labels = input.labels.get(event.id) ?? NO_LABELS;
  const plan = planWith(labelledVerdict(labels, () => "judge"));
  const spec = specOf(event.id, plan, labels, channel);
  if (Option.isNone(spec)) {
    return { _tag: "write", writes: plan.writes };
  }
  const job = input.jobs.get(event.id);
  const same = job !== undefined && sameSpec(job, spec.value);
  const recent = event.occurredAt >= input.since;
  if (recent && !(same && settled(job))) {
    return {
      _tag: "hold",
      enqueue: same && job?.state !== "failed" ? Option.none() : spec,
    };
  }
  const missing = recent ? verdictOf(false) : () => false;
  return {
    _tag: "write",
    writes: planWith(labelledVerdict(labels, missing)).writes,
  };
};

export const planBatch = (input: BatchInput): Batch => {
  const open = new Map(input.open.map((ask) => [ask.id, ask]));
  const writes = new Map<string, AskWrite>();
  const held = new Set(input.held);
  const enqueue: JobSpec[] = [];
  let holdAt: Option.Option<number> = Option.none();
  for (const { event, seq } of input.events) {
    const root = input.rootOf(event.subject);
    const candidates = input.channel?.get(event.id) ?? [];
    if (
      held.has(root) ||
      candidates.some((candidate) => held.has(candidate.root))
    ) {
      held.add(root);
      continue;
    }
    const step = stepOf(input, event, candidates.length > 0, (verdict) =>
      planAsks({
        orgId: input.orgId,
        event,
        root,
        rootAuthor: Option.fromNullable(input.authors.get(root)),
        lastSpeaker: Option.fromNullable(input.speakers.get(event.id)),
        open: [...open.values()].filter((ask) => ask.root === root),
        verdict,
      })
    );
    if (step._tag === "hold") {
      held.add(root);
      for (const candidate of candidates) {
        held.add(candidate.root);
      }
      holdAt = Option.orElseSome(holdAt, () => seq - 1);
      enqueue.push(...Option.toArray(step.enqueue));
      continue;
    }
    for (const write of step.writes) {
      const earlier = writes.get(write.id);
      writes.set(
        write.id,
        earlier === undefined ? write : { ...write, closes: earlier.closes }
      );
      open.set(write.id, { ...write, seq: 0 });
    }
  }
  return { writes: [...writes.values()], enqueue, held, holdAt };
};
