import { expect } from "bun:test";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import {
  chatFile,
  chatRateBudget,
  chatTaskRow,
  chatWorkspace,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  type ChatAccountId,
  ExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, count, eq } from "drizzle-orm";
import { Effect, Either, Fiber, Option } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { ProviderAccess } from "../../src/services/connections/provider-access";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { SyncStore } from "../../src/services/sync-store";
import { connect, drainJobs, harness, takeJobs } from "../harness";

const { alice } = DEFAULT_WORKSPACE;

const ITEMS = 1100;

const SCHEMA = [
  { id: "Col0", key: "name", type: "text", is_primary_column: true },
  { id: "Col1", key: "todo_completed", type: "todo_completed" },
];

const largeList = (slug: string) =>
  Effect.gen(function* () {
    const { organizationId } = yield* connect(slug, alice);
    yield* drainJobs();
    const db = yield* Database;
    const [workspace] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    const workspaceId = toWorkspaceId(workspace?.id);
    const fake = yield* SlackFake;
    const list = yield* fake.surfaces.addList({
      title: "Backlog",
      user: alice,
      schema: SCHEMA,
      items: Array.from({ length: ITEMS }, (_, index) => ({
        fields: { Col0: { text: `Backlog item ${index + 1}` } },
      })),
    });
    const fileId = ExternalId.make(list.id);
    const inFile = and(
      eq(chatTaskRow.workspaceId, workspaceId),
      eq(chatTaskRow.fileId, fileId)
    );
    const ofFile = and(
      eq(chatFile.workspaceId, workspaceId),
      eq(chatFile.externalId, fileId)
    );
    const synced = Effect.gen(function* () {
      const [rows] = yield* Effect.promise(() =>
        db.select({ rows: count() }).from(chatTaskRow).where(inFile)
      );
      const [file] = yield* Effect.promise(() =>
        db
          .select({ syncedAt: chatFile.tasksSyncedAt })
          .from(chatFile)
          .where(ofFile)
      );
      return { rows: rows?.rows ?? 0, syncedAt: file?.syncedAt ?? null };
    });
    const forget = Effect.promise(async () => {
      await db.delete(chatTaskRow).where(inFile);
      await db.update(chatFile).set({ tasksSyncedAt: null }).where(ofFile);
    });
    const seeFile = (yield* ChatIngest).followUps(workspaceId, [
      { _tag: "FetchFile", fileId, editorId: undefined },
    ]);
    const snapshotJobs = Effect.map(takeJobs, (jobs) =>
      jobs.filter((job) => job._tag === "ChatSnapshotList")
    );
    return { fake, fileId, forget, seeFile, snapshotJobs, synced, workspaceId };
  });

it.live(harness(true, {}, RateBudgetsUnlimited), 120_000)(
  "list snapshots",
  (it) => {
    it.effect(
      "a list sync sees before it was ever snapshotted is queued once for a full snapshot",
      () =>
        Effect.gen(function* () {
          const list = yield* largeList("snapshot_seen");

          yield* list.seeFile;
          expect(yield* list.snapshotJobs).toEqual([
            {
              _tag: "ChatSnapshotList",
              workspaceId: list.workspaceId,
              fileId: list.fileId,
            },
          ]);

          yield* list.seeFile;
          expect(yield* list.snapshotJobs).toEqual([]);
        })
    );

    it.effect(
      "the snapshot job stores every item of a list past 1,000 and marks it synced",
      () =>
        Effect.gen(function* () {
          const list = yield* largeList("snapshot_full");
          yield* list.seeFile;
          yield* list.forget;
          expect(yield* list.synced).toEqual({ rows: 0, syncedAt: null });

          yield* (yield* ChatSync).handle({
            _tag: "ChatSnapshotList",
            workspaceId: list.workspaceId,
            fileId: list.fileId,
          });

          const after = yield* list.synced;
          expect(after.rows).toBe(ITEMS);
          expect(after.syncedAt).toBeInstanceOf(Date);
        })
    );

    it.effect(
      "a rate-limited snapshot fails for the queue to defer and leaves the list unsynced",
      () =>
        Effect.gen(function* () {
          const list = yield* largeList("snapshot_limited");
          yield* list.seeFile;
          yield* list.forget;
          yield* list.fake.rateLimit("slackLists.items.list", "1 minute", {
            calls: 10,
          });

          const failed = yield* Effect.flip(
            (yield* ChatSync).handle({
              _tag: "ChatSnapshotList",
              workspaceId: list.workspaceId,
              fileId: list.fileId,
            })
          );

          expect(failed._tag).toBe("RateLimited");
          expect(yield* list.synced).toEqual({ rows: 0, syncedAt: null });
        })
    );
  }
);

const SNAPSHOTS = 4;

it.live(harness(true), 180_000)("list snapshots on the shared budget", (it) => {
  it.effect(
    "a member's live list read and edit get Slack's budget while snapshots run",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("snapshot_budget", alice);
        yield* drainJobs();
        const db = yield* Database;
        const [row] = yield* Effect.promise(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.organizationId, organizationId))
        );
        const workspaceId = toWorkspaceId(row?.id);
        const fake = yield* SlackFake;
        const addList = (title: string, items: number) =>
          Effect.map(
            fake.surfaces.addList({
              title,
              user: alice,
              schema: SCHEMA,
              items: Array.from({ length: items }, (_, index) => ({
                fields: { Col0: { text: `${title} ${index + 1}` } },
              })),
            }),
            (list) => ExternalId.make(list.id)
          );
        const backlogs = yield* Effect.forEach(
          Array.from({ length: SNAPSHOTS }, (_, index) => `Backlog ${index}`),
          (title) => addList(title, 300)
        );
        const today = yield* addList("Today", 1);
        yield* (yield* ChatIngest).followUps(
          workspaceId,
          [...backlogs, today].map((fileId) => ({
            _tag: "FetchFile" as const,
            fileId,
            editorId: undefined,
          }))
        );
        yield* takeJobs;
        yield* Effect.promise(() => db.delete(chatRateBudget));

        const sync = yield* ChatSync;
        const snapshots = yield* Effect.fork(
          Effect.forEach(
            backlogs,
            (fileId) =>
              Effect.either(
                sync.handle({ _tag: "ChatSnapshotList", workspaceId, fileId })
              ),
            { concurrency: "unbounded" }
          )
        );
        yield* Effect.sleep("2 seconds");

        const store = yield* SyncStore;
        const workspace = Option.getOrThrow(
          yield* store.workspace(workspaceId)
        );
        const [account] = yield* store.activeAccounts(workspaceId);
        const member = yield* Effect.either(
          (yield* ProviderAccess).asAccount(
            workspace,
            account?.id as ChatAccountId,
            (session) =>
              Effect.gen(function* () {
                const read = yield* session.tasks(today);
                return yield* session.updateTask(
                  today,
                  read.tasks[0]?.id as ExternalId,
                  {
                    fieldId: "Col1",
                    value: { _tag: "Checkbox", checked: true },
                  }
                );
              }).pipe(
                Effect.catchTags({
                  OutcomeUnknown: Effect.die,
                  Rejected: Effect.die,
                })
              )
          )
        );
        yield* Fiber.interrupt(snapshots);

        expect(Either.isLeft(member) ? member.left._tag : "ok").toBe("ok");
        expect(
          (yield* fake.surfaces.listItem(
            today,
            Option.getOrThrow(Either.getOrThrow(member)).id
          ))?.fields.get("Col1")
        ).toMatchObject({ checkbox: true });
      })
  );
});
