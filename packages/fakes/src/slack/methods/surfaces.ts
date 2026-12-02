import {
  flagParam,
  isRecord,
  jsonParam,
  pageOf,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { inApiOrder, listItemJson } from "../lists/list-items";
import { viewEdit } from "../lists/list-view-writes";
import { listViewsJson } from "../lists/list-views";
import { fileJson, visibleFileOf } from "../messages/files";
import {
  bookmarkJson,
  bookmarksIn,
  createList,
  type FakeList,
  listOf,
} from "../workspace/surfaces";
import {
  type JsonObject,
  joinedConversation,
  liveTokenHolders,
  nextSequence,
  visibleConversation,
} from "../workspace/workspace-state";
import { type MethodContext, type MethodFamily, userMethod } from "./method";

const LINK = /^https?:\/\//;
const LIST_ROW_LIMIT = 5000;

const VALUE_KEYS = [
  "rich_text",
  "select",
  "user",
  "date",
  "number",
  "checkbox",
  "message",
  "rating",
  "link",
  "email",
  "phone",
  "channel",
  "attachment",
  "reference",
  "timestamp",
] as const;

const plainText = (value: unknown): string => {
  if (Array.isArray(value)) {
    return value.map(plainText).join("");
  }
  if (!isRecord(value)) {
    return "";
  }
  return typeof value.text === "string"
    ? value.text
    : plainText(value.elements);
};

const fieldOf = (cell: Readonly<Record<string, unknown>>): JsonObject => {
  const key = VALUE_KEYS.find((candidate) => candidate in cell);
  if (key === undefined) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  const value = cell[key];
  return key === "rich_text"
    ? { rich_text: value, text: plainText(value), value: plainText(value) }
    : { [key]: value, value };
};

const MAX_CELLS = 100;

const CELL_KEY: Readonly<Record<string, (typeof VALUE_KEYS)[number]>> = {
  text: "rich_text",
  number: "number",
  date: "date",
  select: "select",
  user: "user",
  checkbox: "checkbox",
  rating: "rating",
  link: "link",
  email: "email",
};

const columnCell = (
  list: FakeList,
  cell: Readonly<Record<string, unknown>>
) => {
  const column = list.schema.find(({ id }) => id === cell.column_id);
  if (column === undefined) {
    throw new SlackError({ code: "column_not_found" });
  }
  const key = CELL_KEY[String(column.type)];
  if (key !== undefined && !(key in cell)) {
    throw new SlackError({ code: "invalid_input_type" });
  }
  return fieldOf(cell);
};

const listFor = (
  state: MethodContext["state"],
  params: MethodContext["params"]
) => {
  if (!state.workspace.surfaces.listsAllowed) {
    throw new SlackError({ code: "not_allowed" });
  }
  return listOf(state.workspace, requiredParam(params, "list_id"));
};

const listPermission = (
  state: MethodContext["state"],
  list: FakeList,
  userId: string
) => {
  if (list.creator === userId) {
    return { access: "owner", editable: true };
  }
  const mayWrite = [...list.access].some(
    ([channel, level]) =>
      level === "write" &&
      state.workspace.conversations.get(channel)?.members.has(userId)
  );
  return { access: mayWrite ? "write" : "read", editable: mayWrite };
};

const archiveRecords = ({ state, params }: MethodContext) => {
  const list = listFor(state, params);
  const ids = requiredParam(params, "ids").split(",");
  const items = ids.flatMap((id) => list.items.get(id) ?? []);
  if (items.length !== ids.length) {
    throw new SlackError({ code: "record_not_found" });
  }
  const archived = !flagParam(params, "restore");
  for (const item of items) {
    item.archived = archived;
  }
  return {};
};

const cellsParam = (params: MethodContext["params"], name: string) => {
  const cells = jsonParam(params, name);
  if (!(Array.isArray(cells) && cells.every(isRecord))) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  return cells;
};

const bookmarkOf = ({ state, params }: MethodContext, userId: string) => {
  const channel = requiredParam(params, "channel_id");
  joinedConversation(state.workspace, channel, userId);
  const id = requiredParam(params, "bookmark_id");
  const bookmark = bookmarksIn(state.workspace, channel).find(
    (entry) => entry.id === id
  );
  if (bookmark === undefined) {
    throw new SlackError({ code: "not_found" });
  }
  return { channel, bookmark };
};

const validLink = (link: string | undefined) => {
  if (link !== undefined && !LINK.test(link)) {
    throw new SlackError({ code: "invalid_link" });
  }
  return link;
};

export const surfacesMethods: MethodFamily = {
  "bookmarks.list": userMethod(({ state, params }, caller) => {
    const channel = requiredParam(params, "channel_id");
    visibleConversation(state.workspace, channel, caller.userId);
    return {
      bookmarks: bookmarksIn(state.workspace, channel).map((bookmark) =>
        bookmarkJson(channel, bookmark)
      ),
    };
  }),
  "bookmarks.add": userMethod(({ state, params }, caller) => {
    const channel = requiredParam(params, "channel_id");
    joinedConversation(state.workspace, channel, caller.userId);
    if (requiredParam(params, "type") !== "link") {
      throw new SlackError({ code: "invalid_bookmark_type" });
    }
    const bookmark = {
      id: `Bk0${String(nextSequence(state.workspace)).padStart(6, "0")}`,
      title: requiredParam(params, "title"),
      link: validLink(requiredParam(params, "link")),
      emoji: textParam(params, "emoji"),
      parentId: textParam(params, "parent_id"),
      type: "link",
    } as const;
    bookmarksIn(state.workspace, channel).push({ ...bookmark });
    return { bookmark: bookmarkJson(channel, bookmark) };
  }),
  "bookmarks.edit": userMethod((context, caller) => {
    const { channel, bookmark } = bookmarkOf(context, caller.userId);
    const { params } = context;
    bookmark.title = textParam(params, "title") ?? bookmark.title;
    bookmark.link = validLink(textParam(params, "link")) ?? bookmark.link;
    bookmark.emoji = textParam(params, "emoji") ?? bookmark.emoji;
    return { bookmark: bookmarkJson(channel, bookmark) };
  }),
  "bookmarks.remove": userMethod((context, caller) => {
    const { channel, bookmark } = bookmarkOf(context, caller.userId);
    const list = bookmarksIn(context.state.workspace, channel);
    list.splice(list.indexOf(bookmark), 1);
    return {};
  }),
  "pins.list": userMethod(({ state, params }, caller) => {
    const conversation = visibleConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    return {
      items: conversation.messages
        .filter(
          (message) =>
            Array.isArray(message.pinned_to) && message.pinned_to.length > 0
        )
        .map((message) => ({
          type: "message",
          channel: conversation.id,
          created: Math.floor(Number(message.ts)),
          message,
        })),
    };
  }),
  "files.info": userMethod(({ state, params, url }, caller) => {
    const id = requiredParam(params, "file");
    const file = fileJson(
      state.workspace,
      url.origin,
      visibleFileOf(state.workspace, id, caller.userId)
    );
    const surfaces = state.workspace.surfaces;
    const canvas = surfaces.canvases.get(id);
    if (canvas !== undefined) {
      return {
        file: {
          ...file,
          filetype: "quip",
          mode: "canvas",
          pretty_type: "Canvas",
          updated: canvas.updated,
          last_editor: canvas.lastEditor,
        },
      };
    }
    const list = surfaces.lists.get(id);
    return {
      file:
        list === undefined
          ? file
          : {
              ...file,
              filetype: "list",
              mode: "list",
              pretty_type: "List",
              ...listPermission(state, list, caller.userId),
              list_metadata: { schema: list.schema, ...listViewsJson(list) },
            },
    };
  }),
  "lists.views.create": userMethod(({ state, params }) => {
    const list = listOf(state.workspace, requiredParam(params, "list_id"));
    if (textParam(params, "type") !== "table") {
      throw new SlackError({ code: "invalid_arguments" });
    }
    const id = `View${list.id.slice(2)}N${nextSequence(state.workspace)}`;
    list.viewEdits.set(id, { ...viewEdit(list, params), created: true });
    return { id };
  }),
  "lists.views.update": userMethod(({ state, params }) => {
    const list = listOf(state.workspace, requiredParam(params, "list_id"));
    const id = requiredParam(params, "id");
    const known = listViewsJson(list).views.some((view) => view.id === id);
    if (!known) {
      throw new SlackError({ code: "invalid_view" });
    }
    list.viewEdits.set(id, {
      ...list.viewEdits.get(id),
      ...viewEdit(list, params),
    });
    return {};
  }),
  "slackLists.create": userMethod(({ state, params, now }, caller) => {
    if (!state.workspace.surfaces.listsAllowed) {
      throw new SlackError({ code: "not_allowed" });
    }
    const schema = jsonParam(params, "schema") ?? [];
    if (!(Array.isArray(schema) && schema.every(isRecord))) {
      throw new SlackError({ code: "invalid_arguments" });
    }
    const list = createList(state.workspace, now, {
      title: requiredParam(params, "name"),
      user: caller.userId,
      schema: schema.map((column, index) => ({
        ...column,
        id: `Col${String(index).padStart(8, "0")}`,
      })),
      items: [],
    });
    return { list_id: list.id };
  }),
  "slackLists.access.set": userMethod(({ state, params }, caller) => {
    const list = listFor(state, params);
    const level = requiredParam(params, "access_level");
    const channels = jsonParam(params, "channel_ids");
    const valid =
      Array.isArray(channels) &&
      channels.length > 0 &&
      ["read", "write"].includes(level);
    if (!valid) {
      throw new SlackError({ code: "invalid_arguments" });
    }
    for (const channel of channels.map(String)) {
      visibleConversation(state.workspace, channel, caller.userId);
      list.access.set(channel, level);
    }
    return {};
  }),
  "slackLists.items.list": userMethod(({ state, params }) => {
    const list = listFor(state, params);
    const archived = String(params.archived) === "true";
    const page = pageOf(
      inApiOrder([...list.items.values()]).filter(
        (item) => (item.archived === true) === archived
      ),
      (item) => item.id,
      params,
      LIST_ROW_LIMIT
    );
    return {
      items: page.items.map((item) => listItemJson(list, item)),
      response_metadata: page.response_metadata,
    };
  }),
  "lists.records.archive": userMethod(archiveRecords),
  "slackLists.items.info": userMethod(({ state, params }, caller) => {
    const list = listFor(state, params);
    const item = list.items.get(requiredParam(params, "id"));
    if (item === undefined) {
      throw new SlackError({ code: "row_not_found" });
    }
    return {
      list: {
        id: list.id,
        ...listPermission(state, list, caller.userId),
        list_metadata: { schema: list.schema, ...listViewsJson(list) },
      },
      record: listItemJson(list, item),
    };
  }),
  "slackLists.items.create": userMethod(({ state, params, now }) => {
    const list = listFor(state, params);
    const cells = cellsParam(params, "initial_fields");
    const id = `Rec0${String(nextSequence(state.workspace)).padStart(6, "0")}`;
    const last = Math.max(
      0,
      ...[...list.items.values()].map((item) => Number(item.position))
    );
    const item = {
      id,
      comments: undefined,
      updated: Math.floor(now / 1000),
      fields: new Map(
        cells.map((cell) => [String(cell.column_id), fieldOf(cell)])
      ),
      position: String(last + 1),
      viewPositions: {},
    };
    list.items.set(id, item);
    return { item: listItemJson(list, item) };
  }),
  "slackLists.items.delete": userMethod(({ state, params }) => {
    const list = listFor(state, params);
    if (!list.items.delete(String(params.id))) {
      throw new SlackError({ code: "row_not_found" });
    }
    return {};
  }),
  "slackLists.items.update": userMethod(
    ({ state, params, now, emit }, caller) => {
      const list = listFor(state, params);
      const cells = cellsParam(params, "cells");
      if (cells.length > MAX_CELLS) {
        throw new SlackError({ code: "invalid_arguments" });
      }
      for (const cell of cells) {
        const item = list.items.get(String(cell.row_id));
        if (item === undefined) {
          throw new SlackError({ code: "row_not_found" });
        }
        item.fields.set(String(cell.column_id), columnCell(list, cell));
        item.updated = Math.floor(now / 1000);
      }
      emit({
        event: {
          type: "file_change",
          file_id: list.id,
          user_id: caller.userId,
          event_ts: String(now / 1000),
        },
        userIds: [...liveTokenHolders(state.workspace)],
      });
      return {};
    }
  ),
};
