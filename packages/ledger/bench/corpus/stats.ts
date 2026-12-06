import { corpus, labels, storyIndex } from "./corpus";
import type { CorpusEvent } from "./types";

const count = <K extends string>(keys: readonly K[]) =>
  keys.reduce<Record<string, number>>((tally, key) => {
    tally[key] = (tally[key] ?? 0) + 1;
    return tally;
  }, {});

const table = (heading: string, rows: Record<string, number>) => {
  const total = Object.values(rows).reduce((sum, value) => sum + value, 0);
  console.log(`\n${heading}`);
  for (const [key, value] of Object.entries(rows).sort((a, b) => b[1] - a[1])) {
    console.log(
      `  ${key.padEnd(28)} ${String(value).padStart(5)}  ${((value / total) * 100).toFixed(1).padStart(5)}%`
    );
  }
};

const labelOf = (event: CorpusEvent) => {
  const found = labels[event.id];
  if (!found) {
    throw new Error(`missing label for ${event.id}`);
  }
  return found;
};

const slack = corpus.filter((event) => event.source === "slack");
const opened = corpus.filter(
  (event) => event.type === "github.pull_request.opened"
);
const humanPrs = opened.filter((event) => labelOf(event).story !== null);

console.log(`stories: ${storyIndex.length}`);
console.log(`events: ${corpus.length}`);
console.log(
  `  in stories: ${corpus.filter((event) => labelOf(event).story !== null).length}`
);
console.log(
  `  shared (touch several stories): ${corpus.filter((event) => labelOf(event).touches.length > 0).length}`
);
console.log(
  `  noise (gold null): ${corpus.filter((event) => labelOf(event).story === null && labelOf(event).touches.length === 0).length}`
);
console.log(`span: ${corpus[0]?.at} .. ${corpus.at(-1)?.at}`);

table("events by source", count(corpus.map((event) => event.source)));
table("events by type", count(corpus.map((event) => event.type)));
table("stories by org", count(storyIndex.map((item) => item.org)));
table("stories by family", count(storyIndex.map((item) => item.family)));
table(
  "stories by explicitness",
  count(storyIndex.map((item) => item.explicitness))
);
table(
  "story hardness tags",
  count(storyIndex.flatMap((item) => item.hardness))
);
table(
  "event explicitness (all)",
  count(corpus.map((event) => labelOf(event).explicitness))
);
table(
  "slack explicitness",
  count(slack.map((event) => labelOf(event).explicitness))
);
table(
  "pr opened explicitness (in stories)",
  count(humanPrs.map((event) => labelOf(event).explicitness))
);

const vagueShare =
  slack.filter((event) =>
    ["none", "vague"].includes(labelOf(event).explicitness)
  ).length / slack.length;
const unnamedShare =
  humanPrs.filter((event) => labelOf(event).explicitness !== "id").length /
  humanPrs.length;
console.log(
  `\nslack none|vague share: ${(vagueShare * 100).toFixed(1)}% (target >= 40%) ${vagueShare >= 0.4 ? "ok" : "LOW"}`
);
console.log(
  `story PRs without ticket id: ${(unnamedShare * 100).toFixed(1)}% (target >= 30%) ${unnamedShare >= 0.3 ? "ok" : "LOW"}`
);

const ANGLED = /<[^>]+>/g;
const NON_WORD = /[^a-z0-9]+/;
const TRAILING_INDEX = /\/\d+$/;
const SHINGLE = 3;
const MIN_TOKENS = 8;
const THRESHOLD = 0.8;

const shingles = (text: string) => {
  const tokens = text
    .toLowerCase()
    .replace(ANGLED, " ")
    .split(NON_WORD)
    .filter(Boolean);
  if (tokens.length < MIN_TOKENS) {
    return;
  }
  return new Set(
    Array.from({ length: tokens.length - SHINGLE + 1 }, (_, index) =>
      tokens.slice(index, index + SHINGLE).join(" ")
    )
  );
};

const jaccard = (left: ReadonlySet<string>, right: ReadonlySet<string>) => {
  let shared = 0;
  for (const item of left) {
    if (right.has(item)) {
      shared += 1;
    }
  }
  return shared / (left.size + right.size - shared);
};

const texts = corpus.flatMap((event) => {
  const found = event.text === undefined ? undefined : shingles(event.text);
  return found === undefined ? [] : [{ event, set: found }];
});

const groupOf = (event: CorpusEvent) => {
  const label = labelOf(event);
  return label.story ?? event.id.replace(TRAILING_INDEX, "");
};

const flagged = texts.flatMap((left, index) =>
  texts.slice(index + 1).flatMap((right) => {
    if (groupOf(left.event) === groupOf(right.event)) {
      return [];
    }
    const score = jaccard(left.set, right.set);
    return score > THRESHOLD
      ? [{ left: left.event.id, right: right.event.id, score }]
      : [];
  })
);

console.log(
  `\nnear-duplicate texts across stories (3-shingle jaccard > ${THRESHOLD}, ${texts.length} texts with >= ${MIN_TOKENS} tokens): ${flagged.length}`
);
for (const item of flagged) {
  console.log(`  ${item.score.toFixed(2)}  ${item.left}  ~  ${item.right}`);
}

const near = texts.flatMap((left, index) =>
  texts.slice(index + 1).flatMap((right) => {
    if (groupOf(left.event) === groupOf(right.event)) {
      return [];
    }
    const score = jaccard(left.set, right.set);
    return score > 0.5 ? [score] : [];
  })
);
console.log(`pairs above 0.5 (watch list): ${near.length}`);
