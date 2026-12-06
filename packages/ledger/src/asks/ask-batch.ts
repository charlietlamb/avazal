import { Option } from "effect";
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

export interface BatchInput {
  readonly authors: ReadonlyMap<string, string>;
  readonly events: readonly CueEvent[];
  readonly judge: boolean;
  readonly open: readonly OpenAsk[];
  readonly orgId: string;
  readonly rootOf: (subject: string) => string;
  readonly since: Date;
}

export interface Batch {
  readonly judged: readonly string[];
  readonly writes: readonly AskWrite[];
}

export const planBatch = (input: BatchInput): Batch => {
  const open = new Map(input.open.map((ask) => [ask.id, ask]));
  const writes = new Map<string, AskWrite>();
  const judged: string[] = [];
  const verdict = verdictOf(input.judge);
  for (const event of input.events) {
    const root = input.rootOf(event.subject);
    const plan = planAsks({
      orgId: input.orgId,
      event,
      root,
      rootAuthor: Option.fromNullable(input.authors.get(root)),
      open: [...open.values()].filter((ask) => ask.root === root),
      verdict,
    });
    if (plan.judge && input.judge && event.occurredAt >= input.since) {
      judged.push(event.id);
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
  return { writes: [...writes.values()], judged };
};
