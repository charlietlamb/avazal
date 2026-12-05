import { readFileSync } from "node:fs";
import { Schema } from "effect";

export const RefEvent = Schema.Struct({
  type: Schema.Literal(
    "push",
    "force_push",
    "branch_creation",
    "branch_deletion",
    "pr_merge"
  ),
  ref: Schema.String,
  before: Schema.String,
  after: Schema.String,
  at: Schema.String,
});
export type RefEvent = typeof RefEvent.Type;

export const GraphCommit = Schema.Struct({
  sha: Schema.String,
  parents: Schema.Array(Schema.String),
  authorName: Schema.String,
  authoredDate: Schema.String,
  subject: Schema.String,
});
export type GraphCommit = typeof GraphCommit.Type;

export interface Delivery {
  readonly at: string;
  readonly ref: string;
}

const lines = <A, I>(schema: Schema.Schema<A, I>, file: string) =>
  readFileSync(new URL(`raw/${file}`, import.meta.url), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => Schema.decodeUnknownSync(Schema.parseJson(schema))(line));

export const loadRefEvents = () => lines(RefEvent, "ref-events.jsonl");
export const loadGraph = () => lines(GraphCommit, "commits.jsonl");

const ZERO = /^0+$/u;
const at = (iso: string) => Date.parse(iso);

export const refModel = (
  events: readonly RefEvent[],
  graph: readonly GraphCommit[]
) => {
  const commits = new Map(graph.map((commit) => [commit.sha, commit]));
  const ordered = events.toSorted((a, b) => at(a.at) - at(b.at));
  const ancestry = new Map<string, ReadonlySet<string>>();
  const ancestors = (tip: string | undefined): ReadonlySet<string> => {
    if (!tip || ZERO.test(tip)) {
      return new Set();
    }
    const cached = ancestry.get(tip);
    if (cached) {
      return cached;
    }
    const seen = new Set<string>();
    const stack = [tip];
    while (stack.length > 0) {
      const sha = stack.pop() ?? "";
      if (seen.has(sha) || !commits.has(sha)) {
        continue;
      }
      seen.add(sha);
      stack.push(...(commits.get(sha)?.parents ?? []));
    }
    ancestry.set(tip, seen);
    return seen;
  };

  const delivered = new Map<string, Delivery>();
  for (const event of ordered) {
    if (event.type === "branch_deletion") {
      continue;
    }
    const stack = [event.after];
    while (stack.length > 0) {
      const sha = stack.pop() ?? "";
      if (delivered.has(sha) || !commits.has(sha)) {
        continue;
      }
      delivered.set(sha, { at: event.at, ref: event.ref });
      stack.push(...(commits.get(sha)?.parents ?? []));
    }
  }

  const byRef = Map.groupBy(ordered, ({ ref }) => ref);
  const tipAt = (ref: string, time: number) => {
    const last = (byRef.get(ref) ?? []).findLast(
      (event) => at(event.at) <= time
    );
    return last && last.type !== "branch_deletion" ? last.after : undefined;
  };
  const deliveredTo = Map.groupBy(delivered, ([, { ref }]) => ref);
  const onRef = (ref: string, from: number, to: number) =>
    (deliveredTo.get(ref) ?? []).flatMap(([sha, delivery]) =>
      from < at(delivery.at) && at(delivery.at) <= to ? [sha] : []
    );
  const between = (head: string, base: string | undefined) => {
    const excluded = ancestors(base);
    return [...ancestors(head)].filter((sha) => !excluded.has(sha));
  };

  return { commits, delivered, tipAt, onRef, between, ancestors };
};
export type RefModel = ReturnType<typeof refModel>;
