import { Unsupported } from "@avazal/schema/public/errors";
import { PublicApi } from "@avazal/schema/public/public-api";
import type { PublicTask } from "@avazal/schema/public/tasks";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option } from "effect";
import { openPage, timeOf } from "../page";
import { agentSelfOf, publicTask, updatesFor, valuesOf } from "../tasks/fields";
import { keepsJudgedMove } from "../tasks/judged-move";
import type { TaskHandle, TaskRow, WorkHandle } from "../tasks/model";
import { listOf, providerFor, providers, taskOf } from "../tasks/provider";
import { orElseRelayed, relayed } from "../tasks/relay";

const withWork = (handle: TaskHandle, row: TaskRow) =>
  Effect.gen(function* () {
    const work = handle.work(row);
    const base: PublicTask = publicTask(row);
    return work === null ? base : { ...base, work: yield* work.detail };
  });

const rowsOf = (payload: {
  readonly account?: Parameters<(typeof providers)[number]["mine"]>[0];
  readonly assignee?: "me";
  readonly list?: string;
  readonly source?: "slack" | "linear";
}) => {
  if (payload.list !== undefined) {
    return Effect.flatMap(listOf(payload.list), ({ handle }) =>
      Effect.map(handle.read, ({ rows }) => rows)
    );
  }
  if (payload.assignee === undefined) {
    return Effect.fail(
      new Unsupported({
        message: "Pass list (from lists_list) or assignee: me.",
      })
    );
  }
  const wanted =
    payload.source === undefined ? providers : [providerFor(payload.source)];
  return Effect.map(
    Effect.forEach(wanted, (provider) =>
      payload.source === undefined
        ? orElseRelayed(provider.mine(payload.account), [])
        : provider.mine(payload.account)
    ),
    (all) =>
      all
        .flat()
        .toSorted((a, b) => timeOf(b.task.updatedAt) - timeOf(a.task.updatedAt))
  );
};

const NO_WORK =
  "archived, completeOnMerge and development are for Slack List tasks.";

interface WorkChange {
  readonly archived?: boolean;
  readonly completeOnMerge?: boolean;
  readonly development?: Parameters<WorkHandle["develop"]>[0];
}

const updateWork = (
  handle: TaskHandle,
  row: TaskRow,
  { archived, completeOnMerge, development }: WorkChange
) =>
  Effect.gen(function* () {
    if (
      archived === undefined &&
      completeOnMerge === undefined &&
      development === undefined
    ) {
      return;
    }
    const work = handle.work(row);
    if (work === null) {
      return yield* new Unsupported({ message: NO_WORK });
    }
    if (development !== undefined) {
      yield* work.develop(development);
    }
    if (completeOnMerge !== undefined) {
      yield* work.setMergeRule(completeOnMerge);
    }
    if (archived !== undefined) {
      yield* work.setArchived(archived);
    }
  });

export const PublicTasksLive = HttpApiBuilder.group(
  PublicApi,
  "tasks",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("tasks.list", payload);
          const rows = yield* rowsOf(payload);
          return pager.ranked(
            rows
              .map(publicTask)
              .filter(
                ({ done }) =>
                  payload.done === undefined || (done ?? false) === payload.done
              )
          );
        }).pipe(relayed)
      )
      .handle("get", ({ payload }) =>
        Effect.gen(function* () {
          const { handle } = yield* taskOf(payload.id);
          return yield* withWork(handle, yield* handle.read);
        }).pipe(relayed)
      )
      .handle("create", ({ payload }) =>
        Effect.gen(function* () {
          const { handle } = yield* listOf(payload.list);
          const info = yield* handle.info;
          const updates = yield* updatesFor(info.fields, payload);
          const { row, undo } = yield* handle.create({
            info,
            title: payload.title,
            values: valuesOf(updates),
            about: payload.about,
          });
          return {
            ...publicTask(row),
            ...(undo === undefined ? {} : { undo }),
          };
        }).pipe(relayed)
      )
      .handle("update", ({ payload }) =>
        Effect.gen(function* () {
          const { handle } = yield* taskOf(payload.id);
          const row = yield* handle.read;
          const updates = yield* updatesFor(row.list.fields, payload, row);
          const self = yield* agentSelfOf(row.list.fields, payload);
          yield* keepsJudgedMove(row, updates);
          const undo = yield* handle.update(updates);
          if (Option.isSome(self)) {
            yield* handle.claim(self.value);
          }
          yield* updateWork(handle, row, payload);
          const updated = yield* withWork(handle, yield* handle.read);
          return undo === undefined ? updated : { ...updated, undo };
        }).pipe(relayed)
      )
      .handle("delete", ({ payload }) =>
        Effect.gen(function* () {
          const { handle } = yield* taskOf(payload.id);
          yield* handle.delete;
          return { id: payload.id };
        }).pipe(relayed)
      )
);
