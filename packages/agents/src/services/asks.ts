import { Database } from "@avazal/db/client";
import type {
  AskAnswer,
  AskExpired,
  AskNotFound,
  AskStatus,
  AskView,
  NotApprover,
} from "@avazal/schema/agents/runs/decisions-api";
import type { QuestionClosed } from "@avazal/schema/agents/runs/errors";
import type { AskAction } from "@avazal/schema/agents/runs/events";
import { type AgentRunId, AskId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import type { AskInput } from "@avazal/schema/public/run-ask";
import { Clock, Config, Context, Duration, Effect, Layer } from "effect";
import { ApprovalRows, ApprovalRowsLive } from "../repositories/approval-rows";
import { AskRows, AskRowsLive } from "../repositories/ask-rows";
import { requesterOf } from "../repositories/requesters";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

import {
  actionHash,
  answeredEvents,
  askedEvents,
  closed,
  expired,
  notApprover,
  notFound,
} from "./ask-content";
import { makeStructuredApprovals } from "./structured-approvals";

type RunRef = Pick<RunRow, "id" | "organizationId">;

export interface AsksShape
  extends Omit<ReturnType<typeof makeStructuredApprovals>, "decideApproval"> {
  readonly create: (run: RunRef, input: AskInput) => Effect.Effect<AskId>;
  readonly decide: (
    member: Member,
    id: AskId,
    answer: AskAnswer
  ) => Effect.Effect<
    void,
    AskNotFound | AskExpired | NotApprover | QuestionClosed
  >;
  readonly pending: (member: Member) => Effect.Effect<readonly AskView[]>;
  readonly unlocks: (
    runId: AgentRunId,
    action: AskAction
  ) => Effect.Effect<boolean>;
}

export class Asks extends Context.Tag("@avazal/agents/Asks")<
  Asks,
  AsksShape
>() {}

const UNLOCKING: readonly AskStatus[] = ["approved", "edited"];

export const AsksLive = Layer.effect(
  Asks,
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* AskRows;
    const approvalRows = yield* ApprovalRows;
    const store = yield* RunStore;
    const ttl = yield* Config.duration("AGENT_ASK_TTL").pipe(
      Config.withDefault(Duration.hours(24))
    );
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const { decideApproval, ...approvals } = makeStructuredApprovals(
      db,
      approvalRows,
      store,
      ttl
    );

    const create = Effect.fn("Asks.create")(function* (
      run: RunRef,
      input: AskInput
    ) {
      const id = yield* makeBrandedId(AskId, "aask");
      const at = yield* now;
      const { action, ...question } = input;
      yield* rows.insert({
        id,
        organizationId: run.organizationId,
        runId: run.id,
        question,
        action: action ?? null,
        actionHash: action === undefined ? null : actionHash(action),
        status: "pending",
        createdAt: at,
        expiresAt: new Date(at.getTime() + Duration.toMillis(ttl)),
      });
      yield* store.append(run, askedEvents(id, input));
      return id;
    });

    const decide = Effect.fn("Asks.decide")(function* (
      member: Member,
      id: AskId,
      answer: AskAnswer
    ) {
      if (member.agent !== undefined) {
        return yield* notApprover();
      }
      const ask = yield* Effect.flatten(
        rows.find(member.organizationId, id)
      ).pipe(Effect.mapError(notFound));
      const run = yield* Effect.flatten(
        store.find(member, ask.runId as AgentRunId)
      ).pipe(Effect.mapError(notApprover));
      if (ask.requestLookup != null) {
        return yield* decideApproval(
          { id: run.id, organizationId: member.organizationId },
          id,
          member,
          ask,
          answer
        );
      }
      if (ask.status !== "pending") {
        return yield* closed();
      }
      const at = yield* now;
      if (ask.expiresAt <= at) {
        return yield* expired();
      }
      const decided = yield* rows.decide({
        id,
        organizationId: ask.organizationId,
        answer,
        actionHash:
          answer.decision === "edited" && ask.action !== null
            ? actionHash({ tool: ask.action.tool, input: answer.input })
            : ask.actionHash,
        decidedBy: member.userId,
        at,
      });
      if (!decided) {
        return yield* closed();
      }
      const waiting = yield* rows.hasOtherPending(run.id, id);
      const requester = yield* requesterOf(db, member);
      const events = answeredEvents(id, requester.name, answer);
      yield* store.append(run, waiting ? events.slice(0, 1) : events);
    });

    const pending = Effect.fn("Asks.pending")(function* (member: Member) {
      const asks = yield* rows.pendingFor(member, yield* now);
      return asks.map(
        ({ question, action, id, runId, expiresAt, createdAt }): AskView => ({
          ...question,
          ...(action === null ? {} : { action }),
          id: id as AskId,
          runId: runId as AgentRunId,
          expiresAt,
          createdAt,
        })
      );
    });

    const unlocks = Effect.fn("Asks.unlocks")(function* (
      runId: AgentRunId,
      action: AskAction
    ) {
      return yield* rows.consume(
        runId,
        actionHash(action),
        UNLOCKING,
        yield* now
      );
    });

    return Asks.of({ create, decide, pending, unlocks, ...approvals });
  })
).pipe(Layer.provide(Layer.merge(AskRowsLive, ApprovalRowsLive)));
