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
  type SlackColumnType,
  updateColumnParams,
  viewsOf,
} from "@avazal/slack/mapping/lists/list-columns";
import { ListItemInfo } from "@avazal/slack/schemas/surfaces";
import { Clock, Effect, Option, Ref, Schema } from "effect";
import { callSlack } from "../bridge/call-slack";
import { Acknowledged } from "../bridge/confirm";
import { ImportApi } from "../import/import-api";
import { toSlackFailure } from "../transport/slack-errors";
import type { SlackWeb } from "../transport/web-api";
import type {
  ColumnCheckStep,
  ColumnChecksReport,
} from "./column-checks-report";

export const DISPOSABLE_LIST = "F0CD6C1JAF4";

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
const NEEDS_SERVER = "not run: needs the server OAuth client";

const NOT_RUN = [
  {
    check: 4,
    method: "slackLists.items.update",
    token: "oauth",
    reason: NEEDS_SERVER,
  },
  {
    check: 6,
    method: LIST_COLUMN_CREATE,
    token: "oauth",
    reason: NEEDS_SERVER,
  },
] as const;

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

export class ColumnChecksRefused extends Schema.TaggedError<ColumnChecksRefused>()(
  "ColumnChecksRefused",
  { listId: Schema.String }
) {}

type Observed = Readonly<Record<string, unknown>>;
type ListFile = (typeof ListFileInfo.Type)["file"];

type Probe = <A, I>(
  check: ColumnCheckStep["check"],
  method: string,
  params: Readonly<Record<string, string>>,
  schema: Schema.Schema<A, I>,
  observe?: (value: A) => Observed
) => Effect.Effect<Option.Option<A>, never, SlackWeb>;

const nameOf = (type: SlackColumnType) => `${PREFIX}${type}`;

const ours = (file: ListFile) =>
  columnsOf(file).filter((column) => column.name.startsWith(PREFIX));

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

const probeIn =
  (teamId: string, steps: Ref.Ref<readonly ColumnCheckStep[]>): Probe =>
  (check, method, params, schema, observe = () => ({})) => {
    const args = Object.keys(params);
    const record = (step: ColumnCheckStep) =>
      Ref.update(steps, (all) => [...all, step]);
    return callSlack(teamId, method, params, schema).pipe(
      Effect.tapBoth({
        onSuccess: (value) =>
          record({ check, method, args, ok: true, observed: observe(value) }),
        onFailure: (error) =>
          record({
            check,
            method,
            args,
            ok: false,
            error: toSlackFailure(error).reason,
          }),
      }),
      Effect.option
    );
  };

const readList = (
  probe: Probe,
  listId: string,
  check: ColumnCheckStep["check"],
  observe: (file: ListFile) => Observed = () => ({})
) =>
  probe(check, "files.info", { file: listId }, ListFileInfo, ({ file }) =>
    observe(file)
  ).pipe(Effect.map(Option.map(({ file }) => file)));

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

const cleanUp = (probe: Probe, listId: string) =>
  Effect.gen(function* () {
    const before = yield* readList(probe, listId, "cleanup", (file) => ({
      ours: ours(file).length,
    }));
    yield* Effect.forEach(
      Option.match(before, { onNone: () => [], onSome: ours }),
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
        ours(file).map(({ type, key }) => ({ type, key }))
      )
    );
  });

const checksIn = (probe: Probe, listId: string, viewId: string) =>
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

export const runColumnChecks = (
  listId: string,
  appVersion: string
): Effect.Effect<
  ColumnChecksReport,
  ColumnChecksRefused,
  SlackWeb | ImportApi
> =>
  listId === DISPOSABLE_LIST
    ? Effect.gen(function* () {
        const at = new Date(yield* Clock.currentTimeMillis).toISOString();
        const steps = yield* Ref.make<readonly ColumnCheckStep[]>([]);
        const connections = yield* Effect.flatMap(
          ImportApi,
          (api) => api.connections
        ).pipe(Effect.orElseSucceed(() => []));
        const session = yield* Effect.reduce(
          connections,
          Option.none<{ readonly probe: Probe; readonly file: ListFile }>(),
          (found, { teamId }) => {
            const probe = probeIn(teamId, steps);
            return Option.isSome(found)
              ? Effect.succeed(found)
              : readList(probe, listId, "setup", (file) => ({
                  views: viewsOf(file).length,
                })).pipe(Effect.map(Option.map((file) => ({ probe, file }))));
          }
        );
        const left = yield* Option.match(session, {
          onNone: () => Effect.succeed([]),
          onSome: ({ probe, file }) =>
            Effect.zipRight(
              Option.match(Option.fromNullable(viewsOf(file)[0]), {
                onNone: () => Effect.void,
                onSome: (view) => checksIn(probe, listId, view.id),
              }),
              cleanUp(probe, listId)
            ),
        });
        return {
          appVersion,
          at,
          listId,
          session: Option.isSome(session),
          steps: yield* Ref.get(steps),
          notRun: NOT_RUN,
          left,
        };
      }).pipe(Effect.withSpan("SlackColumnChecks.run"))
    : Effect.fail(new ColumnChecksRefused({ listId }));
