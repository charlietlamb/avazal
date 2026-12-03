import { NO_CANDIDATES } from "@avazal/ambient/services/labels";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { Clock, Effect } from "effect";
import { jevState, reachesJev } from "../../src/domain/ambient/chat-input";
import { decidedLabel } from "../../src/domain/ambient/label";
import {
  ambientQuestions,
  topicAnswers,
} from "../../src/domain/ambient/questions";
import type { ChatArrival } from "../../src/repositories/ambient/chat-arrivals";
import { Jev, jevCostUsd } from "../../src/services/jev/jev";
import { type AmbientCase, AmbientCaseFile } from "../ambient-case";
import {
  type AmbientResult,
  ambientBars,
  missTable,
} from "../ambient-scorecard";
import { perfBars } from "../perf";
import { barTable } from "../report";
import { sensitivityBars, sweepTable } from "../sensitivity-scorecard";
import { defineSuite, everyBarPasses, readCaseFiles } from "../suite";

export const MESSAGE_ID = "1700000000.000200";
const THREAD_ROOT = "1700000000.000100";

export const caseArrival = (testCase: AmbientCase): ChatArrival => ({
  text: testCase.text,
  urls: [],
  sentAt: new Date(0),
  edited: false,
  files: false,
  mentioned: [],
  threadId: testCase.place === "thread" ? THREAD_ROOT : MESSAGE_ID,
  ownApp: false,
  place: {
    conversationId: "chcv_eval",
    kind: testCase.place === "dm" ? "dm" : "channel",
    direct: testCase.place === "dm",
    shared: testCase.shared,
  },
  author: {
    memberId: "U0EVAL",
    kind: testCase.author,
    orgId: null,
    groupIds: [],
  },
});

const ref: MessageRef = {
  source: "chat",
  conversationId: "chcv_eval",
  id: MESSAGE_ID,
};

const runCase = (testCase: AmbientCase) =>
  Effect.gen(function* () {
    const arrival = caseArrival(testCase);
    if (!reachesJev(arrival, MESSAGE_ID)) {
      return {
        case: testCase,
        label: decidedLabel(ref, undefined, NO_CANDIDATES).label,
        calledJev: false,
        latencyMs: 0,
        costUsd: 0,
      } satisfies AmbientResult;
    }
    const jev = yield* Jev;
    const topics = Object.keys(testCase.expected.about ?? {});
    const started = yield* Clock.currentTimeMillis;
    const decision = yield* jev.decide(
      jevState(arrival, MESSAGE_ID),
      ambientQuestions(topics)
    );
    const finished = yield* Clock.currentTimeMillis;
    return {
      case: testCase,
      label: decidedLabel(ref, decision, NO_CANDIDATES).label,
      answers: {
        messageType: decision.answers.message_type.probabilities,
        about: topicAnswers(topics, decision.answers),
      },
      calledJev: true,
      latencyMs: finished - started,
      costUsd: jevCostUsd(decision.usage),
    } satisfies AmbientResult;
  }).pipe(Effect.annotateLogs({ caseId: testCase.id }));

const score = (results: readonly AmbientResult[]) => {
  const bars = ambientBars(results);
  const perf = perfBars(
    { title: "Ambient", costPerThousandUsd: 0.1, unit: "messages" },
    results
  );
  const levels = sensitivityBars(results);
  const skipped = results.filter((r) => !r.calledJev).length;
  return {
    bars: [...bars, ...levels, ...perf],
    report: [
      "# Ambient classifier",
      "",
      `${results.length} cases from \`packages/ai/evals/ambient/\`, policy version ${DEFAULT_AMBIENT_POLICY.version}. ${skipped} never reached Jev and were labelled by rule.`,
      "",
      "Precision per question at the policy thresholds; gates are `message_type = bug`, `asks_action` and each trigger sensitivity level.",
      "",
      "## Bars",
      "",
      barTable(bars),
      "",
      "## Trigger sensitivity",
      "",
      barTable(levels),
      "",
      "### Sweep",
      "",
      sweepTable(results),
      "",
      "## Perf",
      "",
      barTable(perf),
      "",
      "## Misses",
      "",
      missTable(results),
      "",
    ].join("\n"),
  };
};

export const ambientCases = readCaseFiles(AmbientCaseFile, "ambient", [
  "cases.json",
  "calibration.json",
]);

export const ambientSuite = defineSuite({
  name: "ambient",
  title: "Ambient classifier",
  concurrency: 6,
  cases: ambientCases,
  idOf: (testCase) => testCase.id,
  run: runCase,
  score,
  gate: everyBarPasses,
});
