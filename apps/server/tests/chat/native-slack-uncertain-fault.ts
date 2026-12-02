import { expect } from "bun:test";
import type { NativeRun } from "@avazal/agents/ports/native-run";
import { makeSlackFake, SlackFake } from "@avazal/fakes/slack/slack-fake";
import {
  Cause,
  Duration,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  TestClock,
} from "effect";
import type { prepareSend } from "./native-slack-uncertain-fixture";
import { rejectReceipt } from "./native-slack-uncertain-receipt";

export const faults = [
  "remote-timeout",
  "receipt-rollback",
  "receipt-ack-lost",
  "wrong-team",
  "wrong-bot",
  "wrong-recipient",
  "wrong-response-channel",
  "wrong-response-timestamp",
] as const;

type Fault = (typeof faults)[number];
type Fixture = Effect.Effect.Success<ReturnType<typeof prepareSend>>;

const corruptBotIdentity = async (fault: Fault, response: Response) => {
  if (fault !== "wrong-team" && fault !== "wrong-bot") {
    return response;
  }
  const body = await response.clone().json();
  if (!body.bot_id) {
    return response;
  }
  return Response.json({
    ...body,
    ...(fault === "wrong-team"
      ? { team_id: "T0WRONG" }
      : { user_id: "U0WRONG" }),
  });
};

export const sendFault = (fault: Fault) => {
  const stored = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let sending = false;
  const slack = Layer.scoped(
    SlackFake,
    makeSlackFake({
      deduplicatePosts: false,
      afterApiResponse: async (method, response) => {
        if (sending && method === "auth.test") {
          return corruptBotIdentity(fault, response);
        }
        if (fault === "wrong-recipient" && method === "conversations.open") {
          const body = await response.json();
          return Response.json({
            ...body,
            channel: { ...body.channel, user: "U0WRONG" },
          });
        }
        if (method !== "chat.postMessage") {
          return response;
        }
        if (
          fault === "wrong-response-channel" ||
          fault === "wrong-response-timestamp"
        ) {
          return Response.json({
            ...(await response.json()),
            ...(fault === "wrong-response-channel"
              ? { channel: "D0WRONG" }
              : { ts: "not-a-timestamp" }),
          });
        }
        if (fault === "remote-timeout") {
          stored.resolve();
          await release.promise;
        }
        return response;
      },
    })
  );

  const deliver = Effect.fn("SlackSendTest.deliver")(function* (
    fixture: Fixture,
    runner: typeof NativeRun.Service,
    worker: string
  ) {
    const lease = yield* fixture.claim(worker);
    if (lease === undefined) {
      return yield* Effect.dieMessage("Expected send lease");
    }
    sending = true;
    const send = runner.step(lease, worker);
    if (fault === "remote-timeout") {
      const inFlight = yield* Effect.forkScoped(send);
      expect(
        yield* Effect.raceFirst(
          Effect.promise(() => stored.promise).pipe(Effect.as(true)),
          Fiber.await(inFlight).pipe(Effect.as(false))
        )
      ).toBe(true);
      expect((yield* fixture.progress).delivery).toEqual({ _tag: "Sending" });
      const dm = yield* fixture.sentDm;
      expect(dm?.messages.map(({ text }) => text)).toEqual([fixture.text]);
      yield* TestClock.adjust(Duration.seconds(15));
      expect(yield* Fiber.join(inFlight)).toBe("continue");
    } else if (fault === "receipt-rollback" || fault === "receipt-ack-lost") {
      const attempt =
        fault === "receipt-rollback"
          ? Effect.scoped(Effect.zipRight(rejectReceipt(), send))
          : send;
      const lost = yield* Effect.exit(attempt);
      if (!Exit.isFailure(lost)) {
        return yield* Effect.dieMessage("Expected receipt persistence failure");
      }
      const defect = Option.getOrThrow(Cause.dieOption(lost.cause));
      expect(defect).toMatchObject(
        fault === "receipt-rollback"
          ? { cause: { code: "23514", constraint: "test_reject_delivered" } }
          : { message: "Fixture lost receipt commit ACK" }
      );
    } else {
      expect(yield* send).toBe("continue");
    }
    return lease;
  });

  return { slack, deliver, release: Effect.sync(() => release.resolve()) };
};
