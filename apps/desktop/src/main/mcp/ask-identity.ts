import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { type BrowserWindow, dialog } from "electron";
import type { Choice } from "./local-mcp";

const CLIENT_LABELS: Record<string, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
};

export const askIdentity =
  (parent: () => BrowserWindow | null) =>
  async (
    client: string,
    identities: readonly AgentIdentity[]
  ): Promise<Choice | null> => {
    const label = CLIENT_LABELS[client] ?? client;
    const options = {
      type: "question" as const,
      message: `${label} wants to post in Avazal`,
      detail: "Post as…",
      buttons: [...identities.map((identity) => identity.name), "Cancel"],
      cancelId: identities.length,
      checkboxLabel: "Remember for this app",
      checkboxChecked: true,
    };
    const window = parent();
    const { response, checkboxChecked } = await (window === null
      ? dialog.showMessageBox(options)
      : dialog.showMessageBox(window, options));
    const identity = identities[response];
    return identity === undefined
      ? null
      : { identity, remember: checkboxChecked };
  };
