import { createHash } from "node:crypto";
import { Database } from "@avazal/db/client";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import {
  type AskAnswer,
  AskExpired,
  AskNotFound,
  type AskStatus,
  type AskView,
  NotApprover,
} from "@avazal/schema/agents/runs/decisions-api";
import { QuestionClosed } from "@avazal/schema/agents/runs/errors";
import type { AskAction, RunEvent } from "@avazal/schema/agents/runs/events";
import { type AgentRunId, AskId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import type { AskInput } from "@avazal/schema/public/run-ask";
import { Clock, Config, Context, Duration, Effect, Layer } from "effect";
import { AskRows, AskRowsLive } from "../repositories/ask-rows";
import { requesterOf } from "../repositories/requesters";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

type RunRef = Pick<RunRow, "id" | "organizationId">;

export interface AsksShape {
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

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])])
    );
  }
  return value;
};

export const actionHash = (action: AskAction) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(action)))
    .digest("hex");

const ANSWER_LABEL: Readonly<Record<AskAnswer["decision"], string>> = {
  approved: "Approved",
  edited: "Approved with edits",
  dismissed: "Dismissed",
  replied: "Replied",
};

const answerText = (answer: AskAnswer) =>
  answer.decision === "replied" ? answer.text : ANSWER_LABEL[answer.decision];

const UNLOCKING: readonly AskStatus[] = ["approved", "edited"];

const notFound = () => new AskNotFound({ message: "No ask with that id." });

const notApprover = () =>
  new NotApprover({
    message: "Only the person who started this run can answer its asks.",
  });

const closed = () =>
  new QuestionClosed({ message: "That ask has already been answered." });

const expired = () =>
  new AskExpired({
    message: "That ask expired. The agent will need to ask again.",
  });

export const AsksLive = Layer.effect(
  Asks,
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* AskRows;
    const store = yield* RunStore;
    const ttl = yield* Config.duration("AGENT_ASK_TTL").pipe(
      Config.withDefault(Duration.hours(24))
    );
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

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
      const asked: RunEvent = {
        _tag: "Asked",
        questionId: RunQuestionId.make(id),
        text: input.question,
        options: (input.options ?? []).map((label) => ({
          label,
          recommended: false,
        })),
        detail: input.detail,
        link: input.link,
        action,
      };
      yield* store.append(run, [
        { event: asked, key: `ask:${id}` },
        { event: { _tag: "StateChanged", state: "needs_input" }, key: null },
      ]);
      return id;
    });

    const decide = Effect.fn("Asks.decide")(function* (
      member: Member,
      id: AskId,
      answer: AskAnswer
    ) {
      const ask = yield* Effect.flatten(
        rows.find(member.organizationId, id)
      ).pipe(Effect.mapError(notFound));
      const run = yield* Effect.flatten(
        store.find(member, ask.runId as AgentRunId)
      ).pipe(Effect.mapError(notApprover));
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
      yield* store.append(run, [
        {
          event: {
            _tag: "Answered",
            questionId: RunQuestionId.make(id),
            answer: answerText(answer),
            by: requester.name,
            decision: answer.decision,
          },
          key: `answer:${id}`,
        },
        ...(waiting
          ? []
          : [
              {
                event: { _tag: "StateChanged", state: "working" } as const,
                key: null,
              },
            ]),
      ]);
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

    return Asks.of({ create, decide, pending, unlocks });
  })
).pipe(Layer.provide(AskRowsLive));
