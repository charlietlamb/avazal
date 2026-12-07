import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { asksOf } from "./ask-support";
import {
  answerWith,
  jev,
  judgeAll,
  judgeLayer,
  MAYA,
  ROOT,
  say,
} from "./judge-support";

const AGENT = "slack:bot:T1:BAUTUMN";
const AYUSH = "slack:user:T1:UAYUSH";
const ASKS = { asksAction: 0.98, requestsWork: 0.98 };

const agentThread = (org: string) =>
  Effect.gen(function* () {
    yield* say(
      org,
      MAYA,
      "<@UAUTUMN> smoke test a preview",
      "2026-12-06T08:00:00Z",
      {
        mentions: ["UAUTUMN"],
      }
    );
    yield* say(
      org,
      AGENT,
      "Here is the preview for Maya",
      "2026-12-06T08:01:00Z",
      {
        reply: ROOT,
      }
    );
    yield* say(
      org,
      MAYA,
      "thanks, don't request approval",
      "2026-12-06T08:02:00Z",
      {
        reply: ROOT,
      }
    );
    yield* say(org, AGENT, "Understood, Maya", "2026-12-06T08:03:00Z", {
      reply: ROOT,
    });
  });

const conversation = [
  ["generate the approval card please", "I haven't put up the card for Maya"],
  ["what do you mean - where is this smoke test?", "Maya asked me yesterday"],
  ["on what customer id", "The customer is 6a7e6d"],
] as const;

it.live(judgeLayer)("asks in a thread with an agent", (test) => {
  test.effect(
    "replies to the agent in someone's thread never ask the root author",
    () =>
      Effect.gen(function* () {
        const org = "org_asks_agent_thread";
        answerWith(ASKS);
        yield* agentThread(org);
        for (const [index, [asked, answered]] of conversation.entries()) {
          yield* say(org, AYUSH, asked, `2026-12-06T10:0${index}:00Z`, {
            reply: ROOT,
          });
          yield* say(org, AGENT, answered, `2026-12-06T10:0${index}:30Z`, {
            reply: ROOT,
          });
        }
        yield* judgeAll(org);
        expect(yield* asksOf(org)).toEqual([
          expect.objectContaining({ addressee: "slack:user:T1:UAUTUMN" }),
        ]);
        expect(
          jev.calls().filter((call) => "asksAction" in call.questions)
        ).toHaveLength(1);
      })
  );

  test.effect("a person mentioned in the agent's thread is still asked", () =>
    Effect.gen(function* () {
      const org = "org_asks_agent_thread_mention";
      answerWith(ASKS);
      yield* agentThread(org);
      yield* say(
        org,
        AYUSH,
        "<@UMAYA> can you approve this?",
        "2026-12-06T10:00:00Z",
        {
          reply: ROOT,
          mentions: ["UMAYA"],
        }
      );
      yield* judgeAll(org);
      expect(
        (yield* asksOf(org)).map((row) => [row.addressee, row.asker, row.open])
      ).toContainEqual([MAYA, AYUSH, true]);
    })
  );
});
