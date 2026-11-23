import { expect, test } from "bun:test";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { ExternalId } from "@avazal/schema/chat/ids";
import { FetchHttpClient, HttpClient } from "@effect/platform";
import {
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Ref,
  TestContext,
} from "effect";
import { makeSlackFake } from "../../../fakes/src/slack/slack-fake";
import { makeSession } from "../../src/auth/slack-session";
import { SlackConfig } from "../../src/config";
import { SlackWire, SlackWireLive } from "../../src/transport/wire";

test("a cold unlisted item with 15 comments returns its first 14 without requesting a rate-limited second page", () =>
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
          const session = makeSession(
            {
              appListed: false,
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
          return yield* Effect.either(
            session.taskComments(
              ExternalId.make(list.id),
              ExternalId.make(itemId)
            )
          );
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
        ).toHaveLength(1);
      })
    ).pipe(Effect.provide(TestContext.TestContext))
  ));
