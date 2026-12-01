import { Either, Schema } from "effect";
import { type Method, ok, slackError } from "./slack-fake-workspace";

interface FakeColumn {
  readonly id: string;
  readonly key: string;
  name: string;
  options?: Readonly<Record<string, unknown>>;
  readonly type: string;
}

interface FakeViewColumn {
  readonly id: string;
  readonly key: string;
  readonly position: number;
  readonly visible: boolean;
}

export interface FakeList {
  readonly id: string;
  readonly maxColumns?: number;
  readonly rows?: readonly string[];
  readonly views: readonly string[];
}

const COLUMN_TYPES: ReadonlySet<string> = new Set([
  "text",
  "number",
  "select",
  "date",
  "user",
  "channel",
  "canvas",
  "rating",
  "vote",
  "checkbox",
  "attachment",
  "email",
  "phone",
  "message",
  "link",
  "created_by",
  "last_edited_by",
  "created_time",
  "last_edited_time",
]);

const decodeOptions = Schema.decodeUnknownEither(
  Schema.parseJson(Schema.Record({ key: Schema.String, value: Schema.Unknown }))
);
const decodeCells = Schema.decodeUnknownEither(
  Schema.parseJson(
    Schema.Array(
      Schema.Struct({
        row_id: Schema.String,
        column_id: Schema.String,
        user: Schema.optional(Schema.Array(Schema.String)),
      })
    )
  )
);

const CAMEL_CASE = /[A-Z]/;

const snakeCased = (value: unknown): boolean =>
  typeof value !== "object" || value === null
    ? true
    : Object.entries(value).every(
        ([key, nested]) => !CAMEL_CASE.test(key) && snakeCased(nested)
      );

const strictOptions = (
  raw: string | undefined
): Either.Either<FakeColumn["options"], "invalid_arguments"> => {
  if (raw === undefined) {
    return Either.right(undefined);
  }
  const options = decodeOptions(raw);
  return Either.isRight(options) && snakeCased(options.right)
    ? Either.right(options.right)
    : Either.left("invalid_arguments");
};

export const makeFakeLists = (lists: readonly FakeList[]) => {
  const columns = new Map(lists.map((list) => [list.id, [] as FakeColumn[]]));
  const views = new Map(
    lists.flatMap((list) =>
      list.views.map((id) => [`${list.id}:${id}`, [] as FakeViewColumn[]])
    )
  );
  const cells = new Map<string, readonly string[]>();
  let nextColumn = 0;

  const listOf = (id: string | undefined) =>
    lists.find((list) => list.id === id);
  const columnOf = (listId: string, key: string | undefined) =>
    columns.get(listId)?.find((column) => column.key === key);
  const wire = (list: FakeList) => ({
    id: list.id,
    list_metadata: {
      schema: columns.get(list.id) ?? [],
      views: list.views.map((id) => ({
        id,
        type: "table",
        columns: views.get(`${list.id}:${id}`) ?? [],
      })),
    },
  });

  const create: Method = (params) => {
    const list = listOf(params.list_id);
    const listColumns = columns.get(params.list_id ?? "");
    const view = views.get(`${params.list_id}:${params.view_id}`);
    const options = strictOptions(params.options);
    if (
      !(list && listColumns && view && params.name) ||
      Either.isLeft(options)
    ) {
      return slackError("invalid_arguments");
    }
    if (!COLUMN_TYPES.has(params.type ?? "")) {
      return slackError("invalid_column_type");
    }
    if (listColumns.length >= (list.maxColumns ?? Number.POSITIVE_INFINITY)) {
      return slackError("over_column_maximum");
    }
    nextColumn += 1;
    const column: FakeColumn = {
      id: `Col0${nextColumn}`,
      key: `Col0${nextColumn}`.toLowerCase(),
      name: params.name,
      type: params.type ?? "",
      ...(options.right === undefined ? {} : { options: options.right }),
    };
    listColumns.push(column);
    view.push({
      id: column.id,
      key: column.key,
      position: view.length,
      visible: true,
    });
    return ok({ list: wire(list) });
  };

  const update: Method = (params) => {
    const column = columnOf(params.list_id ?? "", params.key);
    const options = strictOptions(params.options);
    if (Either.isLeft(options)) {
      return slackError("invalid_arguments");
    }
    if (column === undefined) {
      return slackError("column_not_found");
    }
    column.name = params.name ?? column.name;
    column.options = options.right ?? column.options;
    return ok({});
  };

  const remove: Method = (params) => {
    const listId = params.list_id ?? "";
    const column = columnOf(listId, params.key);
    if (column === undefined) {
      return slackError("column_not_found");
    }
    columns.set(
      listId,
      (columns.get(listId) ?? []).filter((each) => each !== column)
    );
    for (const [id, viewColumns] of views) {
      views.set(
        id,
        viewColumns.filter((each) => each.key !== column.key)
      );
    }
    return ok({});
  };

  const setCells: Method = (params) => {
    const list = listOf(params.list_id);
    const decoded = decodeCells(params.cells ?? "");
    if (list === undefined || Either.isLeft(decoded)) {
      return slackError("invalid_arguments");
    }
    for (const cell of decoded.right) {
      const column = columns
        .get(list.id)
        ?.find((each) => each.id === cell.column_id);
      if (column === undefined) {
        return slackError("column_not_found");
      }
      if (column.type !== "user" || cell.user === undefined) {
        return slackError("invalid_input_type");
      }
      cells.set(`${cell.row_id}:${cell.column_id}`, cell.user);
    }
    return ok({});
  };

  const itemInfo: Method = (params) => {
    const list = listOf(params.list_id);
    if (!list?.rows?.includes(params.id ?? "")) {
      return slackError("item_not_found");
    }
    return ok({
      list: wire(list),
      record: {
        id: params.id,
        fields: (columns.get(list.id) ?? []).flatMap((column) => {
          const user = cells.get(`${params.id}:${column.id}`);
          return user === undefined ? [] : [{ column_id: column.id, user }];
        }),
      },
    });
  };

  const methods: Readonly<Record<string, Method>> = {
    "files.info": (params) => {
      const list = listOf(params.file);
      return list === undefined
        ? slackError("file_not_found")
        : ok({ file: wire(list) });
    },
    "lists.columns.create": create,
    "lists.columns.update": update,
    "lists.columns.delete": remove,
    "slackLists.items.update": setCells,
    "slackLists.items.info": itemInfo,
  };

  return {
    methods,
    rows: (listId: string | undefined) => listOf(listId)?.rows ?? [],
    columns: (listId: string) => columns.get(listId) ?? [],
  };
};
