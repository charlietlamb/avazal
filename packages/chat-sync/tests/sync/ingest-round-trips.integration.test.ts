import { expect } from "bun:test";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, harness, signed } from "../harness";
import { addChannel, drainTimed } from "../load/load-scenarios";

const { alice, bob } = DEFAULT_WORKSPACE;
const CHANNEL = "C0TRIPS";
const TRANSACTION_CONTROL = /^(begin|commit|rollback)\b/i;

const sent: string[] = [];

interface PooledDatabase {
  readonly $client: {
    readonly Client: {
      readonly prototype: { query: (...args: unknown[]) => unknown };
    };
  };
}

const countQueries = Effect.map(Database, (db) => {
  const { prototype } = (db as unknown as PooledDatabase).$client.Client;
  const query = prototype.query;
  prototype.query = function (this: unknown, ...args: unknown[]) {
    const [first] = args;
    sent.push(
      typeof first === "string"
        ? first
        : String((first as { text?: string } | undefined)?.text ?? "")
    );
    return query.apply(this, args);
  };
});

const statementsFor = (envelope: Envelope | object) =>
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    sent.length = 0;
    const at = yield* Clock.currentTimeMillis;
    const received = yield* ingest.receive(
      SLACK_PROVIDER_ID,
      signed(envelope, at),
      { trusted: false }
    );
    const statements = sent.filter((text) => !TRANSACTION_CONTROL.test(text));
    yield* drainTimed;
    return { received, statements };
  });

it.live(harness(true, {}, RateBudgetsUnlimited), 120_000)(
  "Slack ingest round trips",
  (it) => {
    it.effect(
      "a new message, a reply and a redelivery stay within budget",
      () =>
        Effect.gen(function* () {
          yield* countQueries;
          const fake = yield* SlackFake;
          yield* fake.setAutoEvents(false);
          yield* addChannel(CHANNEL, "trips");
          yield* connect("ingesttrips", alice);
          yield* drainTimed;
          const post = (text: string, threadTs?: string) =>
            fake.post({
              channel: CHANNEL,
              user: bob,
              text,
              ...(threadTs === undefined ? {} : { threadTs }),
            });
          yield* statementsFor((yield* post("warm the member cache")).envelope);

          const root = yield* post("a new top-level message");
          const fresh = yield* statementsFor(root.envelope);
          expect(fresh.received.applied).toBe(1);
          expect(fresh.statements.length).toBeLessThanOrEqual(13);

          const reply = yield* statementsFor(
            (yield* post("a reply", root.ts)).envelope
          );
          expect(reply.received.applied).toBe(1);
          expect(reply.statements.length).toBeLessThanOrEqual(13);

          const again = yield* statementsFor(root.envelope);
          expect(again.received.applied).toBe(0);
          expect(again.statements.length).toBeLessThanOrEqual(4);
        })
    );
  }
);
