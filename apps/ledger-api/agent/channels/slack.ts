import { agentHost } from "@avazal/ledger/agent/agent-host";
import { slackChannel } from "eve/channels/slack";
import { failedTurnReplies } from "../lib/failed-turns";
import { keepSlackLinkLabels } from "../lib/slack-links";

export default slackChannel({
  api: {
    apiBaseUrl: `${process.env.LEDGER_SLACK_API_URL ?? "https://slack.com/api"}/`,
  },
  credentials: {
    botToken: ({ teamId }) => agentHost().botToken(teamId),
    webhookVerifier: (request) => agentHost().verify(request),
  },
  onMessageEdited: () => null,
  renderers: [
    { events: failedTurnReplies },
    {
      events: {
        "content.completed": async (event, { channel }, next) => {
          const data =
            typeof event.data.value === "string"
              ? {
                  ...event.data,
                  value: keepSlackLinkLabels(event.data.value),
                }
              : event.data;
          await next({ ...event, data });
          const { channelId, teamId, threadTs, triggeringUserId } =
            channel.state;
          if (
            data.kind !== "text" ||
            data.phase !== "reply" ||
            typeof data.value !== "string" ||
            data.value.length === 0 ||
            channelId === null ||
            teamId === null
          ) {
            return;
          }
          await agentHost()
            .sent({
              teamId,
              channel: channelId,
              text: data.value,
              reason: "agent.reply",
              ...(threadTs === null ? {} : { threadTs }),
              ...(triggeringUserId ? { userId: triggeringUserId } : {}),
            })
            .catch(() => undefined);
        },
      },
    },
  ],
});
