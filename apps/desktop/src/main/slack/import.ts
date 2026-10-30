import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  ImportPlan,
  ImportPlanConversation,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import { Context, Effect, Layer, type Option, Ref, Schema } from "effect";
import { ApiStatusError, type SlackApi, type SlackConnection } from "./api";
import { hasNewer, importOrder } from "./import-order";
import { type HistoryPage, SlackWeb, type SlackWebError } from "./web-api";

const HOT_PAGE = 100;
const WARM_PAGE = 200;
const HOT_CONCURRENCY = 4;
const WARM_CONCURRENCY = 2;
const REJECTED_STATUS = 422;

export class ImportApiFailed extends Schema.TaggedError<ImportApiFailed>()(
  "ImportApiFailed",
  { path: Schema.String, status: Schema.Number }
) {}

export class ImportRejected extends Schema.TaggedError<ImportRejected>()(
  "ImportRejected",
  {}
) {}

export class ImportApi extends Context.Tag("@avazal/desktop/ImportApi")<
  ImportApi,
  {
    readonly connections: Effect.Effect<
      readonly SlackConnection[],
      ImportApiFailed
    >;
    readonly importBatch: (
      workspaceId: string,
      batch: MessageImportBatch
    ) => Effect.Effect<MessageImported, ImportApiFailed | ImportRejected>;
    readonly plan: (
      workspaceId: string
    ) => Effect.Effect<ImportPlan, ImportApiFailed>;
  }
>() {}

const apiCall = <A>(path: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (error) =>
      new ImportApiFailed({
        path,
        status: error instanceof ApiStatusError ? error.status : 0,
      }),
  });

export const importApiLayer = (api: SlackApi) =>
  Layer.succeed(
    ImportApi,
    ImportApi.of({
      connections: apiCall("connections", () => api.slackConnections()),
      plan: (workspaceId) => apiCall("plan", () => api.importPlan(workspaceId)),
      importBatch: (workspaceId, batch) =>
        apiCall("import", () => api.importMessages(workspaceId, batch)).pipe(
          Effect.catchIf(
            (error) => error.status === REJECTED_STATUS,
            () => Effect.fail(new ImportRejected())
          )
        ),
    })
  );

export interface WorkspaceImport {
  readonly failed: number;
  readonly forwardPages: number;
  readonly hotPages: number;
  readonly reason?: string;
  readonly status: "imported" | "skipped";
  readonly teamId: string;
  readonly warmPages: number;
}

type ChannelError = SlackWebError | ImportApiFailed | ImportRejected;

const isFatal = (error: ChannelError) =>
  error._tag === "SlackSignedOut" ||
  error._tag === "SlackAuthExpired" ||
  (error._tag === "ImportApiFailed" && error.status === 401);

export class SlackImport extends Context.Tag("@avazal/desktop/SlackImport")<
  SlackImport,
  {
    readonly run: Effect.Effect<Option.Option<readonly WorkspaceImport[]>>;
  }
>() {}

export const SlackImportLive = Layer.effect(
  SlackImport,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const gate = yield* Effect.makeSemaphore(1);

    const importWorkspace = (connection: SlackConnection) =>
      Effect.gen(function* () {
        const { teamId, workspaceId } = connection;
        const who = yield* web.identity(teamId);
        if (who.memberId !== connection.memberId) {
          return skipped(teamId, "account_mismatch");
        }
        const plan = yield* api.plan(workspaceId);
        const counts = yield* web.counts(teamId).pipe(
          Effect.tapError((error) =>
            Effect.logWarning("slack counts unavailable").pipe(
              Effect.annotateLogs({ reason: error._tag })
            )
          ),
          Effect.option
        );
        const ordered = importOrder(plan.conversations, counts);
        const memberId = ExternalId.make(who.memberId);
        const cursors = new Map<ExternalId, string>();
        const failed = yield* Ref.make(0);
        const pages = {
          hot: yield* Ref.make(0),
          forward: yield* Ref.make(0),
          warm: yield* Ref.make(0),
        };

        const send = (
          conversationId: ExternalId,
          messages: readonly unknown[],
          backfill?: { readonly hasMore: boolean }
        ) =>
          api.importBatch(workspaceId, {
            memberId,
            conversationId,
            messages,
            ...(backfill === undefined ? {} : { backfill }),
          });

        const guarded = (
          conversationId: ExternalId,
          effect: Effect.Effect<void, ChannelError>
        ) =>
          effect.pipe(
            Effect.catchIf(
              (error) => !isFatal(error),
              (error) =>
                Effect.logWarning("slack channel import skipped").pipe(
                  Effect.annotateLogs({ conversationId, reason: error._tag }),
                  Effect.zipRight(Ref.update(failed, (n) => n + 1)),
                  Effect.zipRight(
                    Effect.sync(() => cursors.delete(conversationId))
                  )
                )
            )
          );

        const backfillPage = (
          conversationId: ExternalId,
          before: string | null,
          limit: number,
          counter: Ref.Ref<number>
        ) =>
          Effect.gen(function* () {
            const page = yield* web.history(teamId, {
              channel: conversationId,
              limit,
              latest: before,
            });
            const result = yield* send(conversationId, page.messages, {
              hasMore: page.hasMore,
            });
            yield* Ref.update(counter, (n) => n + 1);
            if (result.next === null) {
              cursors.delete(conversationId);
            } else {
              cursors.set(conversationId, result.next);
            }
          });

        const forwardFill = (conversation: ImportPlanConversation) =>
          Effect.gen(function* () {
            let cursor: string | null = null;
            do {
              const page: HistoryPage = yield* web.history(teamId, {
                channel: conversation.conversationId,
                limit: WARM_PAGE,
                oldest: conversation.latest,
                cursor,
              });
              yield* send(conversation.conversationId, page.messages);
              yield* Ref.update(pages.forward, (n) => n + 1);
              cursor = page.hasMore ? page.nextCursor : null;
            } while (cursor !== null);
          });

        for (const conversation of ordered) {
          if (conversation.backfill === "partial" && conversation.before) {
            cursors.set(conversation.conversationId, conversation.before);
          }
        }

        yield* Effect.forEach(
          ordered.filter((conversation) => conversation.backfill === "fresh"),
          (conversation) =>
            guarded(
              conversation.conversationId,
              backfillPage(
                conversation.conversationId,
                null,
                HOT_PAGE,
                pages.hot
              )
            ),
          { concurrency: HOT_CONCURRENCY, discard: true }
        );

        yield* Effect.forEach(
          ordered.filter((conversation) => hasNewer(counts, conversation)),
          (conversation) =>
            guarded(conversation.conversationId, forwardFill(conversation)),
          { concurrency: HOT_CONCURRENCY, discard: true }
        );

        const rank = new Map(
          ordered.map((conversation, index) => [
            conversation.conversationId,
            index,
          ])
        );
        while (cursors.size > 0) {
          const round = [...cursors].sort(
            ([a], [b]) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)
          );
          yield* Effect.forEach(
            round,
            ([conversationId, before]) =>
              guarded(
                conversationId,
                backfillPage(conversationId, before, WARM_PAGE, pages.warm)
              ),
            { concurrency: WARM_CONCURRENCY, discard: true }
          );
        }

        const report: WorkspaceImport = {
          teamId,
          status: "imported",
          hotPages: yield* Ref.get(pages.hot),
          forwardPages: yield* Ref.get(pages.forward),
          warmPages: yield* Ref.get(pages.warm),
          failed: yield* Ref.get(failed),
        };
        yield* Effect.logInfo("slack import finished").pipe(
          Effect.annotateLogs({ ...report })
        );
        return report;
      }).pipe(
        Effect.catchAll((error) =>
          Effect.succeed(skipped(connection.teamId, error._tag))
        ),
        Effect.annotateLogs({
          teamId: connection.teamId,
          workspaceId: connection.workspaceId,
        }),
        Effect.withSpan("SlackImport.workspace")
      );

    const run = api.connections.pipe(
      Effect.flatMap((connections) =>
        Effect.forEach(connections, importWorkspace)
      ),
      Effect.catchAll((error) =>
        Effect.logWarning("slack import unavailable").pipe(
          Effect.annotateLogs({ reason: error._tag }),
          Effect.as([])
        )
      ),
      gate.withPermitsIfAvailable(1),
      Effect.withSpan("SlackImport.run")
    );

    return SlackImport.of({ run });
  })
);

const skipped = (teamId: string, reason: string): WorkspaceImport => ({
  teamId,
  status: "skipped",
  reason,
  hotPages: 0,
  forwardPages: 0,
  warmPages: 0,
  failed: 0,
});
