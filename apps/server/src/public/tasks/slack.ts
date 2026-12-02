import type { Member } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import { InvalidId } from "@avazal/schema/public/errors";
import { fileId, itemId, memberId } from "@avazal/schema/public/ids";
import type { TaskPerson } from "@avazal/schema/public/tasks";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import {
  fieldWithRole,
  type NewListField,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { Array as Arr, Effect, Option } from "effect";
import { tasksCreate, tasksUpdate } from "../../ambient/ambient-tools";
import { applyAmbient } from "../../ambient/apply-tool";
import { expectTarget } from "../target";
import type {
  ListHandle,
  ListInfo,
  NewTask,
  TaskHandle,
  TaskProvider,
  TaskRow,
} from "./model";
import { call } from "./relay";
import { slackWork } from "./slack-work";

interface ListRef {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
}

interface ItemRef extends ListRef {
  readonly itemId: ExternalId;
}

const MINE_CONCURRENCY = 4;

const personOf = (member: Member): TaskPerson => ({
  id: memberId(member.workspaceId, member.externalId),
  name: member.displayName ?? member.name,
});

const infoOf = (ref: ListRef, source: TaskSource): ListInfo => ({
  id: fileId(ref.conversationId, ref.fileId),
  url: objectUrl(`lst_${ref.fileId}`),
  source: "slack",
  title: source.title,
  ...(source.progressEditable === true ? { progressEditable: true } : {}),
  fields: source.fields,
  members: source.members.map(personOf),
});

const rowOf = (
  info: ListInfo,
  ref: ListRef,
  task: TaskRow["task"]
): TaskRow => ({
  id: itemId(ref.conversationId, ref.fileId, task.id),
  url: objectUrl(`tsk_${ref.fileId}.${task.id}`),
  list: info,
  task,
});

const readList = (ref: ListRef) =>
  Effect.map(
    call((api) =>
      api.chatSurfaces.tasks({
        path: { conversationId: ref.conversationId, fileId: ref.fileId },
      })
    ),
    (source) => {
      const info = infoOf(ref, source);
      return { info, rows: source.tasks.map((task) => rowOf(info, ref, task)) };
    }
  );

const taskHandle = (ref: ItemRef): TaskHandle => {
  const path = {
    conversationId: ref.conversationId,
    fileId: ref.fileId,
    itemId: ref.itemId,
  };
  const heartbeat = <A, E, R>(write: Effect.Effect<A, E, R>) =>
    Effect.tap(write, () =>
      Effect.flatMap(CurrentMember, (member) =>
        member.agent === undefined
          ? Effect.void
          : Effect.ignoreLogged(
              call((api) => api.chatListFields.agentHeartbeat({ path }))
            )
      )
    );
  return {
    claim: (agent) =>
      Effect.asVoid(
        call((api) =>
          api.chatListFields.pickAgent({
            path,
            payload: { agent, target: null },
          })
        )
      ),
    read: Effect.flatMap(readList(ref), ({ rows }) =>
      Option.match(
        Arr.findFirst(rows, ({ task }) => task.id === ref.itemId),
        {
          onNone: () =>
            Effect.fail(
              new InvalidId({
                id: itemId(ref.conversationId, ref.fileId, ref.itemId),
                message: "No such task in that list.",
              })
            ),
          onSome: Effect.succeed,
        }
      )
    ),
    update: (updates) =>
      Arr.isNonEmptyReadonlyArray(updates)
        ? heartbeat(
            Effect.map(
              applyAmbient(tasksUpdate, {
                conversationId: ref.conversationId,
                listId: ref.fileId,
                itemId: ref.itemId,
                updates,
              }),
              ({ undo }) => undo
            )
          )
        : Effect.succeed(undefined),
    delete: Effect.asVoid(call((api) => api.chatSurfaces.deleteTask({ path }))),
    comments: (api, cursor) =>
      api.chatSurfaces.taskComments({ path, urlParams: { cursor } }),
    comment: (content) =>
      heartbeat(
        call((api) =>
          api.chatSurfaces.commentOnTask({ path, payload: { content } })
        )
      ),
    work: (row) => slackWork(ref.conversationId, row),
  };
};

const listHandle = (ref: ListRef): ListHandle => {
  const read = readList(ref);
  const createAbout = (request: NewTask, about: string) =>
    Effect.gen(function* () {
      const applied = yield* applyAmbient(tasksCreate, {
        list: fileId(ref.conversationId, ref.fileId),
        title: request.title,
        about,
      });
      const created = applied.target;
      const item = created._tag === "ChatList" ? created.item : null;
      if (item === null) {
        return yield* Effect.die("The task was created without an id.");
      }
      const handle = taskHandle({ ...ref, itemId: item as ExternalId });
      const title = fieldWithRole(request.info.fields, "title");
      const rest = Object.entries(request.values)
        .filter(([fieldId]) => fieldId !== title?.id)
        .map(([fieldId, value]) => ({ fieldId, value }));
      yield* handle.update(rest);
      return { row: yield* handle.read, undo: applied.undo };
    });
  return {
    info: Effect.map(read, ({ info }) => info),
    read,
    create: (request) =>
      request.about === undefined
        ? Effect.map(
            call((api) =>
              api.chatSurfaces.createTask({
                path: {
                  conversationId: ref.conversationId,
                  fileId: ref.fileId,
                },
                payload: { values: request.values },
              })
            ),
            (task) => ({ row: rowOf(request.info, ref, task) })
          )
        : createAbout(request, request.about),
  };
};

const workspaceIds = (account: ChatWorkspaceId | undefined) =>
  account === undefined
    ? Effect.map(
        call((api) => api.chatWorkspaces.list()),
        (connections) => connections.map(({ workspace }) => workspace.id)
      )
    : Effect.succeed([account]);

export const slack: TaskProvider = {
  source: "slack",
  list: (target) => listHandle(target as ListRef),
  task: (target) => taskHandle(target as ItemRef),
  lists: ({ account, conversation }) =>
    Effect.gen(function* () {
      const scope = yield* conversation === undefined
        ? Effect.succeed(undefined)
        : expectTarget(conversation, ["Conversation"], "a channel or DM");
      const workspaces = yield* workspaceIds(account);
      const directories = yield* Effect.forEach(workspaces, (workspaceId) =>
        call((api) => api.chatSurfaces.canvases({ path: { workspaceId } }))
      );
      return directories
        .flatMap(({ canvases }) => canvases)
        .filter(
          (entry) =>
            entry.kind === "list" &&
            (scope === undefined ||
              entry.conversationId === scope.conversationId)
        )
        .map(
          (entry): ListInfo => ({
            id: fileId(entry.conversationId, entry.fileId),
            url: objectUrl(`lst_${entry.fileId}`),
            source: "slack",
            title: entry.title ?? "Untitled",
            fields: [],
            members: [],
          })
        );
    }),
  mine: (account) =>
    Effect.gen(function* () {
      const workspaces = yield* workspaceIds(account);
      const todos = yield* Effect.forEach(workspaces, (workspaceId) =>
        call((api) => api.chatSurfaces.todos({ path: { workspaceId } }))
      );
      const mine = todos.flatMap((assigned) => assigned.todos);
      const lists = Arr.dedupeWith(
        mine,
        (a, b) => a.conversationId === b.conversationId && a.fileId === b.fileId
      );
      const read = yield* Effect.forEach(lists, (ref) => readList(ref), {
        concurrency: MINE_CONCURRENCY,
      });
      return read.flatMap(({ rows }) =>
        rows.filter(({ task, list }) =>
          mine.some(
            (todo) =>
              todo.itemId === task.id &&
              fileId(todo.conversationId, todo.fileId) === list.id
          )
        )
      );
    }),
};

export const createSlackList = (
  conversationId: ConversationId,
  title: string,
  fields: readonly NewListField[]
) =>
  Effect.flatMap(
    call((api) =>
      api.chatSurfaces.createSurface({
        path: { conversationId },
        payload: { _tag: "List", title, fields },
      })
    ),
    (created) => listHandle({ conversationId, fileId: created.fileId }).info
  );
