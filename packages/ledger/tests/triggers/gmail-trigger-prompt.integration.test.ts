import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { AgentTurn } from "../../src/agent/agent-turn";
import { GMAIL_RESULT } from "../../src/schema/trigger";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SendFailed, SlackSender } from "../../src/triggers/slack-sender";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { TriggerStore } from "../../src/triggers/trigger-store";
import { seedGmail } from "./gmail-trigger-fixture";
import { gmailTriggerLayerWith } from "./gmail-trigger-harness";

const PROMPT = "Give me a brief inbox nudge";
const REPLY = "hey, there's new mail in your inbox";
const turns: string[] = [];
const sent: Parameters<typeof SlackSender.Service.send>[0][] = [];
let afterWrite = Effect.void;
let beforeSend: Effect.Effect<void, SendFailed> = Effect.void;
const unused = () => Effect.dieMessage("Gmail must not read Slack context");

const layer = gmailTriggerLayerWith(
  Layer.succeed(AgentTurn, {
    run: (_, turn) =>
      Effect.sync(() => turns.push(turn)).pipe(
        Effect.zipRight(Effect.suspend(() => afterWrite)),
        Effect.as({ text: REPLY, inputTokens: 100, outputTokens: 12 })
      ),
  }),
  Layer.succeed(SlackSender, {
    channels: unused,
    permalink: unused,
    visible: unused,
    zone: unused,
    send: (input) =>
      Effect.sync(() => sent.push(input)).pipe(
        Effect.zipRight(Effect.suspend(() => beforeSend)),
        Effect.as({ channel: "DOWNER", ts: "1.0" })
      ),
  })
);

it.live(layer)("Gmail prompt delivery", (test) => {
  test.effect("requires Slack only for new Gmail DMs, not in-app rules", () =>
    Effect.gen(function* () {
      const store = yield* TriggerStore;
      const mail = yield* seedGmail("gmail-without-slack");
      const inApp = mail.draft();
      const dm = {
        ...inApp,
        prompt: PROMPT,
        routes: [{ _tag: "Me" }],
      } as const;
      const rejected = {
        _tag: "TriggerUnsupported",
        hint: "Connect Slack to get Gmail trigger DMs.",
      };
      expect(yield* Effect.flip(mail.asOwner(store.create(dm)))).toMatchObject(
        rejected
      );
      expect(
        yield* Effect.flip(mail.asOwner(store.create(inApp)))
      ).toMatchObject({
        _tag: "TriggerUnsupported",
        hint: "New Gmail triggers need a note to DM you.",
      });
      const legacyId = yield* mail.seedLegacy;
      expect(
        yield* Effect.flip(
          mail.asOwner(store.update({ id: legacyId, draft: dm }))
        )
      ).toMatchObject(rejected);
      const edited = yield* mail.asOwner(
        store.update({ id: legacyId, draft: mail.draft("Renamed inbox") })
      );
      expect(edited).toMatchObject({
        name: "Renamed inbox",
        routes: inApp.routes,
      });
      yield* mail.connectSlack;
      yield* mail.asOwner(store.update({ id: legacyId, draft: dm }));
      yield* mail.disconnectSlack;
      const updatedDm = yield* mail.asOwner(
        store.update({ id: legacyId, draft: { ...dm, prompt: "New note" } })
      );
      expect(updatedDm).toMatchObject({
        prompt: "New note",
        routes: dm.routes,
      });
      yield* mail.asOwner(store.update({ id: legacyId, enabled: false }));
      expect(
        yield* Effect.flip(
          mail.asOwner(store.update({ id: legacyId, enabled: true }))
        )
      ).toMatchObject(rejected);
      yield* mail.reconnectSlack;
      expect(
        yield* mail.asOwner(store.update({ id: legacyId, enabled: true }))
      ).toMatchObject({ enabled: true });
    })
  );

  test.effect(
    "sends only the generated private DM and fences a disconnect during writing",
    () =>
      Effect.gen(function* () {
        const store = yield* TriggerStore;
        const matcher = yield* TriggerMatcher;
        const dispatch = yield* FireDispatch;
        const mail = yield* seedGmail("gmail-prompt");
        yield* mail.connectSlack;
        const trigger = yield* mail.asOwner(
          store.create({
            ...mail.draft(),
            prompt: PROMPT,
            routes: [{ _tag: "Me" }],
          })
        );
        const runs = mail.asOwner(store.runs({ triggerId: trigger.id }));

        yield* mail.receive("secret-message-id", 101);
        expect(yield* matcher.match(mail.orgId)).toBe(1);
        expect(yield* dispatch.runOnce).toBe(1);
        expect(turns).toHaveLength(1);
        const turn = turns[0] ?? "";
        expect(turn).toContain(`<instruction>\n${PROMPT}\n</instruction>`);
        expect(turn.split("<event>\n")[1]?.split("\n</event>")[0]).toBe(
          JSON.stringify({ event: GMAIL_RESULT, to: "owner" }, null, 2)
        );
        expect(sent).toEqual([
          expect.objectContaining({
            destination: "me",
            orgId: mail.orgId,
            ownerId: mail.ownerId,
            text: REPLY,
            unfurl: false,
          }),
        ]);
        const [run] = yield* runs;
        expect(run).toMatchObject({
          chain: null,
          destination: { _tag: "Me" },
          eventLabel: GMAIL_RESULT,
          status: "sent",
        });
        expect(run).not.toHaveProperty("sourceUrl");

        afterWrite = Effect.orDie(mail.startDisconnect);
        yield* mail.receive("secret-after-queue", 102);
        expect(yield* matcher.match(mail.orgId)).toBe(1);
        expect(yield* dispatch.runOnce).toBe(1);
        expect(turns).toHaveLength(2);
        expect(sent).toHaveLength(1);
        expect(yield* runs).toContainEqual(
          expect.objectContaining({
            status: "not_sent",
            reason: "no_longer_matches",
          })
        );
        expect(
          yield* mail.asPeer(store.runs({ triggerId: trigger.id }))
        ).toEqual([]);
      })
  );

  test.effect("rechecks Gmail authorization before retrying a Slack DM", () =>
    Effect.gen(function* () {
      const store = yield* TriggerStore;
      const matcher = yield* TriggerMatcher;
      const dispatch = yield* FireDispatch;
      const mail = yield* seedGmail("gmail-retry");
      yield* mail.connectSlack;
      const trigger = yield* mail.asOwner(
        store.create({
          ...mail.draft(),
          prompt: PROMPT,
          routes: [{ _tag: "Me" }],
        })
      );
      const retryable = new SendFailed({
        reason: "slack_rate_limited",
        retryable: true,
        maybeSent: false,
      });
      yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          afterWrite = Effect.void;
          beforeSend = Effect.orDie(mail.startDisconnect).pipe(
            Effect.zipRight(Effect.fail(retryable))
          );
        }),
        () =>
          Effect.gen(function* () {
            const before = sent.length;
            yield* mail.receive("retry-message", 101);
            expect(yield* matcher.match(mail.orgId)).toBe(1);
            expect(yield* dispatch.runOnce).toBe(1);
            expect(sent).toHaveLength(before + 1);
            expect(
              yield* mail.asOwner(store.runs({ triggerId: trigger.id }))
            ).toContainEqual(
              expect.objectContaining({
                status: "not_sent",
                reason: "no_longer_matches",
              })
            );
          }),
        () =>
          Effect.sync(() => {
            beforeSend = Effect.void;
          })
      );
    })
  );
});
