import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schedule } from "effect";
import { Eve } from "../src/agent/eve";
import { ANSWERED_PRIVATELY } from "../src/agent/slack-agent-live";
import { HANDED_ROUTE, WRITTEN, ZONE_ROUTE } from "./support/fake-eve";
import { Harness } from "./support/harness";
import {
  ASKER,
  ASKER_ZONE,
  BOT,
  deliverEvent,
  directMessage,
  installSlack,
  mention,
  postedTo,
  serveLedger,
  slackCalls,
  TEAM,
  useAgent,
  waitFor,
} from "./support/slack-agent";

useAgent(`${import.meta.dir}/support/fake-eve.ts`);
Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-unused",
  AGENT_DATABASE_URL: "postgres://unused",
});

const ephemeralTo = (user: string) =>
  slackCalls
    .filter(
      ({ method, body }) =>
        method === "chat.postEphemeral" && body.user === user
    )
    .map(({ body }) => body.text);

const settle = Effect.promise(() => Bun.sleep(500));

const eveJson = (path: string) =>
  Effect.flatMap(Eve, (eve) =>
    Effect.tryPromise(() =>
      Option.getOrThrow(eve)
        .fetch(new Request(`http://agent${path}`))
        .then((response) => response.json())
    )
  );

const handedAtLeast = (count: number) =>
  eveJson(HANDED_ROUTE).pipe(
    Effect.filterOrFail(
      (handed: Record<string, unknown>[]) => handed.length >= count
    ),
    Effect.retry(
      Schedule.spaced("100 millis").pipe(Schedule.upTo("30 seconds"))
    ),
    Effect.orDie
  );

it.live(Harness, 120_000)("the Slack door in front of eve", (it) => {
  it.effect("routes asks privately and drops what it should", () =>
    Effect.gen(function* () {
      yield* installSlack;
      const ledger = yield* serveLedger;
      yield* handedAtLeast(0);

      yield* directMessage(ledger, ASKER, "What needs me?");
      const dm = (yield* handedAtLeast(1))[0];
      expect(dm).toMatchObject({
        event: { channel: `D${ASKER}`, channel_type: "im", user: ASKER },
      });

      yield* mention(ledger, ASKER, "what changed?");
      const asked = (yield* handedAtLeast(2))[1];
      expect(asked).toMatchObject({
        event: {
          type: "message",
          channel_type: "im",
          channel: `D${ASKER}`,
          user: ASKER,
          team: TEAM,
          text: "what changed?",
        },
      });
      expect(postedTo(`D${ASKER}`)).toBe(
        "You asked in <#CPUBLIC>: what changed?"
      );
      expect(ephemeralTo(ASKER)).toEqual([ANSWERED_PRIVATELY]);
      expect(postedTo("CPUBLIC")).toBeUndefined();

      yield* mention(ledger, "USTRANGER", "what changed?");
      yield* waitFor(() => ephemeralTo("USTRANGER").at(0), 5);
      const [stranger] = ephemeralTo("USTRANGER");
      expect(stranger).toStartWith(WRITTEN);
      expect(stranger).toContain("<https://www.avazal.com|");

      yield* mention(ledger, ASKER, "a bot asking", { bot_id: "BOTHER" });
      yield* deliverEvent(
        ledger,
        {
          type: "message",
          channel_type: "im",
          channel: `D${ASKER}`,
          user: ASKER,
          text: "again",
        },
        { "x-slack-retry-num": "1", "x-slack-retry-reason": "http_timeout" }
      );
      yield* deliverEvent(ledger, {
        type: "message",
        subtype: "message_changed",
        channel_type: "im",
        channel: `D${ASKER}`,
        message: { user: ASKER, text: "edited", ts: "1.000001" },
      });
      yield* settle;
      expect(yield* eveJson(HANDED_ROUTE)).toHaveLength(2);
      expect(postedTo("CPUBLIC")).toBeUndefined();

      expect(yield* eveJson(`${ZONE_ROUTE}?team=${TEAM}&user=${ASKER}`)).toBe(
        ASKER_ZONE
      );
      expect(yield* eveJson(`${ZONE_ROUTE}?team=TNOWHERE&user=${BOT}`)).toBe(
        "UTC"
      );
    }).pipe(Effect.scoped)
  );
});
