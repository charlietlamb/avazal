import { Clock, Effect } from "effect";
import type { FakeCanvasBlocks } from "./canvas-blocks";
import { SlackError } from "./params";
import {
  type JsonObject,
  nextSequence,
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
  readonly fields: Map<string, JsonObject>;
  readonly id: string;
}

export interface FakeList {
  readonly id: string;
  readonly items: Map<string, FakeListItem>;
  readonly schema: readonly JsonObject[];
}

export interface SurfaceState {
  readonly bookmarks: Map<string, FakeBookmark[]>;
  readonly canvases: Map<string, FakeCanvas>;
  readonly lists: Map<string, FakeList>;
  listsAllowed: boolean;
}

const states = new WeakMap<WorkspaceState, SurfaceState>();

export const surfacesOf = (workspace: WorkspaceState): SurfaceState => {
  const known = states.get(workspace);
  if (known !== undefined) {
    return known;
  }
  const created: SurfaceState = {
    bookmarks: new Map(),
    canvases: new Map(),
    lists: new Map(),
    listsAllowed: true,
  };
  states.set(workspace, created);
  return created;
};

export const bookmarksIn = (workspace: WorkspaceState, channel: string) => {
  const surfaces = surfacesOf(workspace);
  const existing = surfaces.bookmarks.get(channel);
  if (existing !== undefined) {
    return existing;
  }
  const created: FakeBookmark[] = [];
  surfaces.bookmarks.set(channel, created);
  return created;
};

export const listOf = (workspace: WorkspaceState, id: string) => {
  const list = surfacesOf(workspace).lists.get(id);
  if (list === undefined) {
    throw new SlackError("list_not_found");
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

export const listItemJson = (list: FakeList, item: FakeListItem) => ({
  id: item.id,
  list_id: list.id,
  fields: [...item.fields].map(([columnId, field]) => ({
    ...field,
    column_id: columnId,
  })),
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
    readonly fields: Readonly<Record<string, JsonObject>>;
  }[];
  readonly schema: readonly JsonObject[];
  readonly title: string;
  readonly user: string;
}

export interface FakeSurfaceOperations {
  readonly addBookmark: (
    channel: string,
    input: { readonly link: string; readonly title: string }
  ) => Effect.Effect<string>;
  readonly addCanvas: (input: FakeCanvasInput) => Effect.Effect<string>;
  readonly addList: (
    input: FakeListInput
  ) => Effect.Effect<{ readonly id: string; readonly itemIds: string[] }>;
  readonly bookmarks: (
    channel: string
  ) => Effect.Effect<readonly FakeBookmark[]>;
  readonly listItem: (
    listId: string,
    itemId: string
  ) => Effect.Effect<FakeListItem | undefined>;
  readonly setListsAllowed: (allowed: boolean) => Effect.Effect<void>;
}

const fileId = (workspace: WorkspaceState, prefix: string) =>
  `F0${prefix}${String(nextSequence(workspace)).padStart(6, "0")}`;

export const makeSurfaceOperations = (
  workspace: WorkspaceState
): FakeSurfaceOperations => {
  const surfaces = surfacesOf(workspace);
  const addFile = (
    id: string,
    input: { readonly title: string; readonly user: string },
    now: number,
    bytes: ArrayBuffer | undefined,
    mimeType: string | undefined
  ) => {
    workspace.files.set(id, {
      id,
      name: input.title,
      title: input.title,
      user: input.user,
      created: Math.floor(now / 1000),
      snippetType: undefined,
      mimeType,
      bytes,
      shares: new Map(),
    });
  };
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
      Effect.map(Clock.currentTimeMillis, (now) => {
        const id = fileId(workspace, "CANVAS");
        const html = new TextEncoder().encode(input.html);
        addFile(id, input, now, html.buffer, "text/html");
        surfaces.canvases.set(id, {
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
      }),
    addList: (input) =>
      Effect.map(Clock.currentTimeMillis, (now) => {
        const id = fileId(workspace, "LIST");
        addFile(id, input, now, undefined, undefined);
        const items = new Map(
          input.items.map((item) => {
            const itemId = `Rec0${String(nextSequence(workspace)).padStart(6, "0")}`;
            return [
              itemId,
              { id: itemId, fields: new Map(Object.entries(item.fields)) },
            ] as const;
          })
        );
        surfaces.lists.set(id, { id, schema: input.schema, items });
        return { id, itemIds: [...items.keys()] };
      }),
    bookmarks: (channel) =>
      Effect.sync(() => [...bookmarksIn(workspace, channel)]),
    listItem: (listId, itemId) =>
      Effect.sync(() => surfaces.lists.get(listId)?.items.get(itemId)),
    setListsAllowed: (allowed) =>
      Effect.sync(() => {
        surfaces.listsAllowed = allowed;
      }),
  };
};
