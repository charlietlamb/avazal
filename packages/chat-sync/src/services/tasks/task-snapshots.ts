import {
  type TaskRow,
  taskChanges,
  taskRowOf,
} from "@avazal/chat/domain/tasks/task-changes";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Clock, Effect, Option } from "effect";
import { taskSnapshotRows } from "../../repositories/task-snapshot-rows";
import { ProviderAccess } from "../connections/provider-access";
import { ListReads } from "../surfaces/list-reads";
import type { SyncAccount, SyncWorkspace } from "../sync-store";

interface ReadList {
  readonly accountId: ChatAccountId;
  readonly content: TaskContent;
}

export const taskSnapshots = Effect.gen(function* () {
  const store = yield* taskSnapshotRows;
  const access = yield* ProviderAccess;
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
        return yield* forgetList(fileId);
      }
      const seed = Option.isSome(lists)
        ? yield* lists.value.prepareSeed(fileId)
        : undefined;
      const read = yield* readList(workspace, accounts, fileId);
      if (Option.isNone(read)) {
        return yield* forgetList(fileId);
      }
      const { content } = read.value;
      const rows = content.tasks.map(
        (task): TaskRow => taskRowOf(task, content.fields)
      );
      const persist = Effect.gen(function* () {
        const before = yield* store.load(scope, fileId);
        const events =
          before.length === 0
            ? []
            : taskChanges(fileId, before, rows, editorId ?? null);
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* store.replace(
          scope,
          fileId,
          { before, after: rows },
          events,
          now
        );
      });
      if (seed === undefined) {
        yield* persist;
      } else {
        yield* seed(read.value.accountId, content, editorId, persist);
      }
    }).pipe(
      Effect.catchAllCause((cause) =>
        Effect.logWarning("task snapshot not updated", cause)
      ),
      Effect.annotateLogs({ fileId }),
      Effect.withSpan("TaskSnapshots.refresh")
    );

  return { refresh };
});
