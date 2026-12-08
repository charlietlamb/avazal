import { signSlackAgentToken } from "@avazal/ledger/api/slack-agent-token";
import type { AuthorizationDefinition, ConnectionPrincipal } from "eve/connections";

const SLACK_PRINCIPAL = /^slack:(T[A-Z0-9]+):(U[A-Z0-9]+)$/;

export const slackAskerOf = (principal: ConnectionPrincipal) => {
  const [, teamId, userId] =
    (principal.type === "user" && SLACK_PRINCIPAL.exec(principal.id)) || [];
  if (teamId === undefined || userId === undefined) {
    throw new Error("Only a Slack user can ask the Ledger.");
  }
  return { teamId, userId };
};

export const ledgerAuth = (secret: string): AuthorizationDefinition => ({
  principalType: "user",
  getToken: ({ principal }) =>
    Promise.resolve({
      token: signSlackAgentToken(secret, slackAskerOf(principal), Date.now()),
    }),
});
