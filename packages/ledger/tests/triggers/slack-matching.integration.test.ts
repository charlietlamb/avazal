import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { SourceId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { LedgerSlackWhen } from "../../src/schema/trigger";
import { SlackDoor } from "../../src/sources/slack/door/slack-door";
import { StoredSlackJson } from "../../src/sources/slack/events/stored-slack";
import { audienceOf } from "../../src/store/visible";
import { readWatermark } from "../../src/store/watermark";
import { typesOf } from "../../src/triggers/catalogue";
import { decide, firesOf } from "../../src/triggers/decide";
import { candidates } from "../../src/triggers/store/candidates";
import { saveFires } from "../../src/triggers/store/fires-repository";
import { nowMillis } from "../support/test-intake";
import {
  chooseChannel,
  deliver,
  drain,
  envelope,
  eventRows,
  installWorkspace,
  message,
  RUN,
  signedSlack,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { execute } from "../support/test-store";
import {
  arm,
  fired,
  match,
  OWNER_USER,
  triggerEventConfig,
  triggerLayer,
} from "./trigger-support";

const sourceOf = (
  channel: string,
  bots?: boolean,
  event: "message" | "reply" = "reply"
) =>
  Schema.decodeUnknownSync(LedgerSlackWhen)({
    _tag: "Message",
    events: { _tag: "Only", values: [event] },
    conditions: [{ fieldId: "where", op: { _tag: "Is", values: [channel] } }],
    bots,
  });

const owner = personOf(OWNER_USER);
const epoch = new Date(0);

const legacyLayer = triggerLayer.pipe(Layer.provide(triggerEventConfig(false)));

it.live(legacyLayer)("Slack trigger candidates", (test) => {
  test.effect("live bot replies are distinct, scoped, and deduplicated", () =>
    Effect.gen(function* () {
      const org = `org_trg_slack_${RUN}`;
      const workspace = yield* installWorkspace(org, { userId: OWNER_USER });
      const channel = uniqueId("C");
      const other = uniqueId("C");
      yield* chooseChannel(workspace, channel);
      yield* chooseChannel(workspace, other);
      const source = sourceOf(channel, true);
      yield* arm(org, { note: { when: { sources: [source] } } });

      const now = yield* nowMillis;
      const ts = (index: number) => slackTs(now, index * 10_000);
      const id = uniqueId("Ev");
      const bot = {
        thread_ts: ts(1),
        subtype: "bot_message",
        bot_id: "BOTHER",
        app_id: "ATHIRDPARTY",
      };
      const first = message(channel, ts(2), "Production rollout", {
        ...bot,
        blocks: [
          {
            type: "section",
            text: { type: "mrkdwn", text: "Swapped into production" },
          },
        ],
        attachments: [
          {
            title: "Infra migration",
            fields: [{ title: "Region", value: "EU" }],
          },
        ],
      });
      const send = (event: object) =>
        deliver(workspace, event, { nowMillis: now });
      yield* send(message(channel, ts(1), "Started rollout"));
      yield* deliver(workspace, first, { nowMillis: now, id });
      yield* deliver(workspace, first, { nowMillis: now, id, retry: 1 });
      const door = yield* SlackDoor;
      const viaBot = (event: object) =>
        door.events(
          signedSlack(
            {
              ...envelope(
                workspace,
                event,
                uniqueId("Ev"),
                Math.floor(now / 1000)
              ),
              authorizations: [{ user_id: "UOWNBOT", is_bot: true }],
            },
            now
          )
        );
      yield* viaBot(first);
      yield* send(message(channel, ts(3), "Second swap completed", bot));
      yield* send(message(other, ts(4), "Different channel", bot));
      yield* send(
        message(channel, ts(5), "Own app post", {
          ...bot,
          app_id: undefined,
          bot_profile: { app_id: workspace.appId },
        })
      );
      yield* viaBot(
        message(channel, ts(7), "Own bot post", {
          thread_ts: ts(1),
          user: "UOWNBOT",
          subtype: "bot_message",
          bot_id: "BOWN",
        })
      );
      yield* send(
        message(channel, ts(6), "Edit", {
          subtype: "message_changed",
          message: { ...first, text: "Edited", edited: { ts: ts(6) } },
          previous_message: first,
        })
      );
      yield* drain;

      const db = yield* LedgerDatabase;
      const upTo = yield* readWatermark(db, org);
      const window = { after: 0, upTo, since: epoch, types: typesOf(source) };
      const audience = audienceOf({ orgId: org, person: owner });
      const found = (yield* candidates(db, audience, window)).toSorted(
        (left, right) =>
          left.facts.occurredAt.getTime() - right.facts.occurredAt.getTime()
      );
      expect(
        (yield* eventRows(org)).filter(
          ({ type }) => type === "slack.message.posted"
        )
      ).toHaveLength(6);
      expect(found.map(({ facts }) => facts.text)).toEqual([
        "Started rollout",
        "Production rollout\nSwapped into production\nInfra migration\nRegion: EU",
        "Second swap completed",
        "Different channel",
      ]);
      expect(found[1]?.facts.url).toContain(
        `channel=${channel}&message_ts=${ts(2)}`
      );
      expect(
        found.every(({ facts }) =>
          Option.isNone(
            decide(
              {
                enabledAt: epoch,
                source: sourceOf(channel),
              },
              facts
            )
          )
        )
      ).toBe(true);

      expect(
        found.flatMap(({ facts }) =>
          Option.toArray(
            decide(
              { enabledAt: epoch, source: sourceOf(channel, true, "message") },
              facts
            )
          )
        )
      ).toEqual([{ cause: "messages.message", tickets: [] }]);

      expect(yield* match(org)).toBe(0);
      const fires = firesOf(
        [
          {
            id: "trg_slack",
            enabledAt: epoch,
            sources: [source],
            destinations: ["me"],
          },
        ],
        found
      );
      expect(fires.map(({ workId, eventId }) => [workId, eventId])).toEqual([
        [found[1]?.eventId, found[1]?.eventId],
        [found[2]?.eventId, found[2]?.eventId],
      ]);
      expect(
        yield* Effect.promise(() =>
          saveFires(db, org, [...fires, ...fires], upTo, new Date(now))
        )
      ).toBe(2);
      expect(
        yield* Effect.promise(() =>
          saveFires(db, org, fires, upTo, new Date(now))
        )
      ).toBe(0);
      expect((yield* fired(org)).map(({ cause }) => cause)).toEqual([
        "messages.reply",
        "messages.reply",
      ]);

      yield* execute(
        sql`update ledger.sources set private_to = ${owner} where org_id = ${org} and id = ${workspace.sourceId}`
      );
      expect(
        yield* candidates(
          db,
          audienceOf({ orgId: org, person: personOf("usr_other") }),
          window
        )
      ).toEqual([]);
      expect(new Set(yield* candidates(db, audience, window))).toEqual(
        new Set(found)
      );
    })
  );

  test.effect("backfill pages cannot create trigger candidates", () =>
    Effect.gen(function* () {
      const org = `org_trg_slack_history_${RUN}`;
      const workspace = yield* installWorkspace(org);
      const channel = uniqueId("C");
      yield* chooseChannel(workspace, channel);
      const now = yield* nowMillis;
      const reply = message(channel, slackTs(now, 2), "History", {
        thread_ts: slackTs(now, 1),
      });
      const intake = yield* IntakeStore;
      yield* intake.store(org, {
        sourceId: SourceId.make(workspace.sourceId),
        target: channel,
        deliveryKey: "backfill:test:page",
        payload: {
          headers: {},
          body: Schema.encodeSync(StoredSlackJson)({
            kind: "page",
            channel: {
              id: channel,
              name: "deploy",
              topic: "",
              teamId: workspace.teamId,
            },
            messages: [reply],
          }),
        },
      });
      yield* drain;
      expect(yield* eventRows(org)).toEqual([
        expect.objectContaining({ type: "slack.message.posted" }),
      ]);
      const db = yield* LedgerDatabase;
      const upTo = yield* readWatermark(db, org);
      expect(
        yield* candidates(db, audienceOf({ orgId: org, person: owner }), {
          after: 0,
          upTo,
          since: epoch,
          types: typesOf(sourceOf(channel, true)),
        })
      ).toEqual([]);
    })
  );
});
