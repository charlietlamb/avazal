import type { Settled } from "@avazal/agents/ports/run-settled";
import { Database } from "@avazal/db/client";
import { member as memberTable } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import { messagesOwner } from "@avazal/schema/ambient/triggers/trigger";
import { MemberId } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";
import { runRoutes } from "../../domain/triggers/routes";
import { AmbientNotices } from "./notices";

export class RunNotices extends Context.Tag("@avazal/ambient/RunNotices")<
  RunNotices,
  { readonly settled: (settled: Settled) => Effect.Effect<void> }
>() {}

const decodeRunId = Schema.decodeUnknownOption(AgentRunId);
const quietFinish = ({ run, outcome }: Settled) =>
  outcome === "finished" &&
  (run.triggerCause === "manual" ||
    Option.exists(runRoutes(run.routes), messagesOwner));

export const RunNoticesLive = Layer.effect(
  RunNotices,
  Effect.gen(function* () {
    const db = yield* Database;
    const notices = yield* AmbientNotices;

    const memberOf = (organizationId: string, userId: string) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({ id: memberTable.id })
            .from(memberTable)
            .where(
              and(
                eq(memberTable.organizationId, organizationId),
                eq(memberTable.userId, userId)
              )
            )
            .limit(1)
        ),
        (rows) => Option.map(Arr.head(rows), (row) => MemberId.make(row.id))
      );

    const send = (settled: Settled, runId: AgentRunId, who: MemberId) => {
      const { run, outcome, seq } = settled;
      const subject = {
        _tag: "Avazal" as const,
        id: runId,
        message: null,
        thread: null,
      };
      return notices.send(
        { organizationId: run.organizationId, userId: run.requesterUserId },
        { runId, stepKey: stepKeys.runNotice(runId, outcome, seq) },
        Effect.succeed({
          effect: {
            _tag: "Notify" as const,
            subject,
            who,
            template: "agent_report" as const,
            outcome,
          },
          recipientId: run.requesterUserId,
          target: subject,
        })
      );
    };

    const settled = (settled: Settled) =>
      Effect.gen(function* () {
        const runId = decodeRunId(settled.run.id);
        const who = yield* memberOf(
          settled.run.organizationId,
          settled.run.requesterUserId
        );
        if (Option.isNone(runId) || Option.isNone(who)) {
          return yield* Effect.logInfo("run notice skipped, no requester");
        }
        if (quietFinish(settled)) {
          return yield* Effect.logInfo(
            "run notice skipped, a try run or routed to owner"
          );
        }
        yield* send(settled, runId.value, who.value);
      }).pipe(
        Effect.catchTag("BudgetExceeded", (error) =>
          Effect.logWarning("run notice over budget", error)
        ),
        Effect.orDie,
        Effect.annotateLogs({ runId: settled.run.id }),
        Effect.withSpan("RunNotices.settled")
      );

    return RunNotices.of({ settled });
  })
);
