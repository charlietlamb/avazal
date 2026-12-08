import { SlackAgent } from "@avazal/ledger/agent/slack-agent";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import type { RawDelivery } from "@avazal/ledger/intake/schemes/scheme";
import { SlackApi } from "@avazal/ledger/sources/slack/api/slack-api";
import {
  chatPostMessage,
  conversationsInfo,
} from "@avazal/ledger/sources/slack/api/slack-methods";
import type { AgentAsk } from "@avazal/ledger/sources/slack/door/agent-asks";
import { readSlackMember } from "@avazal/ledger/sources/slack/store/connection-repository";
import type { InstallRoute } from "@avazal/ledger/sources/slack/store/install-repository";
import {
  type Holder,
  SlackConnections,
} from "@avazal/ledger/sources/slack/store/slack-connections";
import { Effect, FiberSet, Layer, Option } from "effect";
import { Eve, type EveShape } from "./eve";

export const STRANGER_REPLY =
  "I can only answer people who have connected Slack to Avazal. Connect it at https://www.avazal.com and ask again.";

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
        const member = yield* readSlackMember(db, route.team_id, ask.user);
        if (Option.isNone(member)) {
          yield* chatPostMessage(route.source_id, bot, {
            channel: ask.channel,
            text: STRANGER_REPLY,
            thread_ts: ask.direct ? undefined : ask.ts,
          });
          return;
        }
        const reply = yield* agent.slack(delivery);
        if (!reply.ok) {
          yield* Effect.logWarning("ledger agent refused a Slack ask").pipe(
            Effect.annotateLogs({ status: reply.status })
          );
        }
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
