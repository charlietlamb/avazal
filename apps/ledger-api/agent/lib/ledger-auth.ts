import { agentHost } from "@avazal/ledger/agent/agent-host";
import type { AuthorizationDefinition } from "eve/connections";

const SLACK_PRINCIPAL = /^slack:([A-Z0-9]+):([A-Z0-9]+)$/;

export const slackAskerOf = (principal: {
  readonly id?: string;
  readonly type: string;
}) => {
  const [, teamId, userId] =
    (principal.type === "user" && SLACK_PRINCIPAL.exec(principal.id ?? "")) ||
    [];
  if (teamId === undefined || userId === undefined) {
    throw new Error("Only a Slack user can ask the Ledger.");
  }
  return { teamId, userId };
};

export const ledgerAuth: AuthorizationDefinition = {
  principalType: "user",
  getToken: async ({ principal }) => {
    const { teamId, userId } = slackAskerOf(principal);
    return { token: await agentHost().askerToken(teamId, userId) };
  },
};
