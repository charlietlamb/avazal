import {
  linearFields,
  linearTask,
} from "@avazal/linear/tasks/linear-task-source";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type {
  LinearIssue,
  LinearTeam,
  LinearUser,
  LinearView,
} from "@avazal/schema/linear/linear";
import {
  LINEAR_FIELD,
  type LinearSourceRef,
} from "@avazal/schema/linear/linear-tasks";
import { InvalidId, Unsupported } from "@avazal/schema/public/errors";
import { linearListId } from "@avazal/schema/public/ids";
import type { TaskPerson } from "@avazal/schema/public/tasks";
import { linearIssueUrl } from "@avazal/schema/refs/parsers/linear";
import type { Task } from "@avazal/schema/tasks/tasks";
import { Array as Arr, Effect } from "effect";
import type {
  ListHandle,
  ListInfo,
  TaskHandle,
  TaskProvider,
  TaskRow,
} from "./model";
import { call } from "./relay";

const MINE_TITLE = "My issues";

interface Context {
  readonly teams: readonly LinearTeam[];
  readonly urlKey: string | null;
  readonly views: readonly LinearView[];
}

const context = Effect.all(
  {
    teams: call((api) => api.linear.teams()),
    views: call((api) => api.linear.views()),
    urlKey: Effect.map(
      call((api) => api.linearConnection.status()),
      (status) => status.workspace?.urlKey ?? null
    ),
  },
  { concurrency: "unbounded" }
);

const personOf = ({
  id,
  name,
}: Pick<LinearUser, "id" | "name">): TaskPerson => ({
  id,
  name,
});

const membersOf = (teams: readonly LinearTeam[]) =>
  Arr.dedupeWith(
    teams.flatMap((team) => team.members),
    (a, b) => a.id === b.id
  ).map(personOf);

const notFound = (id: string) =>
  new InvalidId({ id, message: "No such Linear team or view." });

const infoOf = (
  ref: LinearSourceRef,
  { teams, views, urlKey }: Context
): Effect.Effect<ListInfo, InvalidId> => {
  const id = linearListId(ref);
  const link = (path: string) =>
    urlKey === null ? null : `https://linear.app/${urlKey}/${path}`;
  const info = (
    title: string,
    shown: readonly LinearTeam[],
    path: string
  ): ListInfo => ({
    id,
    url: link(path),
    source: "linear",
    title,
    fields: linearFields(shown),
    members: membersOf(shown),
  });
  switch (ref._tag) {
    case "LinearTeam": {
      const team = teams.find(({ id: teamId }) => teamId === ref.teamId);
      return team === undefined
        ? Effect.fail(notFound(id))
        : Effect.succeed(info(team.name, [team], `team/${team.key}/all`));
    }
    case "LinearView": {
      const view = views.find(({ id: viewId }) => viewId === ref.viewId);
      return view === undefined
        ? Effect.fail(notFound(id))
        : Effect.succeed(
            info(
              view.name,
              view.teamId === null
                ? teams
                : teams.filter((team) => team.id === view.teamId),
              `view/${view.id}`
            )
          );
    }
    default:
      return Effect.succeed(info(MINE_TITLE, teams, "my-issues/assigned"));
  }
};

const identifierOf = (task: Task) => {
  const value = task.values[LINEAR_FIELD.identifier];
  return value?._tag === "Text" ? plainText(value.rich) : task.id;
};

const rowOf = (info: ListInfo, urlKey: string | null, task: Task): TaskRow => {
  const id = identifierOf(task);
  return {
    id,
    url: urlKey === null ? null : linearIssueUrl(urlKey, id),
    list: info,
    task,
  };
};

const sourceQuery = (ref: LinearSourceRef) => {
  switch (ref._tag) {
    case "LinearTeam":
      return { team: ref.teamId };
    case "LinearView":
      return { view: ref.viewId };
    default:
      return {};
  }
};

const listHandle = (ref: LinearSourceRef): ListHandle => {
  const info = Effect.flatMap(context, (known) => infoOf(ref, known));
  return {
    info,
    read: Effect.gen(function* () {
      const known = yield* context;
      const list = yield* infoOf(ref, known);
      const source = yield* call((api) =>
        api.linearTasks.source({ urlParams: sourceQuery(ref) })
      );
      return {
        info: list,
        rows: source.tasks.map((task) => rowOf(list, known.urlKey, task)),
      };
    }),
    create: ({ info: list, values }) =>
      ref._tag === "LinearTeam"
        ? Effect.gen(function* () {
            const { urlKey } = yield* context;
            const task = yield* call((api) =>
              api.linearTasks.create({
                payload: { teamId: ref.teamId, values },
              })
            );
            return { row: rowOf(list, urlKey, task) };
          })
        : Effect.fail(
            new Unsupported({
              message:
                "Linear issues are created in a team. Pass a linear:team:<id> list from lists_list.",
            })
          ),
  };
};

const rowOfIssue = (
  issue: LinearIssue,
  teams: readonly LinearTeam[]
): TaskRow => {
  const team = teams.find(({ id }) => id === issue.team.id);
  return {
    id: issue.identifier,
    url: issue.url,
    list: {
      id: linearListId({ _tag: "LinearTeam", teamId: issue.team.id }),
      url: null,
      source: "linear",
      title: issue.team.name,
      fields: linearFields(team === undefined ? [] : [team]),
      members: team === undefined ? [] : team.members.map(personOf),
    },
    task: linearTask(issue),
  };
};

const taskHandle = (key: string): TaskHandle => {
  const path = { key } as { readonly key: never };
  return {
    claim: () =>
      Effect.fail(
        new Unsupported({ message: "Linear issues have no Agent field." })
      ),
    read: Effect.map(
      Effect.all([
        call((api) => api.linear.issue({ path })),
        call((api) => api.linear.teams()),
      ]),
      ([issue, teams]) => rowOfIssue(issue, teams)
    ),
    update: (updates) =>
      Effect.as(
        Effect.forEach(
          updates,
          (payload) => call((api) => api.linearTasks.update({ path, payload })),
          { discard: true }
        ),
        undefined
      ),
    delete: Effect.fail(
      new Unsupported({
        message:
          "Linear issues can't be deleted. Set their status to a canceled status with tasks_update.",
      })
    ),
    comments: (api, cursor) =>
      api.linearTasks.comments({ path, urlParams: { cursor } }),
    comment: (content) =>
      call((api) => api.linearTasks.comment({ path, payload: { content } })),
    work: () => null,
  };
};

export const linear: TaskProvider = {
  source: "linear",
  list: (target) => listHandle((target as { ref: LinearSourceRef }).ref),
  task: (target) => taskHandle((target as { key: string }).key),
  lists: ({ account, conversation }) =>
    account !== undefined || conversation !== undefined
      ? Effect.succeed([])
      : Effect.gen(function* () {
          const known = yield* context;
          const refs: readonly LinearSourceRef[] = [
            { _tag: "LinearMine" },
            ...known.teams.map(
              ({ id: teamId }): LinearSourceRef => ({
                _tag: "LinearTeam",
                teamId,
              })
            ),
            ...known.views.map(
              ({ id: viewId }): LinearSourceRef => ({
                _tag: "LinearView",
                viewId,
              })
            ),
          ];
          const infos = yield* Effect.forEach(refs, (ref) =>
            infoOf(ref, known)
          );
          return infos.map((info) => ({ ...info, fields: [], members: [] }));
        }),
  mine: () =>
    Effect.map(listHandle({ _tag: "LinearMine" }).read, ({ rows }) => rows),
};
