import { Effect, Option } from "effect";
import type { BoardState, WorkHeadline } from "../schema/work";
import { openBody } from "./event-body";
import {
  DEPLOY_FAILED,
  DEPLOYED,
  type HeadlineRow,
} from "./work-headline-repository";
import type { WorkRow } from "./work-row";

const MAX_KEY = 300;
const GITHUB_THREAD = /^github:[^/]+\/([^/]+)\/(?:pull|issues)\/(\d+)$/;
const LINEAR_ISSUE = /^linear:(.+)$/;
const IN_PROGRESS: ReadonlySet<string> = new Set(["inprogress", "started"]);

const keyOf = (subject: string) => {
  const thread = GITHUB_THREAD.exec(subject);
  return (
    thread
      ? `${thread[1]}#${thread[2]}`
      : (LINEAR_ISSUE.exec(subject)?.[1] ?? subject)
  ).slice(0, MAX_KEY);
};

const worked = (state: unknown) =>
  typeof state === "string" &&
  IN_PROGRESS.has(state.toLowerCase().replaceAll(/[\s_-]+/g, ""));

const boardOf = (row: HeadlineRow, state: unknown): BoardState => {
  if (row.deploy_type === DEPLOYED) {
    return "shipped";
  }
  if (
    row.deploy_type !== undefined &&
    DEPLOY_FAILED.includes(row.deploy_type)
  ) {
    return "deploy_failed";
  }
  if (row.open_change) {
    return "in_review";
  }
  return worked(state) ? "in_progress" : "todo";
};

export const headlineOf = (orgId: string, row: WorkRow) =>
  Effect.gen(function* () {
    const key = row.anchor === undefined ? row.id : keyOf(row.anchor);
    const body =
      row.head_id === undefined || row.head_body === undefined
        ? Option.none()
        : yield* openBody(orgId, row.head_id, row.head_body);
    return {
      key,
      title: Option.match(body, {
        onNone: () => key,
        onSome: ({ title }) => title,
      }),
      board: boardOf(
        row,
        Option.flatMapNullable(body, ({ data }) => data?.state).pipe(
          Option.getOrUndefined
        )
      ),
    } satisfies WorkHeadline;
  });
