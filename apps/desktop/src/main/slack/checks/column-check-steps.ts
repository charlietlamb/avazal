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
  type SlackColumnType,
  updateColumnParams,
  viewsOf,
} from "@avazal/slack/mapping/lists/list-columns";
import { ListItemInfo } from "@avazal/slack/schemas/surfaces";
import { Effect, Option, Schema } from "effect";
import { Acknowledged } from "../bridge/confirm";
import { type ListFile, type Probe, readList } from "./column-probe";

const CHECKED_TYPES = [
  "select",
  "number",
  "date",
  "checkbox",
  "user",
] as const satisfies readonly SlackColumnType[];

const PREFIX = "Avazal check ";
const RENAMED = " renamed";
const NEW_CHOICE = {
  label: "Avazal check",
  value: "OptAVAZCHK1",
  color: "blue",
};

const Members = Schema.Struct({
  members: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      is_bot: Schema.optional(Schema.Boolean),
      deleted: Schema.optional(Schema.Boolean),
    })
  ),
});
const Rows = Schema.Struct({
  items: Schema.Array(Schema.Struct({ id: Schema.String })),
});

const nameOf = (type: SlackColumnType) => `${PREFIX}${type}`;

const ours = (file: ListFile) =>
  columnsOf(file).filter((column) => column.name.startsWith(PREFIX));

const strays = (file: ListFile, baseline: ReadonlySet<string>) =>
  columnsOf(file).filter(
    (column) => column.name.startsWith(PREFIX) || !baseline.has(column.key)
  );

const choicesOf = (column: ListColumn | undefined): readonly unknown[] => {
  const choices = column?.options?.choices;
  return Array.isArray(choices) ? choices : [];
};

const describeColumn = (column: ListColumn | undefined) =>
  column === undefined
    ? { stored: false }
    : {
        stored: true,
        storedType: column.type,
        optionKeys: Object.keys(column.options ?? {}),
        keyIsId: column.key === column.id,
        keyPrefix: column.key.slice(0, 3),
        idPrefix: column.id.slice(0, 3),
      };

const visibility = (file: ListFile) => {
  const ids = new Set(ours(file).map((column) => column.id));
  return viewsOf(file).map((view, index) => {
    const present = (view.columns ?? []).filter(
      (column) => column !== null && ids.has(column.id)
    );
    return {
      view: index,
      present: present.length,
      visible: present.filter((column) => column?.visible).length,
    };
  });
};

const columnIn = (file: Option.Option<ListFile>, type: SlackColumnType) =>
  Option.flatMap(file, (found) =>
    Option.fromNullable(columnNamed(columnsOf(found), nameOf(type)))
  );

const renameAndDelete = (probe: Probe, listId: string, column: ListColumn) =>
  Effect.gen(function* () {
    const renamed = `${column.name}${RENAMED}`;
    yield* probe(
      2,
      LIST_COLUMN_UPDATE,
      updateColumnParams(listId, column, { name: renamed }),
      Acknowledged
    );
    yield* probe(
      2,
      LIST_COLUMN_UPDATE,
      updateColumnParams(listId, column, {
        options: {
          ...column.options,
          choices: [...choicesOf(column), NEW_CHOICE],
        },
      }),
      Acknowledged
    );
    yield* readList(probe, listId, 2, (file) => {
      const now = columnsOf(file).find((each) => each.key === column.key);
      return { renamed: now?.name === renamed, choices: choicesOf(now).length };
    });
    const remove = probe(
      2,
      LIST_COLUMN_DELETE,
      deleteColumnParams(listId, column.key),
      Acknowledged
    );
    yield* remove;
    yield* remove;
  });

const botCell = (probe: Probe, listId: string, column: ListColumn) =>
  Effect.gen(function* () {
    const bot = Option.flatMap(
      yield* probe(
        5,
        "users.list",
        { limit: "200" },
        Members,
        ({ members }) => ({
          botFound: members.some((member) => member.is_bot && !member.deleted),
        })
      ),
      ({ members }) =>
        Option.fromNullable(
          members.find((member) => member.is_bot && !member.deleted)
        )
    );
    const row = Option.flatMap(
      yield* probe(
        5,
        "slackLists.items.list",
        { list_id: listId, limit: "1" },
        Rows,
        ({ items }) => ({ rows: items.length })
      ),
      ({ items }) => Option.fromNullable(items[0])
    );
    if (Option.isNone(bot) || Option.isNone(row)) {
      return;
    }
    const botId = bot.value.id;
    yield* probe(
      5,
      "slackLists.items.update",
      {
        list_id: listId,
        cells: JSON.stringify([
          { row_id: row.value.id, column_id: column.id, user: [botId] },
        ]),
      },
      Acknowledged,
      () => ({ userPrefix: botId.slice(0, 1) })
    );
    yield* probe(
      5,
      "slackLists.items.info",
      { list_id: listId, id: row.value.id },
      ListItemInfo,
      ({ record }) => ({
        stored: record.fields.some(
          (field) =>
            field.column_id === column.id && field.user?.includes(botId)
        ),
      })
    );
  });

export const cleanUp = (
  probe: Probe,
  listId: string,
  baseline: ReadonlySet<string>
) =>
  Effect.gen(function* () {
    const before = yield* readList(probe, listId, "cleanup", (file) => ({
      ours: strays(file, baseline).length,
    }));
    yield* Effect.forEach(
      Option.match(before, {
        onNone: () => [],
        onSome: (file) => strays(file, baseline),
      }),
      (column) =>
        probe(
          "cleanup",
          LIST_COLUMN_DELETE,
          deleteColumnParams(listId, column.key),
          Acknowledged
        )
    );
    const after = yield* readList(probe, listId, "cleanup");
    return Option.getOrNull(
      Option.map(after, (file) =>
        strays(file, baseline).map(({ type, key }) => ({ type, key }))
      )
    );
  });

export const checksIn = (probe: Probe, listId: string, viewId: string) =>
  Effect.gen(function* () {
    yield* Effect.forEach(CHECKED_TYPES, (type) =>
      probe(
        1,
        LIST_COLUMN_CREATE,
        createColumnParams(listId, viewId, nameOf(type), type),
        ListColumnCreated,
        ({ list }) => ({
          type,
          returned: columnNamed(columnsOf(list), nameOf(type)) !== undefined,
        })
      )
    );
    const created = yield* readList(probe, listId, 1, (file) => ({
      columns: CHECKED_TYPES.map((type) => ({
        type,
        ...describeColumn(columnNamed(columnsOf(file), nameOf(type))),
      })),
    }));
    yield* readList(probe, listId, 3, (file) => ({ views: visibility(file) }));
    yield* Option.match(columnIn(created, "select"), {
      onNone: () => Effect.void,
      onSome: (column) => renameAndDelete(probe, listId, column),
    });
    yield* Option.match(columnIn(created, "user"), {
      onNone: () => Effect.void,
      onSome: (column) => botCell(probe, listId, column),
    });
  });
