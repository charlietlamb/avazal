import { Schema } from "effect";

export const ThreadRow = Schema.Union(
  Schema.Struct({
    kind: Schema.Literal("step"),
    node: Schema.String,
    parent: Schema.NullOr(Schema.String),
    dangling: Schema.NullOr(Schema.String),
  }),
  Schema.Struct({
    kind: Schema.Literal("sibling"),
    node: Schema.String,
    dangling: Schema.String,
    gone: Schema.Boolean,
  })
);
export type ThreadRow = typeof ThreadRow.Type;

export interface Resolution {
  readonly over: ReadonlySet<string>;
  readonly rootOf: ReadonlyMap<string, string>;
  readonly stale: ReadonlySet<string>;
}

type Step = Extract<ThreadRow, { kind: "step" }>;

const least = (subjects: readonly string[]) =>
  subjects.reduce((low, subject) => (subject < low ? subject : low));

const rootFinder = (
  steps: ReadonlyMap<string, Step>,
  leastSibling: ReadonlyMap<string, string>
) => {
  const memo = new Map<string, string>();
  return (start: string) => {
    const path: string[] = [];
    const at = new Map<string, number>();
    let node = start;
    let root = memo.get(node);
    while (root === undefined) {
      const seen = at.get(node);
      if (seen !== undefined) {
        root = least(path.slice(seen));
        break;
      }
      at.set(node, path.length);
      path.push(node);
      const step = steps.get(node);
      if (step?.parent) {
        node = step.parent;
        root = memo.get(node);
      } else {
        root = step?.dangling
          ? (leastSibling.get(step.dangling) ?? node)
          : node;
      }
    }
    for (const visited of path) {
      memo.set(visited, root);
    }
    return root;
  };
};

export const resolveRoots = (
  subjects: readonly string[],
  rows: readonly ThreadRow[]
): Resolution => {
  const steps = new Map<string, Step>();
  const siblings = new Map<string, string[]>();
  const stale = new Set<string>(subjects);
  for (const row of rows) {
    stale.add(row.node);
    if (row.kind === "step") {
      steps.set(row.node, row);
    } else {
      const group = siblings.get(row.dangling);
      if (group) {
        group.push(row.node);
      } else {
        siblings.set(row.dangling, [row.node]);
      }
      if (row.gone) {
        stale.add(row.dangling);
      }
    }
  }
  const rootFor = rootFinder(
    steps,
    new Map([...siblings].map(([dangling, group]) => [dangling, least(group)]))
  );
  const rootOf = new Map(
    subjects
      .filter((subject) => steps.has(subject))
      .map((subject) => [subject, rootFor(subject)] as const)
  );
  for (const root of rootOf.values()) {
    stale.delete(root);
  }
  return { over: new Set(), rootOf, stale };
};
