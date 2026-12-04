import { parseArgs } from "node:util";
import { DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Schema } from "effect";
import { ChatArrivalsLive } from "../src/repositories/ambient/chat-arrivals";
import { JevLive } from "../src/services/jev/jev";
import { feedbackCases } from "./ambient-feedback";
import { runSuite } from "./suite";
import { ambientCases, ambientSuite } from "./suites/ambient";
import { classifySuite } from "./suites/classify";
import { DraftsEvalLive, draftsSuite } from "./suites/drafts";
import { todoMovesSuite } from "./suites/todo-moves";
import {
  TrackingReplyEvalLive,
  trackingReplySuite,
} from "./suites/tracking-reply";
import { triggerDescribeSuite } from "./suites/trigger-describe";
import { TriggerDescribeEvalLive } from "./trigger-describe/eval-live";

const SuiteName = Schema.Literal(
  "ambient",
  "classify",
  "drafts",
  "todo-moves",
  "tracking-reply",
  "trigger-describe"
);

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    suite: { type: "string" },
    feedback: { type: "string" },
  },
});

const JevEvalLive = JevLive.pipe(Layer.provide(FetchHttpClient.layer));

const FeedbackLive = ChatArrivalsLive.pipe(
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const ambient = (organizationId: string | undefined) =>
  organizationId === undefined
    ? runSuite(ambientSuite)
    : runSuite({
        ...ambientSuite,
        cases: Effect.zipWith(
          ambientCases,
          feedbackCases(organizationId).pipe(
            Effect.provide(FeedbackLive),
            Effect.orDie
          ),
          (golden, feedback) => [...golden, ...feedback]
        ),
      });

const suites: Readonly<
  Record<typeof SuiteName.Type, Effect.Effect<boolean, unknown>>
> = {
  ambient: ambient(values.feedback).pipe(Effect.provide(JevEvalLive)),
  classify: runSuite(classifySuite).pipe(Effect.provide(JevEvalLive)),
  drafts: runSuite(draftsSuite).pipe(Effect.provide(DraftsEvalLive)),
  "todo-moves": runSuite(todoMovesSuite).pipe(Effect.provide(JevEvalLive)),
  "tracking-reply": runSuite(trackingReplySuite).pipe(
    Effect.provide(TrackingReplyEvalLive)
  ),
  "trigger-describe": runSuite(triggerDescribeSuite).pipe(
    Effect.provide(TriggerDescribeEvalLive)
  ),
};

Schema.decodeUnknown(SuiteName)(values.suite).pipe(
  Effect.flatMap((name) => suites[name]),
  Effect.tap((passed) =>
    Effect.sync(() => {
      process.exitCode = passed ? 0 : 1;
    })
  ),
  Effect.runPromise
);
