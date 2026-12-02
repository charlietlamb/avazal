import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { Cause, Effect, Exit, Option, Schema } from "effect";
import { makeInboxHarness } from "./native-slack-inbox-harness";
import { ownershipDelivery } from "./native-slack-inbox-ownership-fixture";

const { allowed, harness } = makeInboxHarness();

const SendInput = Schema.Struct({
  MessageBody: Schema.parseJson(Schema.Struct({ _tag: Schema.String })),
});
const decodeSend = Schema.decodeUnknownOption(SendInput);

const failFirstFollowUpSend = Effect.gen(function* () {
  const { client } = yield* TestQueue;
  const name = "fail-first-chat-follow-up";
  const attempts: string[] = [];
  const enqueued: string[] = [];
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      client.middlewareStack.add(
        (next, context) => async (args) => {
          if (context.commandName !== "SendMessageCommand") {
            return next(args);
          }
          const send = decodeSend(args.input);
          if (
            Option.isNone(send) ||
            send.value.MessageBody._tag !== "ChatFollowUps"
          ) {
            return next(args);
          }
          const { _tag } = send.value.MessageBody;
          attempts.push(_tag);
          if (attempts.length === 1) {
            throw new Error("Injected ChatFollowUps send failure");
          }
          const result = await next(args);
          enqueued.push(_tag);
          return result;
        },
        { name, step: "initialize" }
      )
    ),
    () => Effect.sync(() => client.middlewareStack.remove(name))
  );
  return { attempts, enqueued };
});

it.live(harness, 90_000)("native Slack inbox legacy follow-ups", (it) => {
  it.effect(
    "retries a failed follow-up enqueue from the same sealed job without changing the imported message",
    () =>
      Effect.gen(function* () {
        const delivery = yield* ownershipDelivery(
          "ownership-followups",
          allowed
        );
        const sends = yield* failFirstFollowUpSend;
        expect(yield* delivery.messages).toEqual([]);

        const first = yield* Effect.exit(delivery.runLegacy);
        if (Exit.isSuccess(first)) {
          return yield* Effect.dieMessage(
            "Legacy job did not surface the queue failure"
          );
        }
        expect(
          Option.getOrUndefined(Cause.failureOption(first.cause))
        ).toMatchObject({
          _tag: "Transient",
          reason: "send failed",
        });
        const imported = yield* delivery.messages;
        expect(imported).toHaveLength(1);
        expect(sends.attempts).toEqual(["ChatFollowUps"]);
        expect(sends.enqueued).toEqual([]);

        expect(yield* delivery.entries).toMatchObject([
          { legacyOwned: true, availableAt: null, payload: null },
        ]);
        yield* delivery.pruneMarkers;
        const sync = yield* ChatSync;
        for (const wrongIdentity of [
          { deliveryId: "different-delivery" },
          { workspaceId: ChatWorkspaceId.make("chws_wrong_workspace") },
        ]) {
          const result = yield* Effect.exit(
            sync.handle({ ...delivery.job, ...wrongIdentity })
          );
          expect(Exit.isFailure(result)).toBe(true);
        }
        yield* sync.handle({ ...delivery.job, provider: "teams" });
        expect(sends.attempts).toEqual(["ChatFollowUps"]);
        expect(yield* delivery.messages).toEqual(imported);

        yield* delivery.runLegacy;

        expect(yield* delivery.messages).toEqual(imported);
        expect(sends.enqueued).toEqual(["ChatFollowUps"]);
        expect(sends.attempts).toEqual(["ChatFollowUps", "ChatFollowUps"]);
      }).pipe(Effect.scoped)
  );
});
