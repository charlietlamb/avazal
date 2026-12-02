import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import {
  columnNamed,
  columnsOf,
  createColumnParams,
  deleteColumnParams,
  LIST_COLUMN_CREATE,
  LIST_COLUMN_DELETE,
  LIST_COLUMN_UPDATE,
  type ListColumn,
  ListColumnCreated,
  ListFileInfo,
  updateColumnParams,
} from "@avazal/slack/mapping/lists/list-columns";
import { Effect } from "effect";
import { callSlack } from "./call-slack";
import { Acknowledged, confirmed, confirmedValue } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const columnIn = (teamId: string, fileId: string, columnId: string) =>
  callSlack(teamId, "files.info", { file: fileId }, ListFileInfo).pipe(
    Effect.map(({ file }) =>
      columnsOf(file).find((column) => column.id === columnId)
    )
  );

export const listColumnHandlers: SlackHandlers<
  "CreateListColumn" | "RenameListColumn" | "DeleteListColumn"
> = {
  CreateListColumn: {
    resync: false,
    run: (teamId, { fileId, viewId, name, type }) =>
      callSlack(
        teamId,
        LIST_COLUMN_CREATE,
        createColumnParams(fileId, viewId, name, type),
        ListColumnCreated
      ).pipe(
        Effect.flatMap(({ list }) =>
          confirmedValue(
            columnNamed(
              columnsOf(list).filter((column) => column.type === type),
              name
            )
          )
        ),
        Effect.map(({ id, key }) => ({ id, key }))
      ),
  },
  RenameListColumn: {
    resync: false,
    run: (teamId, { fileId, columnId, name }) =>
      columnIn(teamId, fileId, columnId).pipe(
        Effect.filterOrFail(
          (column): column is ListColumn => column !== undefined,
          () =>
            new SlackNotDone({
              reason: "column_not_found",
              method: LIST_COLUMN_UPDATE,
            })
        ),
        Effect.flatMap((column) =>
          callSlack(
            teamId,
            LIST_COLUMN_UPDATE,
            updateColumnParams(fileId, column, { name }),
            Acknowledged
          )
        ),
        Effect.zipRight(columnIn(teamId, fileId, columnId)),
        Effect.flatMap((column) => confirmed(column?.name === name))
      ),
  },
  DeleteListColumn: {
    resync: false,
    run: (teamId, { fileId, columnId }) =>
      columnIn(teamId, fileId, columnId).pipe(
        Effect.flatMap((column) =>
          column === undefined
            ? Effect.void
            : callSlack(
                teamId,
                LIST_COLUMN_DELETE,
                deleteColumnParams(fileId, column.key),
                Acknowledged
              ).pipe(
                Effect.zipRight(columnIn(teamId, fileId, columnId)),
                Effect.flatMap((after) => confirmed(after === undefined))
              )
        )
      ),
  },
};
