import type { PullRequestState } from "@avazal/harnesses/schema/harness-event";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { LinkedSession } from "@avazal/schema/agents/runs/session-links";
import { RunReplies } from "@avazal/triggers/runs/run-replies";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import {
  accessOf,
  harnessOf,
  type RunRow,
  stateOf,
} from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { titleFrom } from "./run-title";

export interface LinkedPullRequest {
  readonly number: number;
  readonly sessions: readonly LinkedSession[];
  readonly state: PullRequestState;
  readonly title: string;
  readonly url: string;
}

export interface SessionLinksShape {
  readonly expect: (row: RunRow) => Effect.Effect<void>;
  readonly report: (
    organizationId: string,
    pull: LinkedPullRequest
  ) => Effect.Effect<readonly string[]>;
}

export class SessionLinks extends Context.Tag("@avazal/agents/SessionLinks")<
  SessionLinks,
  SessionLinksShape
>() {}

const awaitsLink = (row: RunRow) =>
  !isFinal(stateOf(row)) &&
  Option.exists(
    routeOf(harnessOf(row), accessOf(row)),
    ({ transport }) => transport === "link"
  );

export const SessionLinksLive = Layer.effect(
  SessionLinks,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const replies = yield* RunReplies;

    const settle = (row: RunRow, pull: LinkedPullRequest) =>
      Effect.gen(function* () {
        yield* store.append(row, [
          {
            event: {
              _tag: "PullRequest",
              url: pull.url,
              title: pull.title,
              number: pull.number,
              state: pull.state,
            },
            key: `pr:${pull.url}`,
          },
          {
            event: {
              _tag: "Reported",
              summary: titleFrom(pull.title),
              status: "done",
              outcomes: [
                { label: `Pull request #${pull.number}`, url: pull.url },
              ],
              source: "agent",
            },
            key: "reported",
          },
          {
            event: { _tag: "StateChanged", state: "done" },
            key: "linked-done",
          },
        ]);
        yield* store.stop(row.id);
        yield* replies.refresh(row.id);
        return row.id;
      });

    const expect = (row: RunRow) =>
      Effect.gen(function* () {
        yield* store.append(row, [
          { event: { _tag: "StateChanged", state: "working" }, key: "linked" },
        ]);
        yield* store.stop(row.id);
        yield* replies.refresh(row.id);
      }).pipe(
        Effect.annotateLogs({ runId: row.id }),
        Effect.withSpan("SessionLinks.expect")
      );

    const report = (organizationId: string, pull: LinkedPullRequest) =>
      Effect.gen(function* () {
        const found = yield* Effect.forEach(
          pull.sessions,
          ({ harness, sessionId }) =>
            store.linked(organizationId, harness, sessionId)
        );
        const waiting = Arr.dedupeWith(
          found.flat().filter(awaitsLink),
          (left, right) => left.id === right.id
        );
        const runIds = yield* Effect.forEach(waiting, (row) =>
          settle(row, pull)
        );
        yield* Effect.logInfo("linked runs reported").pipe(
          Effect.annotateLogs({ runIds: runIds.join(",") })
        );
        return runIds;
      }).pipe(
        Effect.annotateLogs({ organizationId }),
        Effect.withSpan("SessionLinks.report")
      );

    return SessionLinks.of({ expect, report });
  })
);
