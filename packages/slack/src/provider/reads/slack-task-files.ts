import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { withTaskFiles } from "@avazal/schema/tasks/task-files";
import type { Task, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { Effect } from "effect";
import { toTask } from "../../mapping/tasks/tasks";
import { CompletedUpload } from "../../schemas/responses";
import type { SlackListColumn, SlackListItem } from "../../schemas/surfaces";
import type { SessionCall } from "../../transport/wire";

type Surface<A> = Effect.Effect<A, ChatWriteError>;

interface TaskFilesDeps {
  readonly call: SessionCall<ChatWriteError>;
  readonly itemInfo: (
    fileId: ExternalId,
    itemId: ExternalId
  ) => Surface<{
    readonly columns: readonly SlackListColumn[];
    readonly item: SlackListItem;
  }>;
  readonly updateTask: (
    fileId: ExternalId,
    itemId: ExternalId,
    update: TaskValueUpdate
  ) => Surface<Task>;
}

const NOT_FILES = new Rejected({ reason: "This field can't hold files" });

export const makeTaskFiles = ({
  call,
  itemInfo,
  updateTask,
}: TaskFilesDeps): Required<Pick<ChatSession, "attachTaskFiles">> => ({
  attachTaskFiles: (fileId, itemId, { fieldId, fileIds }) =>
    Effect.gen(function* () {
      const { columns, item } = yield* itemInfo(fileId, itemId);
      if (
        columns.find((column) => column.id === fieldId)?.type !== "attachment"
      ) {
        return yield* NOT_FILES;
      }
      yield* call(
        "files.completeUploadExternal",
        { files: JSON.stringify(fileIds.map((id) => ({ id }))) },
        CompletedUpload
      );
      const current = toTask(columns, item).values[fieldId];
      return yield* updateTask(fileId, itemId, {
        fieldId,
        value: withTaskFiles(current, fileIds),
      });
    }).pipe(
      Effect.withSpan("SlackSurfaces.attachTaskFiles"),
      Effect.annotateLogs({ fileId, itemId, files: fileIds.length })
    ),
});
