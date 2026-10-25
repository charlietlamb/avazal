import type { ChatSession } from "@avazal/chat/chat-provider";
import { Rejected } from "@avazal/chat/errors";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ListCell, ListColumn, ListItem } from "@avazal/schema/chat-lists";
import type { Bookmark } from "@avazal/schema/chat-surfaces";
import {
  DESIGN_BOOKMARKS,
  launchTracker,
  pilotPlan,
} from "@avazal/testing/chat-board-surfaces";
import { Clock, Effect, Option, Ref } from "effect";

type SurfaceMethods = Pick<
  ChatSession,
  | "addBookmark"
  | "bookmarks"
  | "canvas"
  | "editBookmark"
  | "list"
  | "pins"
  | "removeBookmark"
  | "updateListItem"
>;

const DESIGN = "C0DESIGN";

const CELL_KINDS: Readonly<
  Record<ListCell["_tag"], ListColumn["kind"] | null>
> = {
  Text: "text",
  Select: "select",
  Person: "person",
  Date: "date",
  Number: "number",
  Checkbox: "checkbox",
  Comments: "comments",
  Empty: null,
};

const missing = (what: string) =>
  Effect.fail(new Rejected({ reason: `This ${what} isn't in the sandbox` }));

const fits = (column: ListColumn | undefined, cell: ListCell) => {
  if (column === undefined || !column.editable) {
    return false;
  }
  const kind = CELL_KINDS[cell._tag];
  return kind === null || kind === column.kind;
};

export const makeSandboxSurfaces = Effect.gen(function* () {
  const bookmarks = yield* Ref.make<ReadonlyMap<string, readonly Bookmark[]>>(
    new Map([[DESIGN, DESIGN_BOOKMARKS]])
  );
  const items = yield* Ref.make<readonly ListItem[]>(launchTracker.items);
  const sequence = yield* Ref.make(0);
  const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

  const update = (
    conversationId: string,
    change: (current: readonly Bookmark[]) => readonly Bookmark[]
  ) =>
    Ref.update(bookmarks, (current) =>
      new Map(current).set(
        conversationId,
        change(current.get(conversationId) ?? [])
      )
    );

  const found = (conversationId: string, bookmarkId: string) =>
    Effect.flatMap(Ref.get(bookmarks), (current) =>
      Option.match(
        Option.fromNullable(
          current.get(conversationId)?.find((entry) => entry.id === bookmarkId)
        ),
        { onNone: () => missing("bookmark"), onSome: Effect.succeed }
      )
    );

  const surfaces: SurfaceMethods = {
    bookmarks: (conversationId) =>
      Effect.map(
        Ref.get(bookmarks),
        (current) => current.get(conversationId) ?? []
      ),
    addBookmark: (conversationId, request) =>
      Effect.gen(function* () {
        const next = yield* Ref.updateAndGet(sequence, (value) => value + 1);
        const bookmark: Bookmark = {
          id: ExternalId.make(`Bk0SANDBOX${next}`),
          kind: "link",
          title: request.title,
          url: request.url,
          emoji: request.emoji ?? null,
          iconUrl: null,
          parentId: null,
        };
        yield* update(conversationId, (current) => [...current, bookmark]);
        return bookmark;
      }),
    editBookmark: (conversationId, bookmarkId, patch) =>
      Effect.gen(function* () {
        const existing = yield* found(conversationId, bookmarkId);
        const edited: Bookmark = {
          ...existing,
          title: patch.title ?? existing.title,
          url: patch.url ?? existing.url,
          emoji: patch.emoji ?? existing.emoji,
        };
        yield* update(conversationId, (current) =>
          current.map((entry) => (entry.id === bookmarkId ? edited : entry))
        );
        return edited;
      }),
    removeBookmark: (conversationId, bookmarkId) =>
      update(conversationId, (current) =>
        current.filter((entry) => entry.id !== bookmarkId)
      ),
    pins: () => Effect.succeed({ changes: [], next: Option.none() }),
    canvas: (fileId) =>
      Effect.flatMap(now, (at) => {
        const plan = pilotPlan(at);
        return fileId === plan.fileId
          ? Effect.succeed(plan)
          : missing("canvas");
      }),
    list: (fileId) =>
      fileId === launchTracker.fileId
        ? Effect.map(Ref.get(items), (current) => ({
            title: launchTracker.title,
            columns: launchTracker.columns,
            items: current,
          }))
        : missing("list"),
    updateListItem: (fileId, itemId, change) =>
      Effect.gen(function* () {
        if (fileId !== launchTracker.fileId) {
          return yield* missing("list");
        }
        const column = launchTracker.columns.find(
          (entry) => entry.id === change.columnId
        );
        if (!fits(column, change.cell)) {
          return yield* new Rejected({
            reason: "This column can't take that value",
          });
        }
        const updated = yield* Ref.modify(items, (current) => {
          const next = current.map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  cells: { ...entry.cells, [change.columnId]: change.cell },
                }
              : entry
          );
          return [next.find((entry) => entry.id === itemId), next];
        });
        return updated === undefined ? yield* missing("item") : updated;
      }),
  };
  return surfaces;
});
