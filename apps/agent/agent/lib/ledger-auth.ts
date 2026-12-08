import { signSlackAgentToken } from "@avazal/ledger/api/slack-agent-token";
import type {
  AuthorizationDefinition,
  ConnectionPrincipal,
} from "eve/connections";

const SLACK_PRINCIPAL = /^slack:([A-Z0-9]+):([A-Z0-9]+)$/;

export const ledgerToken = (
  secret: string | undefined,
  principal: ConnectionPrincipal,
  nowMillis: number
) => {
  if (!secret) {
    throw new Error("LEDGER_AGENT_TOKEN is not set.");
  }
  const [, teamId, userId] =
    (principal.type === "user" && SLACK_PRINCIPAL.exec(principal.id)) || [];
  if (teamId === undefined || userId === undefined) {
    throw new Error("Only a Slack user can ask the Ledger.");
  }
  return signSlackAgentToken(secret, { teamId, userId }, nowMillis);
};

export const ledgerAuth = (
  secret: string | undefined
): AuthorizationDefinition => ({
  principalType: "user",
  getToken: ({ principal }) =>
    Promise.resolve({ token: ledgerToken(secret, principal, Date.now()) }),
});
