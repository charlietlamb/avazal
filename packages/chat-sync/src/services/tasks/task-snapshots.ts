import {
  type TaskRow,
  taskChanges,
  taskRowOf,
} from "@avazal/chat/domain/tasks/task-changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Clock, Effect, Option } from "effect";
import { taskSnapshotRows } from "../../repositories/task-snapshot-rows";
import { ProviderAccess } from "../connections/provider-access";
import type { SyncAccount, SyncWorkspace } from "../sync-store";

export const taskSnapshots = Effect.gen(function* () {
  const store = yield* taskSnapshotRows;
  const access = yield* ProviderAccess;

  const readRows = (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    fileId: ExternalId
  ) =>
    Effect.gen(function* () {
      for (const account of accounts) {
        const content = yield* access
          .asAccount(workspace, account.id, (session) =>
            session.tasks(fileId).pipe(
              Effect.catchTags({
                OutcomeUnknown: Effect.die,
                Rejected: Effect.die,
              })
            )
          )
          .pipe(
            Effect.catchTag("NotVisible", () =>
              Effect.succeed(Option.none<never>())
            )
          );
        if (Option.isSome(content)) {
          return Option.some(
            content.value.tasks.map(
              (task): TaskRow => taskRowOf(task, content.value.fields)
            )
          );
        }
      }
      return Option.none<readonly TaskRow[]>();
    });

  const refresh = (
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
        return;
      }
      const rows = yield* readRows(workspace, accounts, fileId);
      if (Option.isNone(rows)) {
        return;
      }
      const before = yield* store.load(scope, fileId);
      const events =
        before.length === 0
          ? []
          : taskChanges(fileId, before, rows.value, editorId ?? null);
      const now = new Date(yield* Clock.currentTimeMillis);
      yield* store.replace(
        scope,
        fileId,
        { before, after: rows.value },
        events,
        now
      );
    }).pipe(
      Effect.catchAllCause((cause) =>
        Effect.logWarning("task snapshot not updated", cause)
      ),
      Effect.annotateLogs({ fileId }),
      Effect.withSpan("TaskSnapshots.refresh")
    );

  return { refresh };
});
