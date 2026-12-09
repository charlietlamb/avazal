import { JevMeter } from "@avazal/jev/jev-meter";
import { UNAVAILABLE_REPLY } from "@avazal/ledger/agent/agent-host";
import {
  type AgentMessage,
  linkKey,
  writeMessage,
} from "@avazal/ledger/agent/agent-message";
import { AgentTurn } from "@avazal/ledger/agent/agent-turn";
import { SlackAgent } from "@avazal/ledger/agent/slack-agent";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  COMMAND_INSTRUCTION,
  commandEvent,
  type PushCommand,
  pushCommandOf,
} from "@avazal/ledger/inbox/push/push-commands";
import {
  pushAt,
  setMuted,
  setQuiet,
} from "@avazal/ledger/inbox/store/push-controls";
import type { RawDelivery } from "@avazal/ledger/intake/schemes/scheme";
import { personOf } from "@avazal/ledger/schema/person-of";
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
import {
  Clock,
  Duration,
  Effect,
  FiberSet,
  Layer,
  Option,
  Schema,
} from "effect";
import { Eve, type EveShape } from "./eve";

const STRANGER_INSTRUCTION =
  "I haven't connected my Slack to Avazal yet, so you can't see what I can see. Tell me to connect first.";

const STRANGER_EVENT = {
  event: "Not connected yet",
  to: "owner",
  link: linkKey(0),
};

const STRANGER_LINKS = [{ url: "https://www.avazal.com", label: "avazal" }];

export const ANSWERED_PRIVATELY = "answered in a DM so only you see it";

const decodeCallback = Schema.decodeUnknown(
  Schema.parseJson(Schema.Record({ key: Schema.String, value: Schema.Unknown }))
);

const commandOf = (ask: AgentAsk) =>
  ask.direct ? pushCommandOf(ask.text) : Option.none<PushCommand>();

export const withoutMention = (text: string, botUserId: string) =>
  text.replaceAll(`<@${botUserId}>`, "").trim();

export const SlackAgentLive = Layer.scoped(
  SlackAgent,
  Effect.gen(function* () {
    const eve = yield* Eve;
    const api = yield* SlackApi;
    const connections = yield* SlackConnections;
    const db = yield* LedgerDatabase;
    const turns = yield* AgentTurn;
    const meter = yield* JevMeter;
    const running = yield* FiberSet.make();

    const written = (
      orgId: string,
      ask: AgentAsk,
      message: Pick<AgentMessage, "event" | "instruction" | "links">
    ) =>
      Effect.map(
        writeMessage(turns, meter, {
          ...message,
          address: `slack:${ask.channel}:${ask.ts}`,
          orgId,
        }),
        Option.getOrElse(() => UNAVAILABLE_REPLY)
      );

    const control = (
      { org_id: orgId, user_id: userId }: { org_id: string; user_id: string },
      ask: AgentAsk,
      command: PushCommand
    ) =>
      Effect.gen(function* () {
        const person = personOf(userId);
        const at = yield* Clock.currentTimeMillis;
        if (command._tag === "quiet" || command._tag === "resume") {
          yield* setQuiet(
            db,
            orgId,
            person,
            command._tag === "quiet"
              ? new Date(at + Duration.toMillis(Duration.hours(command.hours)))
              : null
          );
          return true;
        }
        const push =
          ask.threadTs === undefined
            ? Option.none()
            : yield* pushAt(db, orgId, ask.channel, ask.threadTs);
        const mine = Option.filter(push, (found) => found.person_id === person);
        if (Option.isNone(mine)) {
          return false;
        }
        yield* setMuted(
          db,
          orgId,
          person,
          mine.value.refs,
          command._tag === "mute",
          new Date(at)
        );
        return true;
      }).pipe(Effect.withSpan("SlackAgent.control"));

    const stranger = (orgId: string, ask: AgentAsk) =>
      written(orgId, ask, {
        instruction: STRANGER_INSTRUCTION,
        event: STRANGER_EVENT,
        links: STRANGER_LINKS,
      });

    const commanded = (
      member: { org_id: string; user_id: string },
      ask: AgentAsk,
      command: PushCommand
    ) =>
      Effect.flatMap(control(member, ask, command), (found) =>
        written(member.org_id, ask, {
          instruction: COMMAND_INSTRUCTION,
          event: commandEvent(command, found, ask.text),
          links: [],
        })
      );

    const answer = (
      agent: Option.Option<EveShape>,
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
        const inThread = (text: string) =>
          chatPostMessage(source, bot, {
            channel: ask.channel,
            text,
            thread_ts: ask.threadTs ?? ask.ts,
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
            return yield* Effect.flatMap(stranger(route.org_id, ask), say);
          }
          const command = commandOf(ask);
          if (Option.isSome(command)) {
            return yield* Effect.flatMap(
              commanded(member.value, ask, command.value),
              inThread
            );
          }
          if (Option.isNone(agent)) {
            return;
          }
          const callback = yield* decodeCallback(
            new TextDecoder().decode(delivery.body)
          );
          const reply = yield* agent.value.slack(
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
        "x-slack-retry-num" in delivery.headers ||
        (Option.isNone(eve) && Option.isNone(commandOf(ask)))
          ? Effect.void
          : FiberSet.run(running, answer(eve, delivery, route, ask)).pipe(
              Effect.asVoid,
              Effect.withSpan("SlackAgent.ask")
            ),
    });
  })
);
