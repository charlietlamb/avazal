import { Effect, Option } from "effect";
import type { BoardState, LinearState, WorkHeadline } from "../schema/work";
import {
  lifecycleState,
  STATED_TYPE_PREFIX,
  statedOf,
} from "../work/lifecycle-state";
import { type EventBody, openBodies, type SealedBody } from "./event-body";
import type { LedgerReader } from "./ledger-db";
import {
  DEPLOY_FAILED,
  DEPLOYED,
  definesState,
  type HeadlineRow,
} from "./work-headline-repository";
import { stateBodies } from "./work-headline-state-bodies";
import type { WorkScope } from "./work-repository";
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

const linearStateOf = (data: EventBody["data"]): LinearState | undefined => {
  const name = data?.state;
  const stateType = data?.stateType;
  if (typeof name !== "string" || !name.trim()) {
    return;
  }
  return {
    name: name.slice(0, 200),
    ...(typeof stateType === "string" && stateType
      ? { type: stateType.slice(0, 100) }
      : {}),
  };
};

const stateView = (
  row: HeadlineRow,
  state: string | undefined,
  linearState: LinearState | undefined
): Pick<WorkHeadline, "board" | "linearState"> => {
  const stated = normalized(state);
  const deploy = deployOf(row, stated);
  if (deploy !== undefined && DEPLOYED.includes(deploy)) {
    return { board: "shipped" };
  }
  if (deploy !== undefined && DEPLOY_FAILED.includes(deploy)) {
    return { board: "deploy_failed" };
  }
  const linearBoard = (board: BoardState) =>
    linearState === undefined ? { board } : { board, linearState };
  if (FINISHED.has(stated)) {
    return linearBoard("shipped");
  }
  if (CLOSED.has(stated)) {
    return linearBoard("closed");
  }
  if (CANCELED.has(stated)) {
    return linearBoard("canceled");
  }
  if (row.open_change) {
    return { board: "in_review" };
  }
  return linearBoard(IN_PROGRESS.has(stated) ? "in_progress" : "todo");
};

type HeadedRow = Pick<WorkRow, "id" | "anchor"> & HeadlineRow;

export const headlineFrom = (
  row: HeadedRow,
  event?: EventBody,
  lastTransition?: EventBody
) =>
  Effect.gen(function* () {
    const key = row.anchor === undefined ? row.id : keyOf(row.anchor);
    const isLinear = row.head_type?.startsWith(STATED_TYPE_PREFIX);
    const data =
      isLinear && statedOf(event?.data) === undefined
        ? lastTransition?.data
        : event?.data;
    const state = yield* stateOf(row.head_type, data);
    const linearState = isLinear ? linearStateOf(data) : undefined;
    return {
      key,
      title: event?.title ?? key,
      ...stateView(row, state, linearState),
      ...(event?.url === undefined ? {} : { url: event.url }),
    } satisfies WorkHeadline;
  });

const openedHeads = (orgId: string, rows: readonly HeadedRow[]) =>
  Effect.gen(function* () {
    const sealed = rows.flatMap(({ head_id, head_body }): SealedBody[] =>
      head_id === undefined || head_body === undefined
        ? []
        : [{ org_id: orgId, id: head_id, body: head_body }]
    );
    const opened = yield* openBodies(sealed);
    return new Map(
      sealed.map(({ id }, index) => [
        id,
        Option.getOrUndefined(opened[index] ?? Option.none()),
      ])
    );
  });

export const headlinesOf = (
  orgId: string,
  rows: readonly HeadedRow[],
  read?: { readonly db: LedgerReader; readonly scope: WorkScope }
) =>
  Effect.gen(function* () {
    const bodies = yield* openedHeads(orgId, rows);
    const head = (row: HeadedRow) => bodies.get(row.head_id ?? "");
    const subjects = rows.flatMap((row) =>
      row.anchor !== undefined &&
      row.head_type?.startsWith(STATED_TYPE_PREFIX) &&
      statedOf(head(row)?.data) === undefined
        ? [row.anchor]
        : []
    );
    const states = read
      ? yield* stateBodies(read.db, read.scope, [...new Set(subjects)])
      : undefined;
    return yield* Effect.forEach(rows, (row) =>
      headlineFrom(row, head(row), states?.get(row.anchor ?? ""))
    );
  });

export const headlineOf = (orgId: string, row: HeadedRow) =>
  Effect.flatMap(openedHeads(orgId, [row]), (bodies) =>
    headlineFrom(row, bodies.get(row.head_id ?? ""))
  );

export const currentHeadlineOf = (
  db: LedgerReader,
  scope: WorkScope,
  row: HeadedRow
) =>
  Effect.map(
    headlinesOf(scope.orgId, [row], { db, scope }),
    ([headline]) => headline
  );
