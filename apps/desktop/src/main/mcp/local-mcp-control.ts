import type {
  LocalMcpChange,
  LocalMcpStatus,
} from "@avazal/schema/desktop/desktop";
import type { LocalMcp } from "./local-mcp";
import type { LocalMcpStore } from "./local-mcp-store";

export const makeLocalMcpControl =
  (mcp: LocalMcp, store: LocalMcpStore, port: number) =>
  async (change: LocalMcpChange): Promise<LocalMcpStatus> => {
    if (change.forget !== undefined) {
      await store.forget(change.forget);
      await mcp.stop();
    }
    await mcp
      .start()
      .catch((error: unknown) =>
        console.error(`local mcp did not start: ${String(error)}`)
      );
    return {
      running: mcp.running(),
      url: `http://127.0.0.1:${port}/mcp`,
      clients: store.clients(),
    };
  };
