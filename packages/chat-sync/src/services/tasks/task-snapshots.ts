import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  fresherRows,
  type TaskRow,
  taskChanges,
  taskRowOf,
} from "@avazal/chat/domain/tasks/task-changes";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import { inBackground } from "@avazal/chat/ports/read-priority";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Clock, Effect, Option } from "effect";
import { taskSnapshotRows } from "../../repositories/task-snapshot-rows";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess } from "../connections/provider-access";
import { ListReads } from "../surfaces/list-reads";
import { type SyncAccount, SyncStore, type SyncWorkspace } from "../sync-store";

const listIds = (changes: readonly ChatChange[]) => [
  ...new Set(
    changes.flatMap((change) =>
      change._tag === "FileUpserted" && change.file.mode === "list"
        ? [change.file.id]
        : []
    )
  ),
];

interface ReadList {
  readonly accountId: ChatAccountId;
  readonly content: TaskContent;
}

export const taskSnapshots = Effect.gen(function* () {
  const store = yield* taskSnapshotRows;
  const access = yield* ProviderAccess;
  const sync = yield* SyncStore;
  const jobs = yield* ChatJobs;
  const lists = yield* Effect.serviceOption(ListReads);

  const readList = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fileId: ExternalId
  ) =>
    Effect.gen(function* () {
      for (const account of accounts) {
        const content = yield* access
          .asAccount(workspace, account.id, (session) =>
            inBackground(session.tasks(fileId)).pipe(
              Effect.catchTags({
                OutcomeUnknown: Effect.die,
                Rejected: Effect.die,
              })
            )
          )
          .pipe(
            Effect.catchTag("ProviderNotVisible", () =>
              Effect.succeed(Option.none<never>())
            )
          );
        if (Option.isSome(content)) {
          return Option.some<ReadList>({
            accountId: account.id,
            content: content.value,
          });
        }
      }
      return Option.none<ReadList>();
    });

  const forgetList = (fileId: ExternalId) =>
    Option.match(lists, {
      onNone: () => Effect.void,
      onSome: (reads) => Effect.asVoid(reads.forget(fileId)),
    });

  const seedList = (
    fileId: ExternalId,
    read: ReadList,
    editorId: ExternalId | undefined
  ) =>
    Option.match(lists, {
      onNone: () => Effect.void,
      onSome: (reads) =>
        reads.seed(read.accountId, fileId, read.content, editorId),
    });

  const replace = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fileId: ExternalId,
    editorId: ExternalId | undefined
  ) =>
    Effect.gen(function* () {
      const scope = {
        organizationId: workspace.organizationId,
        workspaceId: workspace.id,
      };
      if (!(yield* store.isList(scope, fileId))) {
        return yield* forgetList(fileId);
      }
      const read = yield* readList(workspace, accounts, fileId);
      if (Option.isNone(read)) {
        return yield* forgetList(fileId);
      }
      const { content } = read.value;
      const rows = content.tasks.map(
        (task): TaskRow => taskRowOf(task, content.fields)
      );
      yield* seedList(fileId, read.value, editorId);
      const now = new Date(yield* Clock.currentTimeMillis);
      yield* store.replace(
        scope,
        fileId,
        (before) => {
          const after = fresherRows(before, rows);
          return Option.some({
            change: { before, after },
            events:
              before.length === 0
                ? []
                : taskChanges(fileId, before, after, editorId ?? null),
          });
        },
        now
      );
    }).pipe(Effect.annotateLogs({ fileId }));

  const refresh = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fileId: ExternalId,
    editorId: ExternalId | undefined
  ) =>
    replace(workspace, accounts, fileId, editorId).pipe(
      Effect.catchAllCause((cause) =>
        Effect.zipRight(
          forgetList(fileId),
          Effect.logWarning("task snapshot not updated", cause)
        )
      ),
      Effect.withSpan("TaskSnapshots.refresh")
    );

  const snapshot = (workspaceId: ChatWorkspaceId, fileId: ExternalId) =>
    Effect.gen(function* () {
      const workspace = yield* sync.workspace(workspaceId);
      if (Option.isNone(workspace)) {
        return;
      }
      const accounts = yield* sync.activeAccounts(workspaceId);
      yield* replace(workspace.value, accounts, fileId, undefined);
    }).pipe(Effect.withSpan("TaskSnapshots.snapshot"));

  const seen = (workspaceId: ChatWorkspaceId, changes: readonly ChatChange[]) =>
    store.unsynced(workspaceId, listIds(changes)).pipe(
      Effect.flatMap((fileIds) =>
        Effect.forEach(
          fileIds,
          (fileId) =>
            jobs.enqueue({ _tag: "ChatSnapshotList", workspaceId, fileId }),
          { discard: true }
        )
      ),
      Effect.catchTag("Transient", (error) =>
        Effect.logWarning("list snapshot not enqueued").pipe(
          Effect.annotateLogs({ reason: error.reason })
        )
      ),
      Effect.withSpan("TaskSnapshots.seen")
    );

  return { refresh, seen, snapshot };
});
