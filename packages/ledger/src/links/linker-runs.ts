import type { Group } from "./candidates";
import { extract } from "./extract";
import type { OrgMember } from "./identity";
import type { LinkInput } from "./link-input";
import type { JudgeShape } from "./link-prompt";
import type { View } from "./org-graph";
import type { ScorerWeights, StackerWeights } from "./scorer";

export interface LinkerOptions {
  readonly ablate?: {
    readonly identity?: boolean;
    readonly inference?: boolean;
    readonly judge?: boolean;
    readonly manifest?: boolean;
    readonly semantic?: boolean;
  };
  readonly batchMargin?: number;
  readonly concurrency?: number;
  readonly context?: Iterable<LinkInput>;
  readonly freeText?: "extract" | "mention";
  readonly groupFilter?: (group: Group) => boolean;
  readonly groupsPerCall?: number;
  readonly judgeShape?: JudgeShape;
  readonly members: readonly OrgMember[];
  readonly prior?: View;
  readonly stacker?: StackerWeights;
  readonly useEnvelopeRefs?: boolean;
  readonly weights?: ScorerWeights;
}

const mergeBySeq = function* (a: Iterable<LinkInput>, b: Iterable<LinkInput>) {
  const left = a[Symbol.iterator]();
  const right = b[Symbol.iterator]();
  let l = left.next();
  let r = right.next();
  while (!(l.done && r.done)) {
    if (!l.done && (r.done || l.value.seq <= r.value.seq)) {
      yield l.value;
      l = left.next();
    } else if (!r.done) {
      yield r.value;
      r = right.next();
    }
  }
};

export const runsOf = (events: Iterable<LinkInput>, options: LinkerOptions) => {
  const primary = new Set<LinkInput>();
  const tagged = function* () {
    for (const input of events) {
      primary.add(input);
      yield input;
    }
  };
  return extract(
    options.context ? mergeBySeq(tagged(), options.context) : tagged(),
    {
      members: options.members,
      useEnvelopeRefs: options.useEnvelopeRefs ?? true,
      freeText: options.freeText ?? "mention",
      isPrimary: (input) => primary.has(input),
    }
  );
};
