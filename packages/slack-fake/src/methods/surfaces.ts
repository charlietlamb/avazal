import { fileJson, visibleFileOf } from "../files";
import { jsonParam, requiredParam, SlackError, textParam } from "../params";
import {
  bookmarkJson,
  bookmarksIn,
  listItemJson,
  listOf,
  surfacesOf,
} from "../surfaces";
import {
  type JsonObject,
  joinedConversation,
  nextSequence,
  visibleConversation,
} from "../workspace-state";
import { type MethodContext, type MethodFamily, userMethod } from "./method";

const LINK = /^https?:\/\//;

const VALUE_KEYS = [
  "rich_text",
  "select",
  "user",
  "date",
  "number",
  "checkbox",
] as const;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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
    throw new SlackError("invalid_arguments");
  }
  const value = cell[key];
  return key === "rich_text"
    ? { rich_text: value, text: plainText(value), value: plainText(value) }
    : { [key]: value, value };
};

const bookmarkOf = ({ state, params }: MethodContext, userId: string) => {
  const channel = requiredParam(params, "channel_id");
  joinedConversation(state.workspace, channel, userId);
  const id = requiredParam(params, "bookmark_id");
  const bookmark = bookmarksIn(state.workspace, channel).find(
    (entry) => entry.id === id
  );
  if (bookmark === undefined) {
    throw new SlackError("not_found");
  }
  return { channel, bookmark };
};

const validLink = (link: string | undefined) => {
  if (link !== undefined && !LINK.test(link)) {
    throw new SlackError("invalid_link");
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
      throw new SlackError("invalid_bookmark_type");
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
    const surfaces = surfacesOf(state.workspace);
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
              list_metadata: { schema: list.schema },
            },
    };
  }),
  "slackLists.items.list": userMethod(({ state, params }) => {
    if (!surfacesOf(state.workspace).listsAllowed) {
      throw new SlackError("not_allowed");
    }
    const list = listOf(state.workspace, requiredParam(params, "list_id"));
    return {
      items: [...list.items.values()].map((item) => listItemJson(list, item)),
      response_metadata: { next_cursor: "" },
    };
  }),
  "slackLists.items.update": userMethod(({ state, params }) => {
    if (!surfacesOf(state.workspace).listsAllowed) {
      throw new SlackError("not_allowed");
    }
    const list = listOf(state.workspace, requiredParam(params, "list_id"));
    const cells = jsonParam(params, "cells");
    if (!(Array.isArray(cells) && cells.every(isRecord))) {
      throw new SlackError("invalid_arguments");
    }
    for (const cell of cells) {
      const item = list.items.get(String(cell.row_id));
      if (item === undefined) {
        throw new SlackError("row_not_found");
      }
      item.fields.set(String(cell.column_id), fieldOf(cell));
    }
    return {};
  }),
};
