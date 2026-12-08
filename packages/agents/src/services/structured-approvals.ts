import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import type {
  ApprovalStatus,
  AskAnswer,
} from "@avazal/schema/agents/runs/decisions-api";
import { AskId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import {
  ApprovalConflict,
  type ApprovalInput,
} from "@avazal/schema/public/run-ask";
import { Clock, Duration, Effect } from "effect";
import { approvalRows } from "../repositories/approval-rows";
import type { AskRecord } from "../repositories/ask-rows";
import { requesterOf } from "../repositories/requesters";
import { stateOf } from "../repositories/run-rows";
import type { RunDb } from "../repositories/run-store-context";
import type { RunRef, RunStoreShape } from "../repositories/run-store-shape";
import {
  actionHash,
  answeredEvents,
  askedEvents,
  closed,
  contentHash,
  expired,
  notApprover,
  notFound,
} from "./ask-content";

type Created =
  | { readonly tag: "created"; readonly id: AskId }
  | { readonly tag: "owner" | "conflict" | "closed" };

export const makeStructuredApprovals = (
  db: RunDb,
  sealed: SealedTablesShape,
  store: RunStoreShape,
  ttl: Duration.Duration
) => {
  const rows = approvalRows(db, sealed);
  const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

  const createApproval = Effect.fn("Asks.createApproval")(function* (
    run: RunRef,
    input: ApprovalInput
  ) {
    const id = yield* makeBrandedId(AskId, "aask");
    const at = yield* now;
    const { approval, action, ...question } = input;
    const hash = contentHash(input);
    const row = yield* rows.prepare({
      id,
      organizationId: run.organizationId,
      runId: run.id,
      question,
      action,
      actionHash: actionHash(action),
      status: "pending",
      createdAt: at,
      expiresAt: new Date(at.getTime() + Duration.toMillis(ttl)),
      requestId: approval.requestId,
      requestHash: hash,
      blocker: approval.blocker,
    });
    if (row === undefined) {
      return yield* Effect.dieMessage("Approval was not sealed");
    }
    const result = yield* store.appendLocked<Created>(
      run,
      askedEvents(id, input, true),
      async (tx, locked) => {
        if (locked.requesterUserId !== approval.approver) {
          return { value: { tag: "owner" } as const, take: 0 };
        }
        const existing = await rows.byRequest(tx, run, approval.requestId);
        if (existing !== undefined) {
          return {
            value:
              existing.hash === hash
                ? ({ tag: "created", id: existing.id as AskId } as const)
                : ({ tag: "conflict" } as const),
            take: 0,
          };
        }
        if (isFinal(stateOf(locked))) {
          return { value: { tag: "closed" } as const, take: 0 };
        }
        await rows.insert(tx, row);
        return { value: { tag: "created", id } as const, take: 2 };
      }
    );
    switch (result?.tag) {
      case "created":
        return result.id;
      case "owner":
        return yield* notApprover();
      case "conflict":
        return yield* new ApprovalConflict({
          message: "That request ID already names a different approval.",
        });
      default:
        return yield* closed();
    }
  });

  const approvalStatus = Effect.fn("Asks.approvalStatus")(function* (
    run: RunRef,
    id: AskId
  ) {
    const row = yield* rows.status(run, id);
    if (row === undefined) {
      return yield* notFound();
    }
    const at = yield* now;
    const status =
      row.status === "pending" && row.expiresAt <= at ? "expired" : row.status;
    return {
      askId: id,
      status,
      ...(row.answer === null ? {} : { answer: row.answer }),
    } satisfies ApprovalStatus;
  });

  const settle = (
    run: RunRef,
    id: AskId,
    actor: string,
    decision?: { member: Member; answer: AskAnswer; ask: AskRecord }
  ) =>
    Effect.gen(function* () {
      const at = yield* now;
      const answer = decision?.answer;
      const sealedAnswer =
        answer === undefined
          ? undefined
          : yield* rows.prepareAnswer(run, id, answer);
      const editedAction =
        answer?.decision === "edited" && decision?.ask.action != null
          ? actionHash({ tool: decision.ask.action.tool, input: answer.input })
          : undefined;
      const updates = {
        status: answer?.decision ?? ("withdrawn" as const),
        answer: sealedAnswer?.answer,
        decidedBy: decision?.member.userId,
        actionHash: editedAction,
      };
      const result = yield* store.appendLocked(
        run,
        answeredEvents(id, actor, answer),
        async (tx, locked) => {
          if (
            decision !== undefined &&
            locked.requesterUserId !== decision.member.userId
          ) {
            return { value: "owner" as const, take: 0 };
          }
          const state = stateOf(locked);
          if (isFinal(state)) {
            return { value: "closed" as const, take: 0 };
          }
          const value = await rows.transition(tx, run, id, at, updates);
          if (value === "settled" && state === "needs_input") {
            return { value, take: 2 };
          }
          return {
            value,
            take: value === "settled" || value === "waiting" ? 1 : 0,
          };
        }
      );
      switch (result) {
        case "alreadyWithdrawn":
        case "waiting":
        case "settled":
          return;
        case "owner":
          return yield* notApprover();
        case "expired":
          return yield* expired();
        case "missing":
        case undefined:
          return yield* notFound();
        default:
          return yield* closed();
      }
    });

  const decideApproval = Effect.fn("Asks.decideApproval")(function* (
    run: RunRef,
    id: AskId,
    member: Member,
    ask: AskRecord,
    answer: AskAnswer
  ) {
    const { name } = yield* requesterOf(db, member);
    return yield* settle(run, id, name, { member, ask, answer });
  });

  const withdrawApproval = Effect.fn("Asks.withdrawApproval")(
    (run: RunRef, id: AskId) => settle(run, id, "Runner")
  );

  return { createApproval, approvalStatus, withdrawApproval, decideApproval };
};
