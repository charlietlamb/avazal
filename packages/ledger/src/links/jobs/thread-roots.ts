import { Schema } from "effect";

export const ThreadStep = Schema.Struct({
  node: Schema.String,
  parent: Schema.NullOr(Schema.String),
  dangling: Schema.NullOr(Schema.String),
});
export type ThreadStep = typeof ThreadStep.Type;

export type ThreadEnd =
  | { readonly _tag: "root"; readonly root: string }
  | { readonly _tag: "dangling"; readonly top: string; readonly to: string };

const least = (subjects: readonly string[]) =>
  subjects.reduce((low, subject) => (subject < low ? subject : low));

const endOf = (
  steps: ReadonlyMap<string, ThreadStep>,
  start: string
): ThreadEnd => {
  const path: string[] = [];
  const seen = new Map<string, number>();
  let node = start;
  for (;;) {
    const at = seen.get(node);
    if (at !== undefined) {
      return { _tag: "root", root: least(path.slice(at)) };
    }
    seen.set(node, path.length);
    path.push(node);
    const step = steps.get(node);
    if (!step?.parent) {
      return step?.dangling
        ? { _tag: "dangling", top: node, to: step.dangling }
        : { _tag: "root", root: node };
    }
    node = step.parent;
  }
};

export const threadEnds = (
  subjects: readonly string[],
  walked: readonly ThreadStep[]
) => {
  const steps = new Map(walked.map((step) => [step.node, step]));
  return [...new Set(subjects)]
    .filter((subject) => steps.has(subject))
    .map((subject) => endOf(steps, subject));
};
