import { LEDGER_MCP_URL } from "@avazal/ledger/api/endpoints";
import { defineMcpClientConnection } from "eve/connections";
import { ledgerAuth } from "../lib/ledger-auth";

export default defineMcpClientConnection({
  url: process.env.LEDGER_MCP_URL ?? LEDGER_MCP_URL,
  description:
    "The organisation's Ledger: people, decisions, commitments, inbox and history, as the person asking.",
  auth: ledgerAuth(process.env.LEDGER_AGENT_TOKEN ?? ""),
});
