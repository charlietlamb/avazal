import { describe, expect, test } from "bun:test";
import { isValidSignature } from "@avazal/crypto/webhooks/slack-v0";
import { Clock, Effect, TestClock } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { call, run } from "./support";

const ALICE = "U0ALICE";
const GENERAL = "C0GENERAL";

const HOME = JSON.stringify({
  type: "home",
  blocks: [{ type: "section", text: { type: "mrkdwn", text: "Owed" } }],
});

const modal = (title: string) =>
  JSON.stringify({
    type: "modal",
    title: { type: "plain_text", text: title },
    blocks: [],
  });

const botToken = Effect.flatMap(SlackFake, (fake) =>
  fake.grantBotToken("A0FAKEAPP", "U0BOT")
);

const shortcut = Effect.flatMap(SlackFake, (fake) =>
  fake.deliverInteraction({
    type: "message_action",
    callback_id: "avazal_actions",
    user: { id: ALICE },
  })
);

describe("SlackFake views", () => {
  test("views.publish stores the Home per user and needs a bot token", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const bot = yield* botToken;
        const person = yield* fake.grantToken(ALICE);
        const published = yield* call(
          "views.publish",
          { user_id: ALICE, view: HOME },
          bot
        );
        const asPerson = yield* call(
          "views.publish",
          { user_id: ALICE, view: HOME },
          person
        );
        const nobody = yield* call(
          "views.publish",
          { user_id: "U0NOBODY", view: HOME },
          bot
        );

        expect(published.body.ok).toBe(true);
        expect(published.body.view.id).toBeString();
        expect((yield* fake.views.home(ALICE))?.type).toBe("home");
        expect([asPerson.body.error, nobody.body.error]).toEqual([
          "not_allowed_token_type",
          "user_not_found",
        ]);
      })
    ));

  test("a trigger id opens one modal within three seconds", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const bot = yield* botToken;
        const live = yield* shortcut;
        const opened = yield* call(
          "views.open",
          { trigger_id: live.triggerId, view: modal("Avazal") },
          bot
        );
        const reused = yield* call(
          "views.open",
          { trigger_id: live.triggerId, view: modal("Avazal") },
          bot
        );
        const late = yield* shortcut;
        yield* TestClock.adjust("3001 millis");
        const expired = yield* call(
          "views.open",
          { trigger_id: late.triggerId, view: modal("Avazal") },
          bot
        );
        const updated = yield* call(
          "views.update",
          { view_id: opened.body.view.id, view: modal("Edited") },
          bot
        );
        const missing = yield* call(
          "views.update",
          { view_id: "V0MISSING", view: modal("Edited") },
          bot
        );

        expect(opened.body.ok).toBe(true);
        expect([reused.body.error, expired.body.error]).toEqual([
          "invalid_trigger_id",
          "expired_trigger_id",
        ]);
        expect(updated.body.view.title.text).toBe("Edited");
        expect(missing.body.error).toBe("not_found");
        expect(
          (yield* fake.views.modals()).map(({ userId, view }) => [
            userId,
            view.title,
          ])
        ).toEqual([[ALICE, { type: "plain_text", text: "Edited" }]]);
      })
    ));

  test("chat.unfurl records the cards for the shared message", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const bot = yield* botToken;
        const unfurls = JSON.stringify({
          "https://avazal.com/o/lst_1": { blocks: [] },
        });
        const done = yield* call(
          "chat.unfurl",
          { channel: GENERAL, ts: "1.000001", unfurls },
          bot
        );
        const unknown = yield* call(
          "chat.unfurl",
          { channel: "C0MISSING", ts: "1.000001", unfurls },
          bot
        );

        expect([done.body.ok, unknown.body.error]).toEqual([
          true,
          "channel_not_found",
        ]);
        expect(
          (yield* fake.views.unfurls()).map(({ channel, unfurls: cards }) => [
            channel,
            Object.keys(cards),
          ])
        ).toEqual([[GENERAL, ["https://avazal.com/o/lst_1"]]]);
      })
    ));

  test("deliverInteraction posts a signed form payload like Slack does", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const secret = "fake-signing-secret";
        const received: { body: string; signature: string; ts: string }[] = [];
        const server = Bun.serve({
          hostname: "127.0.0.1",
          port: 0,
          fetch: async (request) => {
            received.push({
              body: await request.text(),
              signature: request.headers.get("x-slack-signature") ?? "",
              ts: request.headers.get("x-slack-request-timestamp") ?? "",
            });
            return Response.json({ response_action: "clear" });
          },
        });
        yield* fake.deliverInteractionsTo(
          `http://127.0.0.1:${server.port}/interactivity`,
          secret
        );
        const delivery = yield* shortcut;
        const now = yield* Clock.currentTimeMillis;
        server.stop(true);

        const [request] = received;
        const payload = JSON.parse(
          new URLSearchParams(request?.body).get("payload") ?? "{}"
        );
        expect(delivery).toMatchObject({
          transport: "webhook",
          status: 200,
          body: JSON.stringify({ response_action: "clear" }),
        });
        expect(payload).toMatchObject({
          type: "message_action",
          team: { id: fake.team.id },
          user: { id: ALICE },
          trigger_id: delivery.triggerId,
        });
        expect(
          isValidSignature(
            secret,
            {
              rawBody: request?.body ?? "",
              signature: request?.signature,
              timestamp: request?.ts,
            },
            now
          )
        ).toBe(true);
      })
    ));
});
