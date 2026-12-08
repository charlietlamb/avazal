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
import { SlackConnections } from "@avazal/ledger/sources/slack/store/slack-connections";
import { Effect, FiberSet, Layer, Option, Schema } from "effect";
import { Eve, type EveShape } from "./eve";

export const STRANGER_REPLY =
  "I can only answer people who have connected Slack to Avazal. Connect it at https://www.avazal.com and ask again.";

const UNAVAILABLE_REPLY =
  "I couldn't reach the Ledger just now. Ask me again in a minute.";

export const ANSWERED_PRIVATELY =
  "I've answered you in a DM, so only you see what the Ledger shows you.";

const decodeCallback = Schema.decodeUnknown(
  Schema.parseJson(Schema.Record({ key: Schema.String, value: Schema.Unknown }))
);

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

    const answer = (
      agent: EveShape,
      delivery: RawDelivery,
      route: InstallRoute,
      ask: AgentAsk
    ) =>
      Effect.gen(function* () {
        const source = route.source_id;
        const bot = yield* Effect.flatten(
          connections.holder(route.org_id, source, { bot: true })
        );
        const say = (text: string) =>
          ask.direct
            ? chatPostMessage(source, bot, { channel: ask.channel, text })
            : chatPostEphemeral(source, bot, {
                channel: ask.channel,
                text,
                user: ask.user,
              });

        const inDm = (callback: Record<string, unknown>) =>
          Effect.gen(function* () {
            const channel = yield* conversationsOpen(source, bot, ask.user);
            const text = withoutMention(ask.text, bot.slackUserId);
            const { ts } = yield* chatPostMessage(source, bot, {
              channel,
              text: `You asked in <#${ask.channel}>: ${text}`,
            });
            yield* say(ANSWERED_PRIVATELY);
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
                ts,
                event_ts: ts,
              },
            };
          });

        if (
          ask.direct &&
          !(yield* Effect.isSuccess(
            conversationsInfo(source, bot.token, ask.channel)
          ))
        ) {
          return yield* Effect.logWarning(
            "ledger agent could not read the DM channel; the install may lack im:read"
          );
        }
        yield* Effect.gen(function* () {
          const member = yield* readSlackMember(db, route.team_id, ask.user);
          if (Option.isNone(member)) {
            return yield* say(STRANGER_REPLY);
          }
          const callback = yield* decodeCallback(
            new TextDecoder().decode(delivery.body)
          );
          const reply = yield* agent.slack(
            ask.direct ? callback : yield* inDm(callback)
          );
          if (!reply.ok) {
            return yield* Effect.fail(`eve answered ${reply.status}`);
          }
        }).pipe(
          Effect.tapErrorCause(() => Effect.ignore(say(UNAVAILABLE_REPLY)))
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
