import { Effect, Option } from "effect";
import type { BoardState, WorkHeadline } from "../schema/work";
import { lifecycleState } from "../work/lifecycle-state";
import { type EventBody, openBodies } from "./event-body";
import {
  DEPLOY_FAILED,
  DEPLOYED,
  definesState,
  type HeadlineRow,
} from "./work-headline-repository";
import type { WorkRow } from "./work-row";

const MAX_KEY = 300;
const GITHUB_THREAD = /^github:[^/]+\/([^/]+)\/(?:pull|issues)\/(\d+)$/;
const LINEAR_ISSUE = /^linear:(.+)$/;
const IN_PROGRESS: ReadonlySet<string> = new Set(["inprogress", "started"]);
const FINISHED: ReadonlySet<string> = new Set(["merged", "done", "completed"]);
const CLOSED: ReadonlySet<string> = new Set(["closed"]);
const CANCELED: ReadonlySet<string> = new Set([
  "canceled",
  "cancelled",
  "duplicate",
]);

const keyOf = (subject: string) => {
  const thread = GITHUB_THREAD.exec(subject);
  return (
    thread
      ? `${thread[1]}#${thread[2]}`
      : (LINEAR_ISSUE.exec(subject)?.[1] ?? subject)
  ).slice(0, MAX_KEY);
};

const normalized = (state: string | undefined) =>
  state?.replaceAll(/[\s_-]+/g, "") ?? "";

const stateOf = (type: string | undefined, data: unknown) =>
  type === undefined || !definesState(type)
    ? Effect.succeed(undefined)
    : Effect.promise(() => lifecycleState(type, () => Promise.resolve(data)));

const ENDED: ReadonlySet<string> = new Set([
  ...FINISHED,
  ...CLOSED,
  ...CANCELED,
]);

const deployOf = (row: HeadlineRow, stated: string) =>
  row.moved_after_deploy && !ENDED.has(stated) ? undefined : row.deploy_type;

const boardOf = (row: HeadlineRow, state: string | undefined): BoardState => {
  const stated = normalized(state);
  const deploy = deployOf(row, stated);
  if (deploy !== undefined && DEPLOYED.includes(deploy)) {
    return "shipped";
  }
  if (deploy !== undefined && DEPLOY_FAILED.includes(deploy)) {
    return "deploy_failed";
  }
  if (FINISHED.has(stated)) {
    return "shipped";
  }
  if (CLOSED.has(stated)) {
    return "closed";
  }
  if (CANCELED.has(stated)) {
    return "canceled";
  }
  if (row.open_change) {
    return "in_review";
  }
  return IN_PROGRESS.has(stated) ? "in_progress" : "todo";
};

type HeadedRow = Pick<WorkRow, "id" | "anchor"> & HeadlineRow;

const headlineFrom = (row: HeadedRow, body: Option.Option<EventBody>) =>
  Effect.gen(function* () {
    const key = row.anchor === undefined ? row.id : keyOf(row.anchor);
    const state = yield* stateOf(
      row.head_type,
      Option.getOrUndefined(body)?.data
    );
    const url = Option.getOrUndefined(body)?.url;
    return {
      key,
      title: Option.match(body, {
        onNone: () => key,
        onSome: ({ title }) => title,
      }),
      board: boardOf(row, state),
      ...(url === undefined ? {} : { url }),
    } satisfies WorkHeadline;
  });

const sealedHead = (orgId: string, row: HeadedRow) =>
  row.head_id === undefined || row.head_body === undefined
    ? []
    : [{ org_id: orgId, id: row.head_id, body: row.head_body }];

export const headlinesOf = (orgId: string, rows: readonly HeadedRow[]) =>
  Effect.gen(function* () {
    const sealed = rows.flatMap((row) => sealedHead(orgId, row));
    const opened = yield* openBodies(sealed);
    const bodies = new Map(sealed.map(({ id }, index) => [id, opened[index]]));
    return yield* Effect.forEach(rows, (row) =>
      headlineFrom(row, bodies.get(row.head_id ?? "") ?? Option.none())
    );
  });

export const headlineOf = (orgId: string, row: HeadedRow) =>
  Effect.flatMap(
    openBodies(sealedHead(orgId, row)),
    ([body]) => headlineFrom(row, body ?? Option.none())
  );
