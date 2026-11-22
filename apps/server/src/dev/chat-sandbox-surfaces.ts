import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import {
  DESIGN_BOOKMARKS,
  launchTracker,
  pilotPlan,
} from "@avazal/fixtures/chat-board-surfaces";
import { customerRequests } from "@avazal/fixtures/customer-requests";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Bookmark } from "@avazal/schema/chat/surfaces";
import { type Task, valueFits } from "@avazal/schema/tasks/tasks";
import { Clock, Effect, Option, Ref } from "effect";

type SurfaceMethods = Pick<
  ChatSession,
  | "addBookmark"
  | "bookmarks"
  | "canvas"
  | "createSurface"
  | "editBookmark"
  | "createTask"
  | "deleteTask"
  | "pins"
  | "removeBookmark"
  | "tasks"
  | "updateTask"
>;

const DESIGN = "C0DESIGN";

const missing = (what: string) =>
  Effect.fail(new Rejected({ reason: `This ${what} isn't in the sandbox` }));

const LISTS = [launchTracker, customerRequests];

const findList = (fileId: string) =>
  LISTS.find((list) => list.fileId === fileId);

const refuseUnfit = (
  fields: (typeof LISTS)[number]["fields"],
  values: Task["values"]
) =>
  Object.entries(values).some(([fieldId, value]) => {
    const field = fields.find((entry) => entry.id === fieldId);
    return (
      field === undefined || !field.editable || !valueFits(field.type, value)
    );
  });

export const makeSandboxSurfaces = Effect.gen(function* () {
  const bookmarks = yield* Ref.make<ReadonlyMap<string, readonly Bookmark[]>>(
    new Map([[DESIGN, DESIGN_BOOKMARKS]])
  );
  const tasks = yield* Ref.make<ReadonlyMap<string, readonly Task[]>>(
    new Map(LISTS.map((list) => [list.fileId, list.tasks]))
  );
  const sequence = yield* Ref.make(0);
  const created = yield* Ref.make<ReadonlyMap<string, string>>(new Map());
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
      Effect.gen(function* () {
        const at = yield* now;
        const plan = pilotPlan(at);
        if (fileId === plan.fileId) {
          return plan;
        }
        const title = (yield* Ref.get(created)).get(fileId);
        return title === undefined
          ? yield* missing("canvas")
          : { title, html: "", editedBy: null, editedAt: at };
      }),
    createSurface: (_conversationId, request) =>
      Effect.gen(function* () {
        const next = yield* Ref.updateAndGet(sequence, (value) => value + 1);
        const fileId = ExternalId.make(`F0SANDBOX${request._tag}${next}`);
        yield* Ref.update(created, (current) =>
          new Map(current).set(fileId, request.title)
        );
        return fileId;
      }),
    tasks: (fileId) => {
      const list = findList(fileId);
      return list === undefined
        ? missing("list")
        : Effect.map(Ref.get(tasks), (current) => ({
            title: list.title,
            fields: list.fields,
            tasks: current.get(fileId) ?? [],
            capabilities: { create: true, comments: "link" as const },
            views: [],
            defaultView: null,
          }));
    },
    createTask: (fileId, create) =>
      Effect.gen(function* () {
        const list = findList(fileId);
        if (list === undefined) {
          return yield* missing("list");
        }
        if (refuseUnfit(list.fields, create.values)) {
          return yield* new Rejected({
            reason: "This field can't take that value",
          });
        }
        const next = yield* Ref.updateAndGet(sequence, (value) => value + 1);
        const task: Task = {
          id: ExternalId.make(`Rec0NEW${next}`),
          values: create.values,
          createdAt: yield* now,
          createdBy: null,
          updatedAt: null,
          comments: 0,
          position: null,
          viewPositions: {},
        };
        yield* Ref.update(tasks, (current) =>
          new Map(current).set(fileId, [...(current.get(fileId) ?? []), task])
        );
        return task;
      }),
    deleteTask: (fileId, itemId) =>
      findList(fileId) === undefined
        ? missing("list")
        : Ref.update(tasks, (current) =>
            new Map(current).set(
              fileId,
              (current.get(fileId) ?? []).filter((task) => task.id !== itemId)
            )
          ),
    updateTask: (fileId, itemId, change) =>
      Effect.gen(function* () {
        const list = findList(fileId);
        if (list === undefined) {
          return yield* missing("list");
        }
        if (refuseUnfit(list.fields, { [change.fieldId]: change.value })) {
          return yield* new Rejected({
            reason: "This field can't take that value",
          });
        }
        const updated = yield* Ref.modify(tasks, (current) => {
          const next = (current.get(fileId) ?? []).map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  values: { ...entry.values, [change.fieldId]: change.value },
                }
              : entry
          );
          return [
            next.find((entry) => entry.id === itemId),
            new Map(current).set(fileId, next),
          ];
        });
        return updated === undefined ? yield* missing("item") : updated;
      }),
  };
  return surfaces;
});
