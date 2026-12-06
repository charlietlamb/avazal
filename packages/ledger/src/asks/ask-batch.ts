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
  readonly events: readonly SeqEvent[];
  readonly held: ReadonlySet<string>;
  readonly jobs: ReadonlyMap<string, StoredJob>;
  readonly judge: boolean;
  readonly labels: ReadonlyMap<string, EventLabels>;
  readonly open: readonly OpenAsk[];
  readonly orgId: string;
  readonly rootOf: (subject: string) => string;
  readonly since: Date;
}

export interface Batch {
  readonly enqueue: readonly JobSpec[];
  readonly held: ReadonlySet<string>;
  readonly holdAt: Option.Option<number>;
  readonly writes: readonly AskWrite[];
}

const NO_LABELS: EventLabels = new Map();

const asSafeguarded = (cue: Parameters<Verdict>[0]) =>
  cue.judge._tag === "filter";

export const planBatch = (input: BatchInput): Batch => {
  const open = new Map(input.open.map((ask) => [ask.id, ask]));
  const writes = new Map<string, AskWrite>();
  const held = new Set(input.held);
  const enqueue: JobSpec[] = [];
  let holdAt: Option.Option<number> = Option.none();
  for (const { event, seq } of input.events) {
    const root = input.rootOf(event.subject);
    if (held.has(root)) {
      continue;
    }
    const planWith = (verdict: Verdict) =>
      planAsks({
        orgId: input.orgId,
        event,
        root,
        rootAuthor: Option.fromNullable(input.authors.get(root)),
        open: [...open.values()].filter((ask) => ask.root === root),
        verdict,
      });
    const labels = input.labels.get(event.id) ?? NO_LABELS;
    let plan = planWith(
      input.judge ? labelledVerdict(labels, () => "judge") : verdictOf(false)
    );
    const spec = input.judge ? specOf(event.id, plan, labels) : Option.none();
    if (Option.isSome(spec)) {
      const job = input.jobs.get(event.id);
      const done = job !== undefined && sameSpec(job, spec.value);
      if (event.occurredAt >= input.since && !(done && settled(job))) {
        held.add(root);
        holdAt = Option.orElseSome(holdAt, () => seq - 1);
        if (!done) {
          enqueue.push(spec.value);
        }
        continue;
      }
      plan = planWith(
        labelledVerdict(
          labels,
          event.occurredAt < input.since ? () => false : asSafeguarded
        )
      );
    }
    for (const write of plan.writes) {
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
