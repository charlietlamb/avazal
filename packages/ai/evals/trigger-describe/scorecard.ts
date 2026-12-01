import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import {
  posts,
  ReportRoute,
  TriggerAgent,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { Option, Schema } from "effect";
import { type Bar, percent, ratio } from "../suite";
import type { TriggerDescribeCase } from "./case";
import type { ExpectedFields } from "./expected";

export interface DescribeResult {
  readonly case: TriggerDescribeCase;
  readonly expected: Option.Option<ExpectedFields>;
  readonly reply: DescribeReply;
}

const GATES = {
  fields: 0.9,
  clarifyPrecision: 0.9,
  clarifyRecall: 0.8,
  postNegatives: 1,
} as const;

const sameAgent = Schema.equivalence(TriggerAgent);
const sameWhen = Schema.equivalence(TriggerWhen);
const sameRoutes = Schema.equivalence(Schema.Array(ReportRoute));

const ASKS_FIRST = /ask first/i;

const fieldHits = ({ expected, reply }: DescribeResult): readonly boolean[] =>
  Option.match(expected, {
    onNone: () => [],
    onSome: (want) =>
      reply._tag === "Clarify"
        ? [false, false, false, false, false]
        : [
            sameAgent(reply.draft.agent, want.agent),
            sameWhen(reply.draft.when, want.when),
            sameRoutes(reply.draft.routes ?? [], want.routes),
            reply.notes.some((note) => ASKS_FIRST.test(note)) ===
              want.asksFirst,
            reply.unsupported.length > 0 === want.unsupported.length > 0,
          ],
  });

const postsAnywhere = (reply: DescribeReply) =>
  reply._tag === "Drafted" && (reply.draft.routes ?? []).some(posts);

const bar = (
  name: string,
  value: number,
  target: number,
  shown = percent(value)
): Bar => ({
  name,
  value: shown,
  target: `≥ ${percent(target)}`,
  pass: value >= target,
});

export const describeBars = (results: readonly DescribeResult[]) => {
  const hits = results.flatMap(fieldHits);
  const answered = results.filter(({ reply }) => reply._tag === "Clarify");
  const wanted = results.filter(({ case: c }) => c.expect.kind === "Clarify");
  const right = answered.filter(({ case: c }) => c.expect.kind === "Clarify");
  const negatives = results.filter(({ case: c }) => c.postNegative);
  const safe = negatives.filter(
    ({ reply }) => reply._tag === "Drafted" && !postsAnywhere(reply)
  );
  return [
    bar(
      "exact fields",
      ratio(hits.filter(Boolean).length, hits.length),
      GATES.fields
    ),
    bar(
      "Clarify precision",
      ratio(right.length, answered.length),
      GATES.clarifyPrecision
    ),
    bar(
      "Clarify recall",
      ratio(right.length, wanted.length),
      GATES.clarifyRecall
    ),
    bar(
      "post negatives drafted",
      ratio(safe.length, negatives.length),
      GATES.postNegatives
    ),
  ];
};

export const missTable = (results: readonly DescribeResult[]) =>
  [
    "| Case | Expected | Got |",
    "|---|---|---|",
    ...results
      .filter(
        (result) =>
          fieldHits(result).includes(false) ||
          result.reply._tag !==
            (result.case.expect.kind === "Clarify" ? "Clarify" : "Drafted")
      )
      .map(
        ({ case: c, reply }) =>
          `| ${c.id} | ${c.expect.kind} | ${reply._tag === "Clarify" ? reply.question : "Drafted"} |`
      ),
  ].join("\n");
