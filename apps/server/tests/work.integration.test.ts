import { expect } from "bun:test";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { Shipments } from "@avazal/ambient/ports/shipments";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { Database } from "@avazal/db/client";
import {
  account,
  documentRevision,
  fileNode,
  githubDelivery,
  githubInstallation,
  organization,
  session,
} from "@avazal/db/schema";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { FileNode } from "@avazal/schema/documents/documents";
import type { Task } from "@avazal/schema/tasks/tasks";
import { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, ConfigProvider, Deferred, Effect, Fiber, Schema } from "effect";
import { githubInstallStore } from "../src/routes/github-install-store";
import {
  type CompletionDraft,
  enqueueWorkCompletion,
  lockCompletionItem,
  workCompletionStore,
} from "../src/routes/work-completion-store";
import { workDevelopmentStore } from "../src/routes/work-development-store";
import { workDevelopmentSuggestionStore } from "../src/routes/work-development-suggestion-store";
import { workDocumentsStore } from "../src/routes/work-documents-store";
import { workItemsStore } from "../src/routes/work-items-store";
import { githubInbox } from "../src/worker/github-inbox";
import { reconcileGithubProjection } from "../src/worker/github-projection";
import { makeGithubReconciliation } from "../src/worker/github-reconciliation";
import { githubReconciliationStore } from "../src/worker/github-reconciliation-store";
import { workCompletionLease } from "../src/worker/work-completion-lease";
import { makeWorkCompletionWorker } from "../src/worker/work-completion-worker";
import { makeWorkMergeObserver } from "../src/worker/work-merge-observer";
import { apiClient, apiWithoutWorker } from "./api-client";
import { recordingShipments } from "./recording-shipments";
import { signUpAsOwner } from "./worker/worker-harness";

const row: Task = {
  id: toExternalId("row-1"),
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
};

it.live(apiWithoutWorker(), 60_000)("work items and GitHub delivery", (it) => {
  it.effect(
    "deduplicates merge intentions, cancels stale dispatches, and reconciles Slack outcomes",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { owner, session: signedIn } =
            yield* signUpAsOwner("work-completion");
          const call = yield* apiClient(signedIn);
          const { organizationId, userId } = owner;
          const db = yield* Database;
          const items = workItemsStore(db);
          const [task] = yield* items.attach(
            {
              organizationId,
              sourceProvider: "slack",
              sourceWorkspaceId: "T1",
              sourceListId: "FC",
            },
            [row]
          );
          if (!task?.work) {
            return yield* Effect.dieMessage("Missing work identity");
          }
          const workItemId = task.work.id;
          const conversationId = toConversationId("chcv_work_complete");
          const fieldId = "done";
          const store = workCompletionStore(db);
          const leases = workCompletionLease(db);
          const surfaces = yield* ChatSurfaces;
          let checked = false;
          let writes = 0;
          let mode: "reject" | "unknown" | "success" = "unknown";
          const slackTask = (): Task => ({
            ...row,
            values: { done: { _tag: "Checkbox", checked } },
          });
          const fake = ChatSurfaces.of({
            ...surfaces,
            tasks: () =>
              Effect.sync(() => ({
                sourceWorkspaceId: "T1",
                ref: {
                  _tag: "SlackList",
                  conversationId,
                  fileId: toExternalId("FC"),
                },
                title: "Todos",
                fields: [
                  {
                    id: fieldId,
                    name: "Done",
                    type: { _tag: "Checkbox" },
                    role: "done",
                    editable: true,
                    system: false,
                    origin: "source",
                    sync: null,
                  },
                ],
                tasks: [slackTask()],
                members: [],
                link: null,
                capabilities: { create: true, comments: "native" },
                views: [],
                defaultView: null,
              })),
            updateTask: (_session, _conversation, _file, _row, update) =>
              Effect.suspend(() => {
                writes += 1;
                if (mode === "unknown") {
                  return Effect.fail(
                    new Rejected({ reason: "timeout", outcome: "unknown" })
                  );
                }
                if (mode === "reject") {
                  return Effect.fail(new Rejected({ reason: "read-only" }));
                }
                checked =
                  update.value._tag === "Checkbox" && update.value.checked;
                return Effect.succeed({
                  ...slackTask(),
                  sourceWorkspaceId: "T1",
                });
              }),
          });
          const worker = yield* makeWorkCompletionWorker.pipe(
            Effect.provideService(ChatSurfaces, fake)
          );
          const now = new Date(yield* Clock.currentTimeMillis);
          const manual: CompletionDraft = {
            organizationId,
            workItemId,
            actorId: userId,
            conversationId,
            fieldId,
            desired: true,
            origin: "manual",
            causeKey: "manual",
            pullNumber: null,
            ruleRevision: null,
            linkRevision: null,
          };
          const enable = items.setMergeRule(
            organizationId,
            workItemId,
            userId,
            true
          );
          const rule = yield* enable;
          const merge = {
            ...manual,
            origin: "merge" as const,
            causeKey: "merge:1:1:8:sha",
            pullNumber: 8,
            ruleRevision: rule?.revision ?? 0,
            linkRevision: 1,
          };
          const enqueueMerge = Effect.promise(() =>
            db.transaction(async (tx) => {
              const item = await lockCompletionItem(tx, merge);
              return (
                item &&
                enqueueWorkCompletion(
                  tx,
                  item,
                  merge,
                  item.completionVersion,
                  now
                )
              );
            })
          );
          const [first, duplicate] = yield* Effect.all(
            [enqueueMerge, enqueueMerge],
            { concurrency: 2 }
          );
          if (!first) {
            return yield* Effect.dieMessage("Missing merge operation");
          }
          expect(duplicate?.id).toBe(first.id);
          expect(
            (yield* call("/v1/work/completion/automatic", {
              method: "PUT",
              body: JSON.stringify({ enabled: true }),
            })).status
          ).toBe(200);
          expect(
            (yield* Effect.promise(() =>
              db.query.organization.findFirst({
                where: eq(organization.id, organizationId),
              })
            ))?.automaticWorkCompletion
          ).toBe(true);
          yield* items.setMergeRule(organizationId, workItemId, userId, false);
          yield* worker.processId(first.id);
          expect((yield* leases.read(first.id))?.state).toBe("cancelled");
          expect(writes).toBe(0);
          const unknown = yield* store.request(
            manual,
            first.version,
            undefined,
            now
          );
          if (!unknown) {
            return yield* Effect.dieMessage("Missing manual operation");
          }
          yield* worker.processId(unknown.id);
          yield* worker.processId(unknown.id);
          expect((yield* leases.read(unknown.id))?.state).toBe("unknown");
          expect((yield* leases.read(unknown.id))?.dueAt).toBeNull();
          expect(writes).toBe(1);
          mode = "reject";
          const repair = yield* store.request(
            { ...manual, origin: "repair", causeKey: "repair" },
            unknown.version,
            unknown.id,
            now
          );
          if (!repair) {
            return yield* Effect.dieMessage("Missing repair operation");
          }
          yield* worker.processId(repair.id);
          expect((yield* leases.read(repair.id))?.state).toBe("failed");
          expect((yield* leases.read(unknown.id))?.state).toBe("unknown");
          mode = "success";
          const fixed = yield* store.request(
            { ...manual, origin: "repair", causeKey: "repair-again" },
            repair.version,
            repair.id,
            now
          );
          if (!fixed) {
            return yield* Effect.dieMessage("Missing retry operation");
          }
          yield* worker.processId(fixed.id);
          expect((yield* leases.read(fixed.id))?.state).toBe("verified");
          expect((yield* leases.read(unknown.id))?.state).toBe("cancelled");
          const stale = yield* store.request(
            { ...manual, causeKey: "stale" },
            fixed.version,
            undefined,
            now
          );
          if (!stale) {
            return yield* Effect.dieMessage("Missing queued operation");
          }
          yield* enable;
          const reopen = yield* store.request(
            { ...manual, causeKey: "reopen", desired: false },
            stale.version,
            undefined,
            now
          );
          if (!reopen) {
            return yield* Effect.dieMessage("Missing reopen operation");
          }
          yield* worker.processId(stale.id);
          mode = "success";
          checked = true;
          yield* worker.processId(reopen.id);
          expect((yield* leases.read(stale.id))?.state).toBe("cancelled");
          expect((yield* leases.read(reopen.id))?.state).toBe("verified");
          expect(
            (yield* items.find(organizationId, workItemId))?.mergeEnabled
          ).toBe(false);
          expect(checked).toBe(false);
          expect(writes).toBe(4);

          yield* enable;
          const boundAt = new Date((yield* Clock.currentTimeMillis) + 1000);
          const mergedAt = new Date(boundAt.getTime() + 1000);
          const installationId = "909001";
          const repositoryId = "77";
          yield* Effect.promise(() =>
            db.insert(githubInstallation).values({
              id: installationId,
              organizationId,
              githubOwnerId: "555",
              repositoryIds: [repositoryId],
              boundAt,
            })
          );
          const pull = {
            id: "91",
            number: 9,
            url: "https://github.com/acme/app/pull/9",
            base: "main",
            head: "dev",
            headRepositoryId: repositoryId,
            headSha: "head",
            state: "open" as const,
            mergeSha: null,
            mergedAt: null,
          };
          const development = workDevelopmentStore(db);
          const link = yield* development.link(
            {
              organizationId,
              workItemId,
              installationId,
              repositoryId,
              conversationId,
              linkedByUserId: userId,
              observedAt: new Date(boundAt.getTime() - 250),
            },
            {
              kind: "branch",
              url: "https://github.com/acme/app/tree/dev",
              repository: "acme/app",
              branch: pull.head,
              branchesDeleted: false,
              pulls: [],
              selectedPullId: null,
            },
            null
          );
          const linked = yield* development.read(organizationId, workItemId);
          if (!(link && linked)) {
            return yield* Effect.dieMessage("Missing merge target");
          }
          const { shipments, recorded } = yield* recordingShipments;
          const publish = yield* makeWorkMergeObserver.pipe(
            Effect.provideService(ChatSurfaces, fake),
            Effect.provideService(Shipments, shipments)
          );
          const readingSource = yield* Deferred.make<void>();
          const readSource = yield* Deferred.make<void>();
          const publishOpen = yield* makeWorkMergeObserver.pipe(
            Effect.provideService(Shipments, shipments),
            Effect.provideService(
              ChatSurfaces,
              ChatSurfaces.of({
                ...fake,
                tasks: (...args) =>
                  Deferred.succeed(readingSource, undefined).pipe(
                    Effect.zipRight(Deferred.await(readSource)),
                    Effect.zipRight(fake.tasks(...args))
                  ),
              })
            )
          );
          const open = { ...link, pulls: [pull], selectedPullId: pull.id };
          const opening = yield* Effect.fork(
            publishOpen(linked, open, boundAt)
          );
          yield* Deferred.await(readingSource);
          const closingSnapshot = yield* development.read(
            organizationId,
            workItemId
          );
          expect(closingSnapshot?.projection?.selectedPullId).toBeNull();
          yield* Deferred.succeed(readSource, undefined);
          expect(yield* Fiber.join(opening)).toHaveLength(1);
          expect(
            (yield* items.find(organizationId, workItemId))?.mergeBaseline
              ?.pullId
          ).toBe(pull.id);
          const openLink = yield* development.read(organizationId, workItemId);
          if (!(closingSnapshot && openLink)) {
            return yield* Effect.dieMessage("Missing overlapping observations");
          }
          const pollStartedAt = new Date(boundAt.getTime() + 500);
          const deleteReceivedAt = new Date(mergedAt.getTime() + 1000);
          const refreshedAt = new Date(deleteReceivedAt.getTime() + 1000);
          const missing = {
            ...link,
            branchesDeleted: true,
            pulls: [],
            selectedPullId: null,
          };
          const pending = reconcileGithubProjection(open, missing, pull);
          const reconciliation = githubReconciliationStore(db);
          expect(
            yield* publish(closingSnapshot, pending, pollStartedAt)
          ).toHaveLength(0);
          expect(yield* publish(openLink, pending, pollStartedAt)).toHaveLength(
            1
          );
          expect(yield* recorded).toEqual([]);
          expect(
            yield* store.newest(organizationId, workItemId, reopen.version + 1)
          ).toBeUndefined();
          const pendingLink = yield* development.read(
            organizationId,
            workItemId
          );
          if (!pendingLink) {
            return yield* Effect.dieMessage("Missing pending merge target");
          }
          const absent = reconcileGithubProjection(
            pending,
            { ...missing, branchesDeleted: false },
            {
              ...pull,
              state: "merged",
              mergedAt: mergedAt.toISOString(),
              mergeSha: "merged",
              headSha: "advanced",
            },
            deleteReceivedAt
          );
          expect(yield* publish(pendingLink, absent, refreshedAt)).toHaveLength(
            1
          );
          expect(yield* recorded).toEqual([
            {
              organizationId,
              shipment: {
                _tag: "PullMerged",
                repo: "acme/app",
                number: 9,
                url: pull.url,
                mergedAt,
              },
            },
          ]);
          expect(yield* publish(pendingLink, absent, refreshedAt)).toHaveLength(
            0
          );
          expect(yield* recorded).toHaveLength(1);
          const completed = yield* store.newest(
            organizationId,
            workItemId,
            reopen.version + 1
          );
          if (!completed) {
            return yield* Effect.dieMessage(
              "Missing auto-deleted branch merge"
            );
          }
          const verifiedLink = yield* development.read(
            organizationId,
            workItemId
          );
          if (!verifiedLink) {
            return yield* Effect.dieMessage("Missing verified merge target");
          }
          const retryAt = new Date(refreshedAt.getTime() + 1000);
          expect(
            yield* reconciliation.publish(
              verifiedLink,
              reconcileGithubProjection(absent, missing, "transient"),
              retryAt
            )
          ).toHaveLength(1);
          const claimed = yield* leases.claim(completed, refreshedAt);
          expect(claimed?.state).toBe("applying");
        })
      )
  );
  it.effect(
    "document relations are idempotent and enforce tenant boundaries",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const first = yield* signUpAsOwner("document-work-owner");
          const second = yield* signUpAsOwner("document-work-other");
          const call = yield* apiClient(first.session);
          const created = yield* call("/v1/documents", {
            method: "POST",
            body: JSON.stringify({
              kind: "file",
              name: "Notes",
              parentId: null,
            }),
          });
          expect(created.status).toBe(201);
          const document = Schema.decodeUnknownSync(FileNode)(created.body);
          const db = yield* Database;
          const work = workItemsStore(db);
          const links = workDocumentsStore(db);
          const source = {
            sourceProvider: "slack" as const,
            sourceWorkspaceId: "T1",
            sourceListId: "F1",
          };
          const org = first.owner.organizationId;
          const otherOrg = second.owner.organizationId;
          const [mine] = yield* work.attach(
            { ...source, organizationId: org },
            [row]
          );
          const [other] = yield* work.attach(
            { ...source, organizationId: otherOrg },
            [row]
          );
          if (!(mine?.work && other?.work)) {
            return yield* Effect.dieMessage("Expected durable work identities");
          }
          const conversation = toConversationId("chcv_work_documents");
          const link = links.link(org, mine.work.id, document.id, conversation);
          yield* Effect.all([link, link], { concurrency: 2 });
          expect(yield* links.list(org, mine.work.id)).toEqual([
            { documentId: document.id },
          ]);
          expect(yield* links.list(otherOrg, mine.work.id)).toEqual([]);
          const denied = yield* links
            .link(otherOrg, other.work.id, document.id, conversation)
            .pipe(Effect.exit);
          expect(denied._tag).toBe("Failure");
          yield* links.unlink(otherOrg, mine.work.id, document.id);
          expect(yield* links.list(org, mine.work.id)).toHaveLength(1);
          yield* links.unlink(org, mine.work.id, document.id);
          expect(yield* links.list(org, mine.work.id)).toEqual([]);
          expect((yield* call(`/v1/documents/${document.id}`)).status).toBe(
            200
          );
        })
      )
  );

  it.effect(
    "work detail preserves other sections when a linked revision body is missing",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { owner, session: signedIn } = yield* signUpAsOwner(
            "work-detail-documents"
          );
          const { organizationId, userId } = owner;
          const db = yield* Database;
          const conversationId = toConversationId("chcv_work_detail_documents");
          const fileId = toExternalId("FD");
          const surfaces = yield* ChatSurfaces;
          const call = yield* apiClient(signedIn).pipe(
            Effect.provideService(ChatSurfaces, {
              ...surfaces,
              tasks: () =>
                Effect.succeed({
                  sourceWorkspaceId: "T1",
                  ref: { _tag: "SlackList", conversationId, fileId },
                  title: "Todos",
                  fields: [],
                  tasks: [row],
                  members: [],
                  link: null,
                  capabilities: { create: true, comments: "native" },
                  views: [],
                  defaultView: null,
                }),
            })
          );
          const createDocument = (name: string) =>
            call("/v1/documents", {
              method: "POST",
              body: JSON.stringify({ kind: "file", name, parentId: null }),
            }).pipe(
              Effect.map(({ body }) => Schema.decodeUnknownSync(FileNode)(body))
            );
          const readable = yield* createDocument("Readable");
          const missing = yield* createDocument("Missing body");
          const [task] = yield* workItemsStore(db).attach(
            {
              organizationId,
              sourceProvider: "slack",
              sourceWorkspaceId: "T1",
              sourceListId: fileId,
            },
            [row]
          );
          if (!task?.work) {
            return yield* Effect.dieMessage("Expected durable work identity");
          }
          const workItemId = task.work.id;
          const links = workDocumentsStore(db);
          yield* links.link(
            organizationId,
            workItemId,
            readable.id,
            conversationId
          );
          yield* links.link(
            organizationId,
            workItemId,
            missing.id,
            conversationId
          );
          const revisionId = "drev_body_not_uploaded";
          const createdAt = new Date(yield* Clock.currentTimeMillis);
          yield* Effect.promise(() =>
            db.transaction(async (tx) => {
              await tx.insert(documentRevision).values({
                id: revisionId,
                documentId: missing.id,
                organizationId,
                actorId: userId,
                origin: "native",
                bytes: 1,
                createdAt,
              });
              await tx
                .update(fileNode)
                .set({ revisionId })
                .where(eq(fileNode.id, missing.id));
            })
          );
          const reply = yield* call(
            `/v1/work/items/${workItemId}?conversationId=${conversationId}`
          );
          expect(reply.status).toBe(200);
          const detail = Schema.decodeUnknownSync(WorkItemDetail)(reply.body);
          expect(detail.documents).toHaveLength(2);
          expect(detail.documents).toContainEqual({
            _tag: "Readable",
            node: readable,
          });
          expect(detail.documents).toContainEqual({
            _tag: "Restricted",
            documentId: missing.id,
          });
          expect(detail.task.work?.id).toBe(workItemId);
          expect(detail.source.ref).toEqual({
            _tag: "SlackList",
            conversationId,
            fileId,
          });
          expect(detail.completion.version).toBe(0);
          expect(detail.development).toBeDefined();
          expect(detail.automation.enabled).toBe(false);
        })
      )
  );

  it.effect(
    "development links are versioned and require a repository grant in the todo tenant",
    () =>
      Effect.gen(function* () {
        const { owner } = yield* signUpAsOwner("work-development");
        const { owner: other } = yield* signUpAsOwner("work-development-other");
        const db = yield* Database;
        const { organizationId, userId } = owner;
        const [task] = yield* workItemsStore(db).attach(
          {
            organizationId,
            sourceProvider: "slack",
            sourceWorkspaceId: "T1",
            sourceListId: "F2",
          },
          [row]
        );
        if (!task?.work) {
          return yield* Effect.dieMessage("Expected durable work identity");
        }
        const observedAt = new Date(yield* Clock.currentTimeMillis);
        const store = workDevelopmentStore(db);
        const target = {
          organizationId,
          workItemId: task.work.id,
          linkedByUserId: userId,
          observedAt,
          conversationId: toConversationId("chcv_work_development"),
          installationId: "100099",
          repositoryId: "77",
        };
        yield* Effect.promise(() =>
          db.insert(githubInstallation).values({
            id: target.installationId,
            organizationId,
            githubOwnerId: "555",
            repositoryIds: ["77"],
            boundAt: observedAt,
          })
        );
        const link = {
          kind: "branch" as const,
          url: "https://github.com/acme/app/tree/dev",
          repository: "acme/app",
          branch: "dev",
          branchesDeleted: false,
          pulls: [],
          selectedPullId: null,
        };
        expect(
          yield* store.link({ ...target, repositoryId: "78" }, link, null)
        ).toBeNull();
        expect(
          yield* store.link(
            { ...target, organizationId: other.organizationId },
            link,
            null
          )
        ).toBeNull();
        const saved = yield* store.link(target, link, null);
        expect(saved?.version).toBe(1);
        const baseline = yield* store.read(organizationId, target.workItemId);
        const reconcile = githubReconciliationStore(db);
        if (!(saved && baseline)) {
          return yield* Effect.dieMessage("Missing saved development link");
        }
        const newerAt = new Date(observedAt.getTime() + 2);
        const olderAt = new Date(observedAt.getTime() + 1);
        const updated = { ...saved, repository: "acme/renamed" };
        yield* reconcile.publish(baseline, updated, newerAt);
        yield* reconcile.publish(baseline, saved, olderAt);
        yield* reconcile.publish(
          baseline,
          saved,
          new Date(newerAt.getTime() + 1)
        );
        expect(
          (yield* store.read(organizationId, target.workItemId))?.projection
        ).toEqual(updated);
        yield* reconcile.publish(
          baseline,
          { ...saved, branchesDeleted: true },
          new Date(newerAt.getTime() + 1)
        );
        expect(
          (yield* store.read(organizationId, target.workItemId))?.projection
        ).toEqual(updated);
        const observed = yield* store.read(organizationId, target.workItemId);
        if (!observed) {
          return yield* Effect.dieMessage("Missing updated development link");
        }
        yield* reconcile.publish(
          observed,
          { ...updated, branchesDeleted: true },
          new Date(newerAt.getTime() + 2)
        );
        expect(
          (yield* store.read(organizationId, target.workItemId))?.projection
        ).toEqual({ ...updated, branchesDeleted: true });
        expect(
          yield* store.link(target, link, 1, {
            observedAt: baseline.observedAt,
          })
        ).toBeNull();
        expect(yield* store.link(target, link, null)).toBeNull();
        expect(
          yield* store.read(other.organizationId, target.workItemId)
        ).toBeUndefined();
        expect(yield* store.unlink(organizationId, target.workItemId, 1)).toBe(
          true
        );
        expect(yield* store.unlink(organizationId, target.workItemId, 1)).toBe(
          false
        );
        const suggestions = workDevelopmentSuggestionStore(db);
        const scope = {
          organizationId,
          workItemId: target.workItemId,
          generation: 2,
        };
        const proposal = {
          ...scope,
          pullId: "91",
          repositoryId: "77",
          suggestedByUserId: userId,
          artifact: {
            repository: "acme/app",
            pull: {
              id: "91",
              number: 9,
              url: "https://github.com/acme/app/pull/9",
              base: "main",
              head: "dev",
              headRepositoryId: "77",
              headSha: "head",
              state: "open" as const,
              mergeSha: null,
              mergedAt: null,
            },
          },
        };
        const suggested = yield* suggestions.save(proposal);
        if (!suggested) {
          return yield* Effect.dieMessage("Missing development suggestion");
        }
        yield* suggestions.reject(scope, other.userId, suggested.id);
        expect((yield* suggestions.list(scope))[0]?.rejected).toBe(false);
        yield* suggestions.reject(scope, userId, suggested.id);
        expect((yield* suggestions.list(scope))[0]?.rejected).toBe(true);
        expect(yield* suggestions.save(proposal)).toBeUndefined();
        const collaborator = { ...proposal, suggestedByUserId: other.userId };
        expect(yield* suggestions.save(collaborator)).toMatchObject({
          pullId: proposal.pullId,
          suggestedByUserId: other.userId,
          rejected: false,
        });
        expect(yield* suggestions.save(collaborator)).toBeUndefined();
        const retargeted = {
          ...proposal,
          artifact: {
            ...proposal.artifact,
            pull: { ...proposal.artifact.pull, base: "release" },
          },
        };
        expect(yield* suggestions.save(retargeted)).toMatchObject({
          artifact: { pull: { id: proposal.pullId, base: "release" } },
          rejected: false,
        });
        expect(yield* suggestions.save(retargeted)).toBeUndefined();
        expect(
          yield* store.link(target, link, null, {
            revision: 2,
            suggestionId: suggested.id,
          })
        ).toBeNull();
        expect((yield* store.link(target, link, null))?.version).toBe(3);
        yield* reconcile.publish(
          observed,
          { ...updated, branchesDeleted: true },
          new Date(newerAt.getTime() + 3)
        );
        const [withChip] = yield* workItemsStore(db).attach(
          {
            organizationId,
            sourceProvider: "slack",
            sourceListId: "F2",
            sourceWorkspaceId: "T1",
          },
          [row]
        );
        expect(withChip?.work?.development).toEqual({
          kind: "branch",
          label: "dev",
          state: "linked",
        });
        const recordDeletion = (branch: string, receivedAt: Date) =>
          Effect.promise(() =>
            db.insert(githubDelivery).values({
              id: crypto.randomUUID(),
              event: "delete",
              installationId: target.installationId,
              repositoryId: target.repositoryId,
              facts: { deletedBranch: branch },
              receivedAt,
              dueAt: receivedAt,
            })
          );
        const beforeDeletion = yield* store.read(
          organizationId,
          target.workItemId
        );
        if (!beforeDeletion) {
          return yield* Effect.dieMessage("Missing branch before deletion");
        }
        yield* recordDeletion("other", newerAt);
        yield* recordDeletion("dev", new Date(observedAt.getTime() - 1));
        expect(
          yield* reconcile.pendingBranchDeletion(beforeDeletion, "dev")
        ).toBeUndefined();
        yield* recordDeletion("dev", newerAt);
        yield* recordDeletion("dev", newerAt);
        expect(
          yield* reconcile.pendingBranchDeletion(beforeDeletion, "dev")
        ).toEqual(newerAt);
        expect(
          (yield* store.link(
            { ...target, observedAt: new Date(newerAt.getTime() + 1) },
            link,
            3
          ))?.version
        ).toBe(4);
        yield* recordDeletion("dev", olderAt);
        const relinked = yield* store.read(organizationId, target.workItemId);
        if (!relinked) {
          return yield* Effect.dieMessage("Missing relinked branch");
        }
        expect(
          yield* reconcile.pendingBranchDeletion(relinked, "dev")
        ).toBeUndefined();
        expect(relinked.projection).toEqual({ ...link, version: 4 });
        yield* Effect.promise(() =>
          db
            .update(githubInstallation)
            .set({ repositoryIds: [] })
            .where(eq(githubInstallation.id, target.installationId))
        );
        const [revoked] = yield* workItemsStore(db).attach(
          {
            organizationId,
            sourceProvider: "slack",
            sourceListId: "F2",
            sourceWorkspaceId: "T1",
          },
          [row]
        );
        expect(revoked?.work?.development).toBeUndefined();
      })
  );

  it.effect(
    "a racing live observation cannot drop a durably received branch deletion",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { owner } = yield* signUpAsOwner("work-delete-race");
          const db = yield* Database;
          const { organizationId, userId } = owner;
          const [task] = yield* workItemsStore(db).attach(
            {
              organizationId,
              sourceProvider: "slack",
              sourceWorkspaceId: "T1",
              sourceListId: "FDR",
            },
            [row]
          );
          if (!task?.work) {
            return yield* Effect.dieMessage("Missing work identity");
          }
          const { id: workItemId } = task.work;
          const now = yield* Clock.currentTimeMillis;
          const observedAt = new Date(now - 2000);
          const installationId = "909002";
          const repositoryId = "77";
          yield* Effect.promise(() =>
            db.insert(githubInstallation).values({
              id: installationId,
              organizationId,
              githubOwnerId: "555",
              repositoryIds: [repositoryId],
              boundAt: observedAt,
            })
          );
          const developments = workDevelopmentStore(db);
          const linked = yield* developments.link(
            {
              organizationId,
              workItemId,
              installationId,
              repositoryId,
              conversationId: toConversationId("chcv_work_delete"),
              linkedByUserId: userId,
              observedAt,
            },
            {
              kind: "branch",
              repository: "acme/app",
              url: "https://github.com/acme/app/tree/dev",
              branch: "dev",
              branchesDeleted: false,
              pulls: [],
              selectedPullId: null,
            },
            null
          );
          const before = yield* developments.read(organizationId, workItemId);
          if (!(linked && before)) {
            return yield* Effect.dieMessage("Missing initial link");
          }
          const store = githubReconciliationStore(db);
          let observations = 0;
          const server = yield* Effect.acquireRelease(
            Effect.sync(() =>
              Bun.serve({
                hostname: "127.0.0.1",
                port: 0,
                fetch: async (request) => {
                  switch (new URL(request.url).pathname) {
                    case "/app/installations/909002/access_tokens":
                      return Response.json({ token: "fixture" });
                    case "/repositories/77":
                      return Response.json({
                        id: 77,
                        owner: { login: "acme" },
                        name: "app",
                      });
                    case "/repos/acme/app/git/matching-refs/heads/dev":
                      observations += 1;
                      if (observations === 1) {
                        const winner = await Effect.runPromise(
                          store.publish(before, linked, new Date(now - 1000))
                        );
                        expect(winner).toHaveLength(1);
                        return Response.json([]);
                      }
                      return Response.json([
                        { ref: "refs/heads/dev", object: { sha: "new" } },
                      ]);
                    case "/repos/acme/app/pulls":
                    case "/repos/acme/app/activity":
                      return Response.json([]);
                    default:
                      return new Response(null, { status: 404 });
                  }
                },
              })
            ),
            (server) => Effect.promise(() => server.stop(true))
          );
          const { privateKey } = generateKeyPairSync("rsa", {
            modulusLength: 2048,
          });
          const worker = yield* makeGithubReconciliation.pipe(
            Effect.provideService(
              Shipments,
              (yield* recordingShipments).shipments
            ),
            Effect.withConfigProvider(
              ConfigProvider.fromMap(
                new Map([
                  ["GITHUB_APP_ID", "1"],
                  ["GITHUB_APP_SLUG", "fixture"],
                  [
                    "GITHUB_APP_PRIVATE_KEY",
                    privateKey.export({ type: "pkcs8", format: "pem" }),
                  ],
                  ["GITHUB_API_ORIGIN", server.url.origin],
                ])
              )
            )
          );
          const id = crypto.randomUUID();
          const refreshId = crypto.randomUUID();
          yield* Effect.promise(() =>
            db.insert(githubDelivery).values([
              {
                id,
                event: "delete",
                installationId,
                repositoryId,
                facts: { deletedBranch: "dev" },
                receivedAt: new Date(now),
                dueAt: new Date(now),
              },
              {
                id: refreshId,
                event: "pull_request",
                installationId,
                repositoryId,
                facts: {},
                receivedAt: new Date(now),
                dueAt: new Date(now),
              },
            ])
          );
          yield* worker.process(refreshId);
          expect(observations).toBe(2);
          expect(
            (yield* developments.read(organizationId, workItemId))?.projection
          ).toMatchObject({
            branchAbsenceVerified: true,
            attention: "identity",
            version: linked.version,
          });
          yield* worker.process(id);
          const receipt = yield* Effect.promise(() =>
            db.query.githubDelivery.findFirst({
              where: eq(githubDelivery.id, id),
            })
          );
          expect(receipt?.reconciledAt).toBeInstanceOf(Date);
          const beforeFailure = yield* developments.read(
            organizationId,
            workItemId
          );
          if (!beforeFailure) {
            return yield* Effect.dieMessage("Missing observed branch");
          }
          const retryAt = new Date(beforeFailure.observedAt.getTime() + 1000);
          expect(
            (yield* store.stale(retryAt)).some(
              ({ row }) => row.workItemId === workItemId
            )
          ).toBe(true);
          yield* store.deferPoll(beforeFailure, retryAt);
          yield* store.deferPoll(beforeFailure, beforeFailure.observedAt);
          expect(yield* developments.read(organizationId, workItemId)).toEqual({
            ...beforeFailure,
            pollAttemptedAt: retryAt,
          });
          expect(
            (yield* store.stale(retryAt)).some(
              ({ row }) => row.workItemId === workItemId
            )
          ).toBe(false);
          expect(
            (yield* store.stale(new Date(retryAt.getTime() + 1))).some(
              ({ row }) => row.workItemId === workItemId
            )
          ).toBe(true);
        })
      )
  );

  it.effect(
    "concurrent Slack attachments converge and saving a rule requires no GitHub link",
    () =>
      Effect.gen(function* () {
        const first = yield* signUpAsOwner("work-first");
        const second = yield* signUpAsOwner("work-second");
        const store = workItemsStore(yield* Database);
        const source = {
          organizationId: first.owner.organizationId,
          sourceProvider: "slack" as const,
          sourceWorkspaceId: "T1",
          sourceListId: "F1",
        };
        const [one, two] = yield* Effect.all(
          [store.attach(source, [row]), store.attach(source, [row])],
          { concurrency: 2 }
        );
        const work = one[0]?.work;
        if (!work) {
          throw new Error("Slack row did not resolve to work");
        }
        expect(work.mergeRule).toEqual({ enabled: false, revision: 0 });
        expect(two[0]?.work).toEqual(work);
        const [other] = yield* store.attach(
          { ...source, organizationId: second.owner.organizationId },
          [row]
        );
        expect(other?.work?.id).not.toBe(work.id);
        expect(
          yield* store.setMergeRule(
            second.owner.organizationId,
            work.id,
            second.owner.userId,
            true
          )
        ).toBeUndefined();
        const set = (enabled: boolean) =>
          store.setMergeRule(
            source.organizationId,
            work.id,
            first.owner.userId,
            enabled
          );
        expect(yield* set(true)).toEqual({ enabled: true, revision: 1 });
        expect(yield* set(true)).toEqual({ enabled: true, revision: 1 });
        expect((yield* store.attach(source, [row]))[0]?.work).toEqual({
          ...work,
          mergeRule: { enabled: true, revision: 1 },
        });
        expect(yield* set(false)).toEqual({ enabled: false, revision: 2 });
      })
  );

  it.effect(
    "an installation intent is bound to its actor, organization, session and lifetime and is consumed once",
    () =>
      Effect.gen(function* () {
        const { owner } = yield* signUpAsOwner("installation");
        const db = yield* Database;
        const now = new Date();
        const [signedIn] = yield* Effect.promise(() =>
          db.select().from(session).where(eq(session.userId, owner.userId))
        );
        if (!signedIn) {
          throw new Error("Missing session");
        }
        yield* Effect.promise(() =>
          db
            .update(session)
            .set({ activeOrganizationId: owner.organizationId })
            .where(eq(session.id, signedIn.id))
        );
        yield* Effect.promise(() =>
          db.insert(account).values({
            id: crypto.randomUUID(),
            accountId: "123",
            providerId: "github-connect",
            userId: owner.userId,
            createdAt: now,
            updatedAt: now,
          })
        );
        const store = githubInstallStore(db);
        const actor = { ...owner, sessionId: signedIn.id };
        const expires = new Date(now.getTime() + 60_000);
        const state = yield* store.begin(actor, expires);
        if (!state) {
          throw new Error("Missing intent");
        }
        const grant = { githubOwnerId: "222", repositoryIds: ["333"] };
        expect(yield* store.ready(actor, state, now, "123")).toBe(false);
        expect(
          yield* store.prepare(
            { ...actor, organizationId: "wrong" },
            state,
            now,
            "123"
          )
        ).toBe(false);
        expect(
          yield* store.prepare(
            { ...actor, sessionId: "wrong" },
            state,
            now,
            "123"
          )
        ).toBe(false);
        expect(
          yield* store.prepare({ ...actor, userId: "wrong" }, state, now, "123")
        ).toBe(false);
        expect(yield* store.prepare(actor, state, expires, "123")).toBe(false);
        expect(yield* store.prepare(actor, state, now, "123")).toBe(true);
        expect(yield* store.ready(actor, state, now, "999")).toBe(false);
        const bind = store.bind(actor, state, now, "123", "55", grant);
        const outcomes = yield* Effect.all([bind, bind], { concurrency: 2 });
        expect(outcomes.sort()).toEqual(["bound", "forbidden"]);
        expect(yield* store.count(owner.organizationId)).toBe(1);
      })
  );

  it.effect(
    "the public setup URL only redirects; confirmation requires the active session",
    () =>
      Effect.gen(function* () {
        const call = yield* apiClient({ jar: { header: () => "" } });
        const query =
          "?state=4b71948f-4f2d-42f9-986e-b110214f4346&installation_id=55";
        expect(
          (yield* call(`/v1/work/connections/github/setup${query}`)).status
        ).toBe(302);
        expect(
          (yield* call(`/v1/work/connections/github/confirm${query}`)).status
        ).toBe(401);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "signed webhook retries acknowledge one durable delivery; an unsigned body never lands",
    () =>
      Effect.gen(function* () {
        const secret = "fixture-webhook-secret";
        const call = yield* apiClient({ jar: { header: () => "" } }).pipe(
          Effect.withConfigProvider(
            ConfigProvider.fromMap(new Map([["GITHUB_WEBHOOK_SECRET", secret]]))
          )
        );
        const db = yield* Database;
        const body = '{ "zen": "fixture" }';
        const deliveryId = "4b71948f-4f2d-42f9-986e-b110214f4346";
        const send = (value: string, payload = body) =>
          call("/webhooks/github/events", {
            method: "POST",
            headers: {
              "x-github-delivery": deliveryId,
              "x-github-event": "ping",
              "x-hub-signature-256": value,
            },
            body: payload,
          });
        expect((yield* send("sha256=1234")).status).toBe(401);
        const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
        expect((yield* send(signature)).status).toBe(202);
        expect((yield* send(signature)).status).toBe(202);
        const oversized = JSON.stringify({ zen: "x".repeat(25 * 1024 * 1024) });
        const oversizedSignature = `sha256=${createHmac("sha256", secret).update(oversized).digest("hex")}`;
        expect((yield* send(oversizedSignature, oversized)).status).toBe(400);
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(githubDelivery)
            .where(eq(githubDelivery.id, deliveryId))
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]?.event).toBe("ping");
        const inbox = githubInbox(db);
        const now = new Date(yield* Clock.currentTimeMillis);
        expect((yield* inbox.due(now)).map(({ id }) => id)).toContain(
          deliveryId
        );
        expect((yield* inbox.claim(deliveryId, now))?.fence).toBe(1);
        expect(yield* inbox.claim(deliveryId, now)).toBeUndefined();
        const expired = new Date(now.getTime() + 5 * 60_000);
        expect((yield* inbox.claim(deliveryId, expired))?.fence).toBe(2);
        yield* inbox.settle(deliveryId, 1, expired);
        const nextExpiry = new Date(expired.getTime() + 5 * 60_000);
        expect((yield* inbox.due(nextExpiry)).map(({ id }) => id)).toContain(
          deliveryId
        );
        yield* inbox.settle(deliveryId, 2, expired);
        expect(
          (yield* inbox.due(nextExpiry)).map(({ id }) => id)
        ).not.toContain(deliveryId);
      }).pipe(Effect.scoped)
  );
});
