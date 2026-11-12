import type {
  LocalMcpChange,
  LocalMcpStatus,
} from "@avazal/schema/desktop/desktop";
import { type CliCommand, mcpArgs } from "@avazal/schema/desktop/local-mcp";
import type { AgentConfigs } from "./agent-configs";
import type { LocalMcp } from "./local-mcp";
import type { LocalMcpStore } from "./local-mcp-store";

export const makeLocalMcpControl =
  (
    mcp: LocalMcp,
    store: LocalMcpStore,
    agents: AgentConfigs,
    cli: CliCommand
  ) =>
  async (change: LocalMcpChange): Promise<LocalMcpStatus> => {
    if (change.forget !== undefined) {
      await mcp.forget(change.forget);
    }
    if (change.set !== undefined) {
      await agents.set(change.set);
      if (!change.set.added) {
        await mcp.disconnect(change.set.agent);
      }
    }
    await mcp
      .start()
      .catch((error: unknown) =>
        console.error(`local mcp did not start: ${String(error)}`)
      );
    return {
      running: mcp.running(),
      cli: { command: cli.command, args: [...cli.args, ...mcpArgs()] },
      agents: await agents.status(),
      clients: store.clients(),
    };
  };
