import { expect, test } from "bun:test";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { ExternalId } from "@avazal/schema/chat/ids";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import {
  Clock,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Ref,
  TestClock,
  TestContext,
} from "effect";
import { makeSlackFake } from "../../../fakes/src/slack/slack-fake";
import { makeSession } from "../../src/auth/slack-session";
import { SlackConfig } from "../../src/config";
import { makeTaskCommentContinuations } from "../../src/provider/reads/task-comment-continuations";
import { SlackWire, SlackWireLive } from "../../src/transport/wire";

test("a cold unlisted item retains all 15 comments across an honest, cooldown-gated forward continuation", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fake = yield* makeSlackFake({ unlisted: true });
        const token = yield* fake.grantToken("U0ALICE", ["channels:history"]);
        const list = yield* fake.surfaces.addList({
          title: "Todo",
          user: "U0ALICE",
          schema: [
            {
              id: "Col0",
              key: "name",
              type: "text",
              is_primary_column: true,
            },
          ],
          items: [
            {
              fields: { Col0: { text: "15-comment issue" } },
              comments: Array.from({ length: 15 }, (_, index) => ({
                user: "U0ALICE",
                text: `comment ${index + 1}`,
              })),
            },
          ],
        });
        const wireLayer = SlackWireLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              FetchHttpClient.layer,
              RateBudgetsUnlimited,
              Layer.succeed(SlackConfig, {
                apiUrl: fake.apiUrl,
                appId: Option.none(),
                appListed: false,
                appToken: Option.none(),
                canvasRichWrites: false,
                signingSecret: Option.none(),
                socketMode: false,
              })
            )
          )
        );
        const result = yield* Effect.gen(function* () {
          const wire = yield* SlackWire;
          const http = yield* HttpClient.HttpClient;
          const titles = yield* Ref.make<ReadonlyMap<string, string>>(
            new Map()
          );
          const commentContinuations = yield* makeTaskCommentContinuations;
          const session = makeSession(
            {
              appListed: false,
              commentContinuations,
              wire,
              http,
              titles,
              identify: () =>
                Effect.succeed({ user_id: "U0ALICE", team_id: fake.team.id }),
            },
            Redacted.make(token)
          );
          const itemId = list.itemIds[0];
          if (session.taskComments === undefined || itemId === undefined) {
            return yield* Effect.die("Task comment fixture is unavailable");
          }
          const taskComments = session.taskComments;
          const read = (cursor?: string) =>
            taskComments(
              ExternalId.make(list.id),
              ExternalId.make(itemId),
              cursor
            );
          const first = yield* read();
          expect(first.continuation?.direction).toBe("newer");
          expect(first.continuation?.availableAt.getTime()).toBe(
            (yield* Clock.currentTimeMillis) + 60_000
          );
          expect(first.nextCursor).toStartWith("comments:");
          if (first.nextCursor === null) {
            return yield* Effect.die("Expected continuation");
          }
          const early = yield* read(first.nextCursor);
          expect(early).toEqual(first);
          const warm = yield* read();
          expect(warm).toEqual(first);
          expect(
            (yield* fake.requests()).filter(
              (request) => request.method === "conversations.replies"
            )
          ).toHaveLength(1);
          yield* TestClock.adjust("60 seconds");
          const last = yield* read(first.nextCursor);
          expect(last.nextCursor).toBeNull();
          expect(last.continuation).toBeUndefined();
          expect(last.rootId).toBe(first.rootId);
          const all = [...first.changes, ...last.changes].flatMap((change) =>
            change._tag === "MessageUpserted" ? [change.message.id] : []
          );
          expect(new Set(all).size).toBe(15);
          expect(all).toHaveLength(15);
          expect(
            (yield* fake.requests()).filter(
              (request) => request.method === "conversations.replies"
            )
          ).toHaveLength(2);
          return Either.right(first);
        }).pipe(
          Effect.provide(wireLayer),
          Effect.provide(FetchHttpClient.layer)
        );
        expect(Either.isLeft(result) ? result.left._tag : "Success").toBe(
          "Success"
        );
        const thread = Either.getOrThrow(result);
        const comments = thread.changes.flatMap((change) =>
          change._tag === "MessageUpserted" ? [change.message] : []
        );
        expect(comments).toHaveLength(14);
        expect(new Set(comments.map((message) => message.id)).size).toBe(14);
        expect(comments.some((message) => message.id === thread.rootId)).toBe(
          false
        );
        const requests = yield* fake.requests();
        expect(
          requests.filter(
            (request) => request.method === "conversations.replies"
          )
        ).toHaveLength(2);
      })
    ).pipe(Effect.provide(TestContext.TestContext))
  ));
