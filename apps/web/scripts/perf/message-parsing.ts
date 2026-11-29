import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { fromRichTextBlocks } from "@avazal/slack/mapping/rich-text/rich-text";
import { slackBlocks } from "../../src/chat/app-content/slack/slack-blocks";
import { listMarker } from "../../src/components/chat/rich/blocks/list-marker";
import { linkSegments } from "../../src/lib/links/linkify";

const FIXTURES = join(
  import.meta.dir,
  "../../../../packages/slack/tests/fixtures"
);
const CORPUS_ROUNDS = 5;
const CORPUS_ITERATIONS = 3000;
const CORPUS_WARMUP = 300;

const raw = (text: string) => ({ type: "raw_text", text });

const PATHOLOGICAL: readonly (readonly [string, () => unknown])[] = [
  [
    "mrkdwn unclosed `*a ` x33,333",
    () => mrkdwnToRichText("*a ".repeat(33_333)),
  ],
  [
    "mrkdwn nested `*_~` x16,666",
    () => mrkdwnToRichText(`${"*_~".repeat(16_666)}x${"~_*".repeat(16_666)}`),
  ],
  [
    "mrkdwn bullet lines x25,000",
    () => mrkdwnToRichText("• a\n".repeat(25_000)),
  ],
  [
    "mrkdwn quote lines x25,000",
    () => mrkdwnToRichText("> a\n".repeat(25_000)),
  ],
  ["mrkdwn unclosed `<` x100,000", () => mrkdwnToRichText("<".repeat(100_000))],
  [
    "linkify URL + `)` x100,000",
    () => linkSegments(`https://a.co/${")".repeat(100_000)}`),
  ],
  [
    "linkify URL + `.` x100,000",
    () => linkSegments(`https://a.co/${".".repeat(100_000)}x`),
  ],
  [
    "table cell `1` + 50,000 spaces + `x`",
    () =>
      slackBlocks([
        {
          type: "table",
          rows: [[raw("Amount")], [raw(`1${" ".repeat(50_000)}x`)]],
        },
      ]),
  ],
  [
    "ordered list marker, level 3, offset 1e7",
    () =>
      listMarker(
        { _tag: "List", style: "ordered", indent: 2, offset: 1e7, items: [] },
        0
      ),
  ],
  [
    "mrkdwn date `<!date^99999999999999999^{date}>`",
    () => mrkdwnToRichText("<!date^99999999999999999^{date}>"),
  ],
];

const timed = (run: () => unknown) => {
  const start = performance.now();
  try {
    run();
    return `${(performance.now() - start).toFixed(2)}ms`;
  } catch (error) {
    return `threw ${error instanceof Error ? error.name : "error"}: ${String(
      error instanceof Error ? error.message : error
    ).slice(0, 60)}`;
  }
};

const walk = (
  value: unknown,
  texts: string[],
  blocks: (readonly unknown[])[]
): void => {
  if (Array.isArray(value)) {
    for (const item of value) {
      walk(item, texts, blocks);
    }
    return;
  }
  if (value === null || typeof value !== "object") {
    return;
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.text === "string" &&
    (record.type === "mrkdwn" || "ts" in record)
  ) {
    texts.push(record.text);
  }
  if (Array.isArray(record.blocks)) {
    const richText = record.blocks.filter(
      (block) =>
        typeof block === "object" &&
        block !== null &&
        (block as { type?: unknown }).type === "rich_text"
    );
    if (richText.length > 0) {
      blocks.push(richText);
    }
  }
  for (const child of Object.values(record)) {
    walk(child, texts, blocks);
  }
};

const corpus = () => {
  const texts: string[] = [];
  const blocks: (readonly unknown[])[] = [];
  for (const file of readdirSync(FIXTURES).filter((name) =>
    name.endsWith(".json")
  )) {
    walk(JSON.parse(readFileSync(join(FIXTURES, file), "utf8")), texts, blocks);
  }
  return { texts, blocks };
};

const median = (values: readonly number[]) =>
  [...values].sort((left, right) => left - right)[
    Math.floor(values.length / 2)
  ] ?? Number.NaN;

const perItemMicros = <T>(items: readonly T[], parse: (item: T) => unknown) => {
  for (let at = 0; at < CORPUS_WARMUP; at += 1) {
    items.forEach(parse);
  }
  const rounds = Array.from({ length: CORPUS_ROUNDS }, () => {
    const start = performance.now();
    for (let at = 0; at < CORPUS_ITERATIONS; at += 1) {
      items.forEach(parse);
    }
    return (
      ((performance.now() - start) / CORPUS_ITERATIONS / items.length) * 1000
    );
  });
  return median(rounds).toFixed(3);
};

for (const [name, run] of PATHOLOGICAL) {
  console.log(`${name.padEnd(48)} ${timed(run)}`);
}
const { texts, blocks } = corpus();
console.log(
  `${`fixture mrkdwn, ${texts.length} messages`.padEnd(48)} ${perItemMicros(texts, mrkdwnToRichText)}µs/message (median of ${CORPUS_ROUNDS})`
);
console.log(
  `${`fixture rich_text, ${blocks.length} messages`.padEnd(48)} ${perItemMicros(blocks, fromRichTextBlocks)}µs/message (median of ${CORPUS_ROUNDS})`
);
