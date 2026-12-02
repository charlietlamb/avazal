import { expect } from "bun:test";
import { TriggerTry } from "@avazal/ambient/services/dispatch/trigger-try";
import { it } from "@avazal/testing/effect-test";
import {
  Clock,
  Duration,
  Effect,
  Either,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { faults, sendFault } from "./native-slack-uncertain-fault";
import { prepareSend, sendHarness } from "./native-slack-uncertain-fixture";
import { loseReceiptAck } from "./native-slack-uncertain-receipt";

const firstWorker = "slack-first-worker";
const restarted = "slack-restarted-worker";

for (const fault of faults) {
  const badBotIdentity = fault === "wrong-team" || fault === "wrong-bot";
  const rejected = badBotIdentity || fault === "wrong-recipient";
  const allowed = new Set(["org-test-placeholder"]);
  const { deliver, release, slack } = sendFault(fault);

  it.live(sendHarness(slack, allowed), 90_000)(
    "native Slack uncertain-send gate",
    (it) => {
      it.effect(fault, () =>
        Effect.gen(function* () {
          const fixture = yield* prepareSend(fault, allowed);
          const {
            build,
            claim,
            db,
            fake,
            linked,
            modelCalls,
            owner,
            posts,
            replay,
            rows,
            runId,
            scan,
            step,
            text,
          } = fixture;
          const start = yield* Clock.currentTimeMillis;
          yield* Effect.gen(function* () {
            yield* TestClock.setTime(start);
            const runner = yield* build(
              fault === "receipt-ack-lost" ? loseReceiptAck(db) : db
            );
            expect(yield* step(runner, firstWorker)).toBe("continue");
            expect(modelCalls).toEqual([runId]);
            expect(yield* fixture.progress).toMatchObject({
              attempts: 0,
              delivery: { _tag: "Pending" },
            });
            const requestsBefore = (yield* fake.requests()).length;
            const originalLease = yield* deliver(fixture, runner, firstWorker);
            expect(yield* claim(restarted)).toBeUndefined();
            yield* TestClock.adjust(Duration.seconds(61));

            const beforeRestart = (yield* rows)[0];
            expect(beforeRestart?.state).not.toBe("done");
            const before = yield* fixture.progress;
            const recovery = yield* build();
            if (fault === "receipt-rollback") {
              expect(before.delivery).toEqual({ _tag: "Sending" });
              const reclaimed = yield* claim(restarted);
              if (!reclaimed) {
                return yield* Effect.dieMessage("Expected lease reclaim");
              }
              expect(yield* runner.step(originalLease, firstWorker)).toBe(
                "continue"
              );
              expect((yield* fixture.progress).delivery).toEqual({
                _tag: "Sending",
              });
              expect(yield* recovery.step(reclaimed, restarted)).toBe(
                "continue"
              );
              yield* fixture.release(restarted);
            } else if (fault === "receipt-ack-lost") {
              expect(before.delivery._tag).toBe("Delivered");
            } else if (rejected) {
              expect(before.delivery).toEqual({
                _tag: "Failed",
                reason: "rejected",
              });
            } else {
              expect(before.delivery).toEqual({
                _tag: "Uncertain",
                reason: "send_unconfirmed",
              });
            }
            expect(yield* step(recovery, restarted)).toBe("done");

            expect(yield* replay).toMatchObject({ applied: 0, enqueued: 0 });
            yield* scan;
            const tries = yield* TriggerTry;
            const retried = yield* Effect.either(tries.retry(owner, runId));
            expect(Option.getOrThrow(Either.getLeft(retried))._tag).toBe(
              "Forbidden"
            );
            expect(yield* claim("slack-third-worker")).toBeUndefined();

            const final = yield* rows;
            expect(final).toHaveLength(1);
            const settled = yield* fixture.progress;
            expect(settled.attempts).toBe(1);
            expect(modelCalls).toEqual([runId]);

            const opened = (yield* fake.requests())
              .slice(requestsBefore)
              .filter(({ method }) => method === "conversations.open");
            expect(opened).toHaveLength(badBotIdentity ? 0 : 1);
            if (!badBotIdentity) {
              expect(opened[0]).toMatchObject({
                tokenUserId: "U0AVAZALBOT",
                params: { users: linked.memberId },
              });
            }
            const requests = yield* posts;
            if (rejected) {
              expect(final[0]?.state).toBe("failed");
              expect(settled.delivery).toEqual(before.delivery);
              expect(requests).toEqual([]);
              return;
            }
            expect(requests).toHaveLength(1);
            const [post] = requests;
            expect(post?.tokenUserId).toBe("U0AVAZALBOT");
            expect(post?.params.client_msg_id).toEqual(expect.any(String));
            const dm = yield* fixture.sentDm;
            expect(dm?.members).toEqual(
              new Set([linked.memberId, "U0AVAZALBOT"])
            );
            expect(dm?.messages.map(({ text }) => text)).toEqual([text]);
            if (fault === "receipt-ack-lost") {
              expect(final[0]?.state).toBe("done");
              expect(settled.delivery).toEqual(before.delivery);
              expect(settled.delivery).toMatchObject({
                _tag: "Delivered",
                receipt: {
                  channelId: dm?.id,
                  messageId: dm?.messages[0]?.ts,
                  key: runId,
                },
              });
            } else {
              expect(final[0]?.state).toBe("failed");
              expect(settled.delivery).toEqual({
                _tag: "Uncertain",
                reason: "send_unconfirmed",
              });
            }
          }).pipe(Effect.provide(TestContext.TestContext));
        }).pipe(Effect.ensuring(release), Effect.scoped)
      );
    }
  );
}
