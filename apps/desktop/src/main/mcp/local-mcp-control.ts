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
    if (change.enabled !== undefined) {
      await store.setEnabled(change.enabled);
    }
    if (store.enabled()) {
      await mcp.start();
    } else {
      await mcp.signedOut();
    }
    return {
      enabled: store.enabled(),
      running: mcp.running(),
      url: `http://127.0.0.1:${port}/mcp`,
      clients: store.clients(),
    };
  };
