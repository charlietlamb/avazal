import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { SlackCommand } from "@avazal/schema/desktop/slack/slack-command-requests";
import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import { fallbackText } from "@avazal/slack/mapping/mrkdwn/fallback-text";
import { Clock, Effect, Schema } from "effect";
import { slackbotReply, tsAt } from "../live/slack-ephemerals";
import { callSlack } from "./call-slack";
import { Acknowledged } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const text = Schema.optionalWith(Schema.String, { default: () => "" });

const CommandAnswered = Schema.Struct({
  response: Schema.optional(Schema.String),
});

const CommandsListed = Schema.Struct({
  commands: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({
      name: Schema.String,
      desc: text,
      usage: text,
      app_name: Schema.optional(Schema.String),
    }),
  }),
});

const COMMAND = /^(\/[\w-]+)\s*([\s\S]*)$/;

const clientToken = (at: number) => `avazal-${at}`;

const commandOf = (content: RichText) => {
  const match = COMMAND.exec(fallbackText(content).trim());
  return match === null
    ? Effect.fail(new SlackNotDone({ reason: "not a slash command" }))
    : Effect.succeed({ command: match[1] ?? "", text: match[2] ?? "" });
};

export const commandHandlers: SlackHandlers<
  "RunCommand" | "ListCommands" | "PressAppAction"
> = {
  RunCommand: {
    resync: false,
    run: (teamId, request) =>
      Effect.gen(function* () {
        const { command, text } = yield* commandOf(request.content);
        const at = yield* Clock.currentTimeMillis;
        const { response } = yield* callSlack(
          teamId,
          "chat.command",
          {
            channel: request.conversationId,
            command,
            text,
            disp: command,
            client_token: clientToken(at),
            ...(request.threadRootId === null
              ? {}
              : { thread_ts: request.threadRootId }),
          },
          CommandAnswered
        );
        return {
          reply:
            response === undefined || response === ""
              ? null
              : slackbotReply(request, response, at),
        };
      }),
  },
  ListCommands: {
    resync: false,
    run: (teamId) =>
      callSlack(teamId, "commands.list", {}, CommandsListed).pipe(
        Effect.map(({ commands }) =>
          Object.values(commands).map(
            (command): SlackCommand => ({
              name: command.name,
              description: command.desc,
              usage: command.usage,
              app: command.app_name ?? null,
            })
          )
        )
      ),
  },
  PressAppAction: {
    resync: false,
    run: (teamId, request) =>
      Effect.gen(function* () {
        const at = yield* Clock.currentTimeMillis;
        yield* callSlack(
          teamId,
          "blocks.actions",
          {
            service_id: request.botId,
            actions: JSON.stringify([
              {
                type: "button",
                action_id: request.action.actionId,
                block_id: request.action.blockId ?? "",
                text: { type: "plain_text", text: request.action.label },
                value: request.action.value ?? "",
                action_ts: tsAt(at),
              },
            ]),
            container: JSON.stringify({
              type: "message",
              message_ts: request.messageId,
              channel_id: request.conversationId,
              is_ephemeral: true,
            }),
            state: JSON.stringify({ values: {} }),
            client_token: clientToken(at),
          },
          Acknowledged
        );
      }),
  },
};
