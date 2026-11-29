import { barTable } from "./report";
import { type Bar, percent, ratio } from "./suite";
import type { TrackingReplyCase } from "./tracking-reply-case";
import type { ReplyJudgement } from "./tracking-reply-judge";

export interface TrackingReplyResult {
  readonly body: string | null;
  readonly case: TrackingReplyCase;
  readonly failure: string | null;
  readonly judgement: ReplyJudgement | null;
  readonly leaked: boolean;
}

const MIN_SCORE = 4;

const mean = (values: readonly number[]) =>
  values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;

const scoreBar = (
  name: string,
  judged: readonly ReplyJudgement[],
  pick: (judgement: ReplyJudgement) => number
): Bar => {
  const value = mean(judged.map(pick));
  return {
    name,
    pass: judged.length > 0 && value >= MIN_SCORE,
    target: `mean ≥ ${MIN_SCORE}`,
    value: value.toFixed(2),
  };
};

export const trackingReplyBars = (
  results: readonly TrackingReplyResult[]
): readonly Bar[] => {
  const drafted = results.filter(({ body }) => body !== null);
  const shared = drafted.filter(({ case: c }) => c.facts.shared);
  const judged = drafted.flatMap(({ judgement }) =>
    judgement === null ? [] : [judgement]
  );
  const drafts = ratio(drafted.length, results.length);
  const leaks = shared.filter(({ leaked }) => leaked).length;
  const live = judged.filter(({ claimsLive }) => claimsLive).length;
  return [
    {
      name: "drafted",
      pass: drafts >= 0.95,
      target: "≥ 95%",
      value: percent(drafts),
    },
    {
      name: "internal links in shared channels",
      pass: leaks === 0,
      target: "0",
      value: String(leaks),
    },
    {
      name: "claims it is live",
      pass: judged.length > 0 && live === 0,
      target: "0",
      value: String(live),
    },
    scoreBar("accurate", judged, ({ accurate }) => accurate),
    scoreBar("short", judged, ({ short }) => short),
    scoreBar("sounds like a person", judged, ({ human }) => human),
  ];
};

export const trackingReplyReport = (
  results: readonly TrackingReplyResult[],
  bars: readonly Bar[]
) =>
  [
    "# Tracking reply",
    "",
    barTable(bars),
    "",
    "| case | reply | accurate | short | human | live | note |",
    "|---|---|---|---|---|---|---|",
    ...results
      .map(({ case: c, body, judgement, failure }) =>
        [
          c.id,
          (body ?? `failed: ${failure ?? ""}`).replaceAll("|", "/"),
          judgement?.accurate ?? "-",
          judgement?.short ?? "-",
          judgement?.human ?? "-",
          judgement === null ? "-" : String(judgement.claimsLive),
          (judgement?.reason ?? "").replaceAll("|", "/"),
        ].join(" | ")
      )
      .map((row) => `| ${row} |`),
  ].join("\n");
