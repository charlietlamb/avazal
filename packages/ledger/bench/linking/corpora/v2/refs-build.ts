import { readFileSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { createRedactor } from "../avazal/redact";
import { GraphCommit, RefEvent } from "./refs";

const SUBJECT_LIMIT = 300;
const HEADS = /^refs\/heads\//u;
const TYPES = new Set<string>(RefEvent.fields.type.literals);

const Activity = Schema.Struct({
  activity_type: Schema.String,
  ref: Schema.String,
  before: Schema.String,
  after: Schema.String,
  timestamp: Schema.String,
});

const [activityPath, commitsPath] = Bun.argv.slice(2);
if (!(activityPath && commitsPath)) {
  throw new Error(
    "usage: bun refs-build.ts <activity.jsonl> <commits.tsv: sha, parents, authored, author, subject>"
  );
}
const lines = (path: string) =>
  readFileSync(path, "utf8").split("\n").filter(Boolean);

const events = lines(activityPath)
  .map((line) => Schema.decodeUnknownSync(Schema.parseJson(Activity))(line))
  .filter(({ activity_type }) => TYPES.has(activity_type))
  .map(
    ({ activity_type, ref, before, after, timestamp }): RefEvent => ({
      type: activity_type as RefEvent["type"],
      ref: ref.replace(HEADS, ""),
      before,
      after,
      at: timestamp,
    })
  )
  .toSorted(
    (a, b) => a.at.localeCompare(b.at) || a.after.localeCompare(b.after)
  );

const { redact } = createRedactor();
const all = new Map(
  lines(commitsPath).map((line) => {
    const [
      sha = "",
      parents = "",
      authoredDate = "",
      authorName = "",
      ...rest
    ] = line.split("\t");
    return [
      sha,
      {
        sha,
        parents: parents.split(" ").filter(Boolean),
        authorName,
        authoredDate,
        subject: redact(rest.join("\t").slice(0, SUBJECT_LIMIT)),
      } satisfies GraphCommit,
    ] as const;
  })
);
const reachable = new Set<string>();
const stack = events.flatMap(({ before, after }) => [before, after]);
while (stack.length > 0) {
  const sha = stack.pop() ?? "";
  const commit = all.get(sha);
  if (commit && !reachable.has(sha)) {
    reachable.add(sha);
    stack.push(...commit.parents);
  }
}

const encodeEvent = Schema.encodeSync(Schema.parseJson(RefEvent));
const encodeCommit = Schema.encodeSync(Schema.parseJson(GraphCommit));
writeFileSync(
  new URL("raw/ref-events.jsonl", import.meta.url),
  `${events.map((event) => encodeEvent(event)).join("\n")}\n`
);
writeFileSync(
  new URL("raw/commits.jsonl", import.meta.url),
  `${[...reachable]
    .toSorted()
    .map((sha) => encodeCommit(all.get(sha) as GraphCommit))
    .join("\n")}\n`
);
