import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DISPOSABLE_SLACK_LIST } from "@avazal/schema/api/chat/slack-column-checks";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json } from "./chat-write-harness";

const LIST_METHODS = new Set([
  "slackLists.items.list",
  "slackLists.items.update",
  "files.info",
  "lists.columns.create",
]);

it.live(ChatApiHarness, 120_000)("slack column checks api", (it) => {
  it.effect(
    "refuses any list but the disposable one with 403 and never calls Slack",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, workspaceId } = yield* connectWithChannel("colrefused");
        const before = (yield* fake.requests()).length;
        const refused = yield* call(
          `/v1/chat/workspaces/${workspaceId}/dev/slack-column-checks`,
          json("POST", { listId: "F0REALLIST" })
        );
        expect([refused.status, refused.body._tag]).toEqual([
          403,
          "SlackColumnChecksRefused",
        ]);
        expect(yield* fake.requests()).toHaveLength(before);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "runs checks 4 and 6 on the disposable list and reports Slack's error codes without values",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, workspaceId } =
          yield* connectWithChannel("column-checks");
        const before = (yield* fake.requests()).length;
        const ran = yield* call(
          `/v1/chat/workspaces/${workspaceId}/dev/slack-column-checks`,
          json("POST", { listId: DISPOSABLE_SLACK_LIST })
        );
        expect(ran.status).toBe(200);
        expect(
          ran.body.map((check: { check: number; ok: boolean }) => [
            check.check,
            check.ok,
          ])
        ).toEqual([
          [4, false],
          [6, false],
        ]);
        for (const check of ran.body) {
          expect(check.error).toEqual(expect.any(String));
          expect(JSON.stringify(check)).not.toContain("xox");
        }
        const sent = (yield* fake.requests()).slice(before);
        expect(
          sent
            .filter((request) => LIST_METHODS.has(request.method))
            .map((request) => request.method)
        ).toEqual(["slackLists.items.list", "files.info"]);
      }).pipe(Effect.scoped)
  );
});
