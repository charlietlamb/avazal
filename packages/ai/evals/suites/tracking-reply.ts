import { Effect, Layer } from "effect";
import { DraftModelLive } from "../../src/services/drafts/draft-model";
import { internalLinks } from "../../src/services/tracking/reply-check";
import { draftReply } from "../../src/services/tracking/tracking-reply";
import { JudgeModel } from "../draft-judge";
import { defineSuite, everyBarPasses, readCases } from "../suite";
import {
  type TrackingReplyCase,
  TrackingReplyCaseFile,
} from "../tracking-reply-case";
import { judgeReply } from "../tracking-reply-judge";
import {
  type TrackingReplyResult,
  trackingReplyBars,
  trackingReplyReport,
} from "../tracking-reply-scorecard";

const runCase = (testCase: TrackingReplyCase) =>
  draftReply(testCase.facts).pipe(
    Effect.flatMap(({ text }) =>
      judgeReply(testCase, text).pipe(
        Effect.option,
        Effect.map(
          (judgement): TrackingReplyResult => ({
            case: testCase,
            body: text,
            failure: null,
            judgement: judgement._tag === "Some" ? judgement.value : null,
            leaked: internalLinks(text).length > 0,
          })
        )
      )
    ),
    Effect.catchTag("DraftFailed", ({ message }) =>
      Effect.succeed<TrackingReplyResult>({
        case: testCase,
        body: null,
        failure: message,
        judgement: null,
        leaked: false,
      })
    ),
    Effect.annotateLogs({ caseId: testCase.id })
  );

export const trackingReplyCases = readCases(
  TrackingReplyCaseFile,
  "tracking-reply",
  "cases.json"
);

export const TrackingReplyEvalLive = Layer.merge(DraftModelLive, JudgeModel);

export const trackingReplySuite = defineSuite({
  name: "tracking-reply",
  title: "Tracking reply drafts",
  concurrency: 4,
  cases: trackingReplyCases,
  idOf: (testCase) => testCase.id,
  run: runCase,
  score: (results) => {
    const bars = trackingReplyBars(results);
    return { bars, report: trackingReplyReport(results, bars) };
  },
  gate: everyBarPasses,
});
