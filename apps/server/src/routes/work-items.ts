import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import { organization } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { Documents } from "@avazal/documents/documents";
import { JobQueue } from "@avazal/jobs";
import { permits } from "@avazal/schema/access/org-permissions";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { CompletionWake } from "../worker/due-wakes";
import {
  refreshWorkMergeEnqueuer,
  workCompletionEnqueuer,
} from "../worker/work-completion-jobs";
import { answered } from "./chat/chat-errors";
import { completedAtSource, completionField } from "./work-completion-source";
import { receiptOf, workCompletionStore } from "./work-completion-store";
import {
  readVisibleDevelopment,
  workDevelopmentStore,
} from "./work-development-store";
import { readWorkDocuments } from "./work-documents-read";
import { workDocumentsStore } from "./work-documents-store";
import { readWorkItemSource } from "./work-item-source";
import { mergeRule, workItemsStore, workOf } from "./work-items-store";

type WorkSource = Effect.Effect.Success<ReturnType<typeof readWorkItemSource>>;

export const WorkApiLive = HttpApiBuilder.group(AvazalApi, "work", (handlers) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const store = workItemsStore(db);
    const completion = workCompletionStore(db);
    const surfaces = yield* ChatSurfaces;
    const documents = yield* Documents;
    const links = workDocumentsStore(db);
    const developments = workDevelopmentStore(db);
    const queue = yield* JobQueue;
    const completionWake = yield* CompletionWake;
    const refresh = refreshWorkMergeEnqueuer(queue);
    const notify = workCompletionEnqueuer(queue);
    const query = tracedQuery("WorkApi");
    const completionStatus = (
      organizationId: string,
      id: WorkItemId,
      { row, source, task }: WorkSource
    ) =>
      Effect.gen(function* () {
        const [org] = yield* query("automaticEnabled")(() =>
          db
            .select({ enabled: organization.automaticWorkCompletion })
            .from(organization)
            .where(eq(organization.id, organizationId))
        );
        const op = yield* completion.newest(
          organizationId,
          id,
          row.completionVersion
        );
        const fieldId = completionField(source);
        return {
          version: row.completionVersion,
          operation: op ? receiptOf(op) : null,
          writable: fieldId !== undefined,
          completed: fieldId !== undefined && completedAtSource(task, fieldId),
          automaticEnabled: org?.enabled ?? false,
        };
      });
    return handlers
      .handle("detail", ({ path, urlParams }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const read = yield* readWorkItemSource(
            store,
            surfaces,
            member,
            path.id,
            urlParams.conversationId
          ).pipe(answered("WorkApi.detail.source"));
          const automation = mergeRule(read.row);
          return yield* Effect.all(
            {
              task: Effect.succeed({ ...read.task, work: workOf(read.row) }),
              source: Effect.succeed(read.source),
              automation: Effect.succeed(automation),
              completion: completionStatus(
                member.organizationId,
                path.id,
                read
              ),
              development: readVisibleDevelopment(
                developments,
                member.organizationId,
                path.id
              ),
              documents: readWorkDocuments(links, documents, member, path.id),
            },
            { concurrency: "unbounded" }
          );
        }).pipe(Effect.withSpan("WorkApi.detail"))
      )
      .handle("setMergeRule", ({ path, payload }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          yield* readWorkItemSource(
            store,
            surfaces,
            member,
            path.id,
            payload.conversationId
          );
          const rule = yield* store.setMergeRule(
            member.organizationId,
            path.id,
            member.userId,
            payload.enabled
          );
          if (!rule) {
            return yield* new WriteNotFound();
          }
          if (rule.enabled) {
            yield* refresh({
              _tag: "RefreshWorkMerge",
              organizationId: member.organizationId,
              workItemId: path.id,
              ruleRevision: rule.revision,
            }).pipe(Effect.ignoreLogged);
          }
          return rule;
        }).pipe(answered("WorkApi.setMergeRule"))
      )
      .handle("setArchived", ({ path, payload }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          yield* readWorkItemSource(
            store,
            surfaces,
            member,
            path.id,
            payload.conversationId
          );
          const archived = yield* store.setArchived(
            member.organizationId,
            path.id,
            payload.archived
          );
          if (archived === undefined) {
            return yield* new WriteNotFound();
          }
          return { archived };
        }).pipe(answered("WorkApi.setArchived"))
      )
      .handle("completion", ({ path, urlParams }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const read = yield* readWorkItemSource(
            store,
            surfaces,
            member,
            path.id,
            urlParams.conversationId
          );
          return yield* completionStatus(member.organizationId, path.id, read);
        }).pipe(answered("WorkApi.completion"))
      )
      .handle("complete", ({ path, payload }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const { source } = yield* readWorkItemSource(
            store,
            surfaces,
            member,
            path.id,
            payload.conversationId
          ).pipe(answered("WorkApi.complete.source"));
          const fieldId = completionField(source);
          if (!fieldId) {
            return yield* new HttpApiError.Conflict();
          }
          const now = new Date(yield* Clock.currentTimeMillis);
          const op = yield* completion.request(
            {
              organizationId: member.organizationId,
              workItemId: path.id,
              conversationId: payload.conversationId,
              actorId: member.userId,
              desired: payload.desired,
              causeKey: `request:${payload.requestId}`,
              origin: payload.repair ? "repair" : "manual",
              fieldId,
              ruleRevision: null,
              linkRevision: null,
              pullNumber: null,
            },
            payload.expectedVersion,
            payload.repair,
            now
          );
          if (!op) {
            return yield* new HttpApiError.Conflict();
          }
          if (op.state === "queued") {
            yield* completionWake.nudge;
            yield* notify({
              _tag: "CompleteWorkItem",
              operationId: op.id,
            }).pipe(Effect.ignoreLogged);
          }
          return receiptOf(op);
        }).pipe(Effect.withSpan("WorkApi.complete"))
      )
      .handle("automaticCompletion", ({ payload }) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          if (
            member.agent ||
            !permits(member.role, { organization: ["update"] })
          ) {
            return yield* new HttpApiError.Forbidden();
          }
          yield* query("automaticCompletion")(() =>
            db
              .update(organization)
              .set({ automaticWorkCompletion: payload.enabled })
              .where(eq(organization.id, member.organizationId))
          );
          return payload;
        }).pipe(Effect.withSpan("WorkApi.automaticCompletion"))
      );
  })
);
