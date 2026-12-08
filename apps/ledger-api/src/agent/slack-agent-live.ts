import { SlackAgent } from "@avazal/ledger/agent/slack-agent";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import type { RawDelivery } from "@avazal/ledger/intake/schemes/scheme";
import { SlackApi } from "@avazal/ledger/sources/slack/api/slack-api";
import {
  chatPostEphemeral,
  chatPostMessage,
  conversationsInfo,
  conversationsOpen,
} from "@avazal/ledger/sources/slack/api/slack-methods";
import type { AgentAsk } from "@avazal/ledger/sources/slack/door/agent-asks";
import { readSlackMember } from "@avazal/ledger/sources/slack/store/connection-repository";
import type { InstallRoute } from "@avazal/ledger/sources/slack/store/install-repository";
import {
  type Holder,
  SlackConnections,
} from "@avazal/ledger/sources/slack/store/slack-connections";
import { Effect, FiberSet, Layer, Option, Schema } from "effect";
import { Eve, type EveShape, type SlackCallback } from "./eve";

export const STRANGER_REPLY =
  "I can only answer people who have connected Slack to Avazal. Connect it at https://www.avazal.com and ask again.";

const UNAVAILABLE_REPLY =
  "I couldn't reach the Ledger just now. Ask me again in a minute.";

export const ANSWERED_PRIVATELY =
  "I've answered you in a DM, so only you see what the Ledger shows you.";

const decodeCallback = Schema.decodeUnknown(
  Schema.parseJson(Schema.Record({ key: Schema.String, value: Schema.Unknown }))
);

const decoder = new TextDecoder();

export const withoutMention = (text: string, botUserId: string) =>
  text.replaceAll(`<@${botUserId}>`, "").trim();

export const SlackAgentLive = Layer.scoped(
  SlackAgent,
  Effect.gen(function* () {
    const eve = yield* Eve;
    const api = yield* SlackApi;
    const connections = yield* SlackConnections;
    const db = yield* LedgerDatabase;
    const running = yield* FiberSet.make();

    const isBotDm = (route: InstallRoute, bot: Holder, ask: AgentAsk) =>
      ask.direct
        ? conversationsInfo(route.source_id, bot.token, ask.channel).pipe(
            Effect.as(true),
            Effect.orElseSucceed(() => false)
          )
        : Effect.succeed(true);

    const tell = (
      route: InstallRoute,
      bot: Holder,
      ask: AgentAsk,
      text: string
    ) =>
      ask.direct
        ? chatPostMessage(route.source_id, bot, { channel: ask.channel, text })
        : chatPostEphemeral(route.source_id, bot, {
            channel: ask.channel,
            text,
            user: ask.user,
          });

    const inDm = (
      route: InstallRoute,
      bot: Holder,
      ask: AgentAsk,
      callback: SlackCallback
    ) =>
      Effect.gen(function* () {
        const channel = yield* conversationsOpen(
          route.source_id,
          bot,
          ask.user
        );
        const text = withoutMention(ask.text, bot.slackUserId);
        const root = yield* chatPostMessage(route.source_id, bot, {
          channel,
          text: `You asked in <#${ask.channel}>: ${text}`,
        });
        yield* tell(route, bot, ask, ANSWERED_PRIVATELY);
        return {
          ...callback,
          event_id: `${String(callback.event_id)}:dm`,
          event: {
            type: "message",
            channel_type: "im",
            channel,
            user: ask.user,
            team: route.team_id,
            text,
            ts: root.ts,
            event_ts: root.ts,
          },
        };
      });

    const answer = (
      agent: EveShape,
      delivery: RawDelivery,
      route: InstallRoute,
      ask: AgentAsk
    ) =>
      Effect.gen(function* () {
        const bot = yield* Effect.flatten(
          connections.holder(route.org_id, route.source_id, { bot: true })
        );
        if (!(yield* isBotDm(route, bot, ask))) {
          return;
        }
        yield* Effect.gen(function* () {
          const member = yield* readSlackMember(db, route.team_id, ask.user);
          if (Option.isNone(member)) {
            yield* tell(route, bot, ask, STRANGER_REPLY);
            return;
          }
          const callback = yield* decodeCallback(decoder.decode(delivery.body));
          const reply = yield* agent.slack(
            ask.direct ? callback : yield* inDm(route, bot, ask, callback)
          );
          if (!reply.ok) {
            return yield* Effect.fail(
              new Error(`ledger agent refused a Slack ask: ${reply.status}`)
            );
          }
        }).pipe(
          Effect.tapErrorCause(() =>
            Effect.ignore(tell(route, bot, ask, UNAVAILABLE_REPLY))
          )
        );
      }).pipe(
        Effect.provideService(SlackApi, api),
        Effect.catchAllCause((cause) =>
          Effect.logWarning("ledger agent ask failed", cause)
        ),
        Effect.annotateLogs({ sourceId: route.source_id, direct: ask.direct }),
        Effect.withSpan("SlackAgent.answer")
      );

    return SlackAgent.of({
      ask: (delivery, route, ask) =>
        Option.isNone(eve) || "x-slack-retry-num" in delivery.headers
          ? Effect.void
          : FiberSet.run(running, answer(eve.value, delivery, route, ask)).pipe(
              Effect.asVoid,
              Effect.withSpan("SlackAgent.ask")
            ),
    });
  })
);
