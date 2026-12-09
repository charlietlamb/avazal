import { AGENT_MCP_URL } from "@avazal/ledger/agent/agent-host";
import { defineMcpClientConnection } from "eve/connections";
import { ledgerAuth } from "../lib/ledger-auth";

export default defineMcpClientConnection({
  url: AGENT_MCP_URL,
  description:
    "The organisation's Ledger: people, decisions, commitments, inbox and history, as the person asking.",
  auth: ledgerAuth,
});
