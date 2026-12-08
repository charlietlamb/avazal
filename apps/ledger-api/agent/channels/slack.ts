import { agentHost } from "@avazal/ledger/agent/agent-host";
import { slackChannel } from "eve/channels/slack";

export default slackChannel({
  api: {
    apiBaseUrl: `${process.env.LEDGER_SLACK_API_URL ?? "https://slack.com/api"}/`,
  },
  credentials: {
    botToken: ({ teamId }) => agentHost().botToken(teamId),
    webhookVerifier: (request) => agentHost().verify(request),
  },
  onMessageEdited: () => null,
});
