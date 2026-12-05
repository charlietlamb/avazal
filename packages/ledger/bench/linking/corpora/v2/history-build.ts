import { readFileSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { createRedactor } from "../avazal/redact";
import { loadSnapshot } from "../avazal/snapshot";
import { EDIT_GRACE_MS, PrHistory } from "./history";

const BODY_LIMIT = 2500;
const MESSAGE_LIMIT = 300;

const Edits = Schema.Struct({
  nodes: Schema.Array(
    Schema.Struct({
      editedAt: Schema.String,
      diff: Schema.NullOr(Schema.String),
    })
  ),
});
const GraphPr = Schema.Struct({
  number: Schema.Number,
  createdAt: Schema.String,
  title: Schema.String,
  body: Schema.String,
  timelineItems: Schema.Struct({
    nodes: Schema.Array(
      Schema.Struct({
        __typename: Schema.String,
        createdAt: Schema.optional(Schema.String),
        previousTitle: Schema.optional(Schema.String),
        previousRefName: Schema.optional(Schema.String),
      })
    ),
  }),
  comments: Schema.Struct({
    nodes: Schema.Array(
      Schema.Struct({
        createdAt: Schema.String,
        lastEditedAt: Schema.NullOr(Schema.String),
        body: Schema.String,
        userContentEdits: Edits,
      })
    ),
  }),
  userContentEdits: Edits,
});
const Activity = Schema.Struct({
  after: Schema.String,
  ref: Schema.String,
  timestamp: Schema.String,
  activity_type: Schema.String,
});
const ReviewEdit = Schema.Struct({
  id: Schema.Number,
  created_at: Schema.String,
  updated_at: Schema.String,
});

const [prsPath, activityPath, reviewEditsPath] = Bun.argv.slice(2);
if (!(prsPath && activityPath && reviewEditsPath)) {
  throw new Error(
    "usage: bun history-build.ts <prs.json> <activity.jsonl> <review-edits.jsonl>"
  );
}
const lines = (path: string) =>
  readFileSync(path, "utf8").split("\n").filter(Boolean);
const graph = Schema.decodeUnknownSync(Schema.parseJson(Schema.Array(GraphPr)))(
  readFileSync(prsPath, "utf8")
);
const pushes = lines(activityPath)
  .map((line) => Schema.decodeUnknownSync(Schema.parseJson(Activity))(line))
  .filter(({ activity_type }) =>
    ["push", "force_push", "branch_creation"].includes(activity_type)
  )
  .toSorted((a, b) => a.timestamp.localeCompare(b.timestamp));
const firstPush = new Map<string, { at: string; ref: string }>();
for (const { after, ref, timestamp } of pushes) {
  if (!firstPush.has(after)) {
    firstPush.set(after, {
      at: timestamp,
      ref: ref.replace(/^refs\/heads\//u, ""),
    });
  }
}
const editedReviews = lines(reviewEditsPath)
  .map((line) => Schema.decodeUnknownSync(Schema.parseJson(ReviewEdit))(line))
  .filter(
    ({ created_at, updated_at }) =>
      Date.parse(updated_at) - Date.parse(created_at) > EDIT_GRACE_MS
  )
  .map(({ id }) => id);

const { redact } = createRedactor();
const trim = (value: string, limit: number) => redact(value.slice(0, limit));
const original = (
  createdAt: string,
  current: string,
  { nodes }: typeof Edits.Type
) => {
  const oldest = nodes.at(-1);
  if (!oldest) {
    return current;
  }
  return oldest.diff !== null &&
    Date.parse(oldest.editedAt) - Date.parse(createdAt) <= EDIT_GRACE_MS
    ? oldest.diff
    : null;
};

const byNumber = new Map(graph.map((pr) => [pr.number, pr]));
const encode = Schema.encodeSync(Schema.parseJson(PrHistory));
const out = loadSnapshot().pullRequests.map((snapshot) => {
  const { number, commits } = snapshot;
  const kept = new Set(snapshot.comments.map(({ createdAt }) => createdAt));
  const pr = byNumber.get(number);
  if (!pr) {
    throw new Error(`no GraphQL history for PR ${number}`);
  }
  const renames = pr.timelineItems.nodes
    .flatMap(({ __typename, createdAt, previousTitle }) =>
      __typename === "RenamedTitleEvent" &&
      createdAt !== undefined &&
      previousTitle !== undefined &&
      createdAt > pr.createdAt
        ? [{ at: createdAt, from: trim(previousTitle, MESSAGE_LIMIT) }]
        : []
    )
    .toSorted((a, b) => a.at.localeCompare(b.at));
  const body = original(pr.createdAt, pr.body, pr.userContentEdits);
  const openingBody = body === null ? null : trim(body, BODY_LIMIT);
  const rebased = pr.timelineItems.nodes
    .filter(
      ({ __typename, createdAt }) =>
        __typename === "BaseRefChangedEvent" &&
        createdAt !== undefined &&
        createdAt > pr.createdAt
    )
    .toSorted((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    .at(0)?.previousRefName;
  return encode({
    number,
    renames,
    ...(rebased === undefined ? {} : { openingBase: rebased }),
    ...(openingBody === snapshot.body ? {} : { body: openingBody }),
    comments: pr.comments.nodes.flatMap((comment) => {
      if (
        !kept.has(comment.createdAt) ||
        comment.userContentEdits.nodes.length === 0
      ) {
        return [];
      }
      const text = original(
        comment.createdAt,
        comment.body,
        comment.userContentEdits
      );
      return [
        {
          createdAt: comment.createdAt,
          body: text === null ? null : trim(text, BODY_LIMIT),
        },
      ];
    }),
    pushes: commits.flatMap(({ sha }, index) => {
      const bound = commits
        .slice(index)
        .flatMap((later) => firstPush.get(later.sha) ?? [])
        .toSorted((a, b) => a.at.localeCompare(b.at))
        .at(0);
      return bound ? [{ sha, ...bound }] : [];
    }),
  });
});
writeFileSync(
  new URL("raw/pr-history.jsonl", import.meta.url),
  `${out.join("\n")}\n`
);
writeFileSync(
  new URL("raw/edited-reviews.json", import.meta.url),
  `${JSON.stringify(editedReviews.toSorted((a, b) => a - b))}\n`
);
