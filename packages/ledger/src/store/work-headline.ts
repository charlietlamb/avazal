import { Effect, Option } from "effect";
import type { BoardState, WorkHeadline } from "../schema/work";
import { lifecycleState } from "../work/lifecycle-state";
import { openBody } from "./event-body";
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
    : Effect.promise(() =>
        lifecycleState(type, () =>
          Promise.resolve((data as { state?: unknown } | undefined)?.state)
        )
      );

const boardOf = (row: HeadlineRow, state: string | undefined): BoardState => {
  if (row.deploy_type === DEPLOYED) {
    return "shipped";
  }
  if (
    row.deploy_type !== undefined &&
    DEPLOY_FAILED.includes(row.deploy_type)
  ) {
    return "deploy_failed";
  }
  const stated = normalized(state);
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

export const headlineOf = (orgId: string, row: WorkRow) =>
  Effect.gen(function* () {
    const key = row.anchor === undefined ? row.id : keyOf(row.anchor);
    const body =
      row.head_id === undefined || row.head_body === undefined
        ? Option.none()
        : yield* openBody(orgId, row.head_id, row.head_body);
    const state = yield* stateOf(
      row.head_type,
      Option.getOrUndefined(body)?.data
    );
    return {
      key,
      title: Option.match(body, {
        onNone: () => key,
        onSome: ({ title }) => title,
      }),
      board: boardOf(row, state),
    } satisfies WorkHeadline;
  });
