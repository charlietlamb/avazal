import type { ExternalId } from "@avazal/schema/chat/ids";
import type { MessageImportBatch } from "@avazal/schema/chat/messages/import";
import { Effect, Option, Stream } from "effect";
import { newestTs } from "../message-ts";
import { slackPages } from "../transport/slack-pages";
import type { SlackWeb } from "../transport/web-api";
import type { ImportApi } from "./import-api";
import type { Channel, ImportState, ImportWorkspace } from "./import-state";
import {
  FOCUS,
  FORWARD,
  HOT,
  type ImportJob,
  ImportTask,
  type JobInput,
} from "./import-task";

const HOT_PAGE = 100;
const WARM_PAGE = 200;
const REPLIES_PAGE = 200;
const MAX_TASK_PAGES = 50;

interface FillDeps {
  readonly api: typeof ImportApi.Service;
  readonly offer: (input: JobInput) => Effect.Effect<boolean>;
  readonly state: ImportState;
  readonly web: typeof SlackWeb.Service;
}

export const makeImportFill = ({ api, offer, state, web }: FillDeps) => {
  const send = (
    workspace: ImportWorkspace,
    conversationId: ExternalId,
    messages: readonly unknown[],
    backfill?: NonNullable<MessageImportBatch["backfill"]>
  ) =>
    api.importBatch(workspace.connection.workspaceId, {
      memberId: workspace.memberId,
      conversationId,
      messages,
      ...(backfill === undefined ? {} : { backfill }),
    });

  const history = (
    workspace: ImportWorkspace,
    job: ImportJob,
    channel: Channel
  ) =>
    Effect.gen(function* () {
      const { task } = job;
      const takeOver = job.rank === FOCUS;
      if (
        channel.backfill === "complete" ||
        (channel.backfill === "claimed" && !takeOver)
      ) {
        return;
      }
      const fresh = channel.before === null;
      const page = yield* web.history(workspace.connection.teamId, {
        channel: task.conversationId,
        limit: fresh ? HOT_PAGE : WARM_PAGE,
        latest: fresh ? null : channel.before,
      });
      const result = yield* send(
        workspace,
        task.conversationId,
        page.messages,
        {
          hasMore: page.hasMore,
          takeOver,
        }
      );
      yield* state.updateChannel(
        task.workspaceId,
        task.conversationId,
        (current) => ({
          ...current,
          backfill: result.next === null ? "complete" : "partial",
          before: result.next,
          latest: fresh
            ? newestTs(page.messages, current.latest)
            : current.latest,
        })
      );
      if (result.next === null) {
        return;
      }
      yield* offer({
        task: ImportTask.History({
          workspaceId: task.workspaceId,
          conversationId: task.conversationId,
        }),
        rank: HOT,
        background: !takeOver,
      });
    });

  const forward = (
    workspace: ImportWorkspace,
    job: ImportJob,
    channel: Channel
  ) =>
    Effect.gen(function* () {
      const { task } = job;
      const oldest = channel.forward?.oldest ?? channel.latest;
      const last = yield* slackPages(
        Option.fromNullable(channel.forward?.cursor),
        (cursor) =>
          web.history(workspace.connection.teamId, {
            channel: task.conversationId,
            limit: WARM_PAGE,
            oldest,
            cursor: Option.getOrNull(cursor),
          })
      ).pipe(
        Stream.take(MAX_TASK_PAGES),
        Stream.runFoldEffect(
          {
            newest: channel.forward?.newest ?? channel.latest,
            next: Option.none<string>(),
          },
          (progress, page) =>
            Effect.gen(function* () {
              yield* send(workspace, task.conversationId, page.messages);
              const newest = newestTs(page.messages, progress.newest);
              yield* state.updateChannel(
                task.workspaceId,
                task.conversationId,
                (current) =>
                  Option.match(page.next, {
                    onNone: () => ({
                      ...current,
                      latest: newest,
                      forward: null,
                    }),
                    onSome: (cursor) => ({
                      ...current,
                      forward: { cursor, newest, oldest },
                    }),
                  })
              );
              return { newest, next: page.next };
            })
        )
      );
      if (Option.isSome(last.next)) {
        yield* offer({
          task: ImportTask.Forward({
            workspaceId: task.workspaceId,
            conversationId: task.conversationId,
          }),
          rank: FORWARD,
          background: job.background,
        });
      }
    });

  const thread = (
    workspace: ImportWorkspace,
    job: ImportJob,
    task: Extract<ImportTask, { _tag: "Thread" }>
  ) =>
    Effect.gen(function* () {
      const last = yield* slackPages(task.cursor, (cursor) =>
        web.replies(workspace.connection.teamId, {
          channel: task.conversationId,
          rootId: task.rootId,
          limit: REPLIES_PAGE,
          cursor: Option.getOrNull(cursor),
        })
      ).pipe(
        Stream.take(MAX_TASK_PAGES),
        Stream.runFoldEffect(Option.none<string>(), (_, page) =>
          Effect.as(
            send(workspace, task.conversationId, page.messages),
            page.next
          )
        )
      );
      if (Option.isSome(last)) {
        yield* offer({
          task: ImportTask.Thread({ ...task, cursor: last }),
          rank: HOT,
          background: job.background,
        });
      }
    });

  return (workspace: ImportWorkspace, job: ImportJob, channel: Channel) =>
    ImportTask.$match(job.task, {
      History: () => history(workspace, job, channel),
      Forward: () => forward(workspace, job, channel),
      Thread: (task) => thread(workspace, job, task),
    });
};
