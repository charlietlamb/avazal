import { Clock, Effect } from "effect";
import type { FakeCanvasBlocks } from "../canvas/canvas-blocks";
import { SlackError } from "../http/params";
import { seedListItems } from "../lists/list-items";
import { createFile } from "../messages/files";
import {
  type FakeTab,
  type JsonObject,
  nextSequence,
  type SlackMessageJson,
  type WorkspaceState,
} from "./workspace-state";

export interface FakeBookmark {
  emoji: string | undefined;
  readonly id: string;
  link: string | undefined;
  readonly parentId: string | undefined;
  title: string;
  readonly type: "link" | "folder";
}

interface FakeCanvas {
  blocks: FakeCanvasBlocks;
  exportMarkdown: string | undefined;
  readonly id: string;
  lastEditor: string;
  loseNextResponse: boolean;
  markdown: string;
  readOnly: boolean;
  readonly renameLagReads: number;
  staleTitle: { readonly title: string; reads: number } | undefined;
  updated: number;
}

export interface FakeListItem {
  readonly comments:
    | { readonly replies: SlackMessageJson[]; readonly rootTs: string }
    | undefined;
  readonly fields: Map<string, JsonObject>;
  readonly id: string;
  readonly position: string;
  updated: number | undefined;
  readonly viewPositions: Readonly<Record<string, string>>;
}

export interface FakeList {
  readonly access: Map<string, string>;
  readonly creator: string;
  readonly id: string;
  readonly items: Map<string, FakeListItem>;
  readonly schema: readonly JsonObject[];
  readonly viewEdits: Map<string, JsonObject>;
}

export interface SurfaceState {
  readonly bookmarks: Map<string, FakeBookmark[]>;
  readonly canvases: Map<string, FakeCanvas>;
  readonly lists: Map<string, FakeList>;
  listsAllowed: boolean;
}

export const bookmarksIn = (workspace: WorkspaceState, channel: string) => {
  const surfaces = workspace.surfaces;
  const existing = surfaces.bookmarks.get(channel);
  if (existing !== undefined) {
    return existing;
  }
  const created: FakeBookmark[] = [];
  surfaces.bookmarks.set(channel, created);
  return created;
};

export const listOf = (workspace: WorkspaceState, id: string) => {
  const list = workspace.surfaces.lists.get(id);
  if (list === undefined) {
    throw new SlackError({ code: "list_not_found" });
  }
  return list;
};

export const bookmarkJson = (
  channel: string,
  bookmark: FakeBookmark
): JsonObject => ({
  id: bookmark.id,
  channel_id: channel,
  title: bookmark.title,
  link: bookmark.link ?? "",
  emoji: bookmark.emoji ?? "",
  icon_url: "",
  type: bookmark.type,
  parent_id: bookmark.parentId ?? "",
});

export interface FakeCanvasInput {
  readonly exportMarkdown?: string;
  readonly html: string;
  readonly loseNextResponse?: boolean;
  readonly markdown?: string;
  readonly readOnly?: boolean;
  readonly renameLagReads?: number;
  readonly title: string;
  readonly user: string;
}

export interface FakeListInput {
  readonly items: readonly {
    readonly comments?: readonly {
      readonly text: string;
      readonly user: string;
    }[];
    readonly fields: Readonly<Record<string, JsonObject>>;
  }[];
  readonly schema: readonly JsonObject[];
  readonly title: string;
  readonly user: string;
}

export const createCanvas = (
  workspace: WorkspaceState,
  now: number,
  input: FakeCanvasInput
) => {
  const { id } = createFile(workspace, now, {
    prefix: "CANVAS",
    name: input.title,
    user: input.user,
    mimeType: "text/html",
    bytes: new TextEncoder().encode(input.html).buffer,
  });
  workspace.surfaces.canvases.set(id, {
    blocks: { ids: [], next: 0 },
    markdown: input.markdown ?? "",
    exportMarkdown: input.exportMarkdown,
    loseNextResponse: input.loseNextResponse ?? false,
    readOnly: input.readOnly ?? false,
    renameLagReads: input.renameLagReads ?? 0,
    staleTitle: undefined,
    id,
    lastEditor: input.user,
    updated: Math.floor(now / 1000),
  });
  return id;
};

export const createList = (
  workspace: WorkspaceState,
  now: number,
  input: FakeListInput
): FakeList => {
  const { id } = createFile(workspace, now, {
    prefix: "LIST",
    name: input.title,
    user: input.user,
  });
  const list = {
    id,
    creator: input.user,
    schema: input.schema,
    items: seedListItems(workspace, now, id, input),
    viewEdits: new Map(),
    access: new Map(),
  };
  workspace.surfaces.lists.set(id, list);
  return list;
};

export interface FakeSurfaceOperations {
  readonly addBookmark: (
    channel: string,
    input: { readonly link: string; readonly title: string }
  ) => Effect.Effect<string>;
  readonly addCanvas: (input: FakeCanvasInput) => Effect.Effect<string>;
  readonly addList: (
    input: FakeListInput
  ) => Effect.Effect<{ readonly id: string; readonly itemIds: string[] }>;
  readonly addTab: (channel: string, tab: FakeTab) => Effect.Effect<void>;
  readonly bookmarks: (
    channel: string
  ) => Effect.Effect<readonly FakeBookmark[]>;
  readonly listAccess: (
    listId: string
  ) => Effect.Effect<ReadonlyMap<string, string> | undefined>;
  readonly listItem: (
    listId: string,
    itemId: string
  ) => Effect.Effect<FakeListItem | undefined>;
  readonly setListsAllowed: (allowed: boolean) => Effect.Effect<void>;
}

export const makeSurfaceOperations = (
  workspace: WorkspaceState
): FakeSurfaceOperations => {
  const surfaces = workspace.surfaces;
  return {
    addBookmark: (channel, input) =>
      Effect.sync(() => {
        const id = `Bk0${String(nextSequence(workspace)).padStart(6, "0")}`;
        bookmarksIn(workspace, channel).push({
          id,
          title: input.title,
          link: input.link,
          emoji: undefined,
          parentId: undefined,
          type: "link",
        });
        return id;
      }),
    addCanvas: (input) =>
      Effect.map(Clock.currentTimeMillis, (now) =>
        createCanvas(workspace, now, input)
      ),
    addList: (input) =>
      Effect.map(Clock.currentTimeMillis, (now) => {
        const list = createList(workspace, now, input);
        return { id: list.id, itemIds: [...list.items.keys()] };
      }),
    addTab: (channel, tab) =>
      Effect.sync(() => {
        workspace.conversations.get(channel)?.tabs.push(tab);
      }),
    bookmarks: (channel) =>
      Effect.sync(() => [...bookmarksIn(workspace, channel)]),
    listAccess: (listId) =>
      Effect.sync(() => surfaces.lists.get(listId)?.access),
    listItem: (listId, itemId) =>
      Effect.sync(() => surfaces.lists.get(listId)?.items.get(itemId)),
    setListsAllowed: (allowed) =>
      Effect.sync(() => {
        surfaces.listsAllowed = allowed;
      }),
  };
};
