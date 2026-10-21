import { homedir } from "node:os";
import { join } from "node:path";
import type { Subprocess } from "bun";

const PAPER_FILE_ID = "01M3ERGETE3X0NWW7MQ2BKS5Y1";

interface RpcResponse {
  readonly error?: { readonly message: string };
  readonly id?: number;
  readonly result?: { readonly content?: readonly { readonly text: string }[] };
}

interface Pending {
  readonly reject: (error: Error) => void;
  readonly resolve: (value: unknown) => void;
}

interface PaperNodeInfo {
  readonly artboardId: string;
  readonly childIds: readonly string[];
  readonly component: string;
  readonly height: number | null;
  readonly id: string;
  readonly isVisible: boolean;
  readonly name: string;
  readonly parentId: string | null;
  readonly textContent: string | null;
  readonly width: number | null;
  readonly worldX: number | null;
  readonly worldY: number | null;
}

export type PaperStyles = Readonly<Record<string, string>>;

export interface PaperClient {
  readonly call: <T>(name: string, args: Record<string, unknown>) => Promise<T>;
  readonly close: () => void;
  readonly nodeInfo: (nodeId: string) => Promise<PaperNodeInfo>;
  readonly styles: (
    nodeIds: readonly string[]
  ) => Promise<Readonly<Record<string, PaperStyles>>>;
}

const parseToolText = (response: RpcResponse): unknown => {
  const content = response.result?.content ?? [];
  const body = content.at(-1)?.text ?? "null";
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
};

export const openPaper = async (): Promise<PaperClient> => {
  const proc: Subprocess<"pipe", "pipe", "inherit"> = Bun.spawn(
    [join(homedir(), ".paper/bin/paper"), "mcp"],
    { stdin: "pipe", stdout: "pipe", stderr: "inherit" }
  );
  const pending = new Map<number, Pending>();
  let nextId = 1;
  let buffer = "";

  const settle = (line: string): void => {
    if (line.length === 0) {
      return;
    }
    const message = JSON.parse(line) as RpcResponse;
    const waiter =
      message.id === undefined ? undefined : pending.get(message.id);
    if (waiter === undefined || message.id === undefined) {
      return;
    }
    pending.delete(message.id);
    if (message.error) {
      waiter.reject(new Error(message.error.message));
    } else {
      waiter.resolve(message);
    }
  };

  const pump = async (): Promise<void> => {
    const decoder = new TextDecoder();
    const reader = proc.stdout.getReader();
    for (
      let chunk = await reader.read();
      !chunk.done;
      chunk = await reader.read()
    ) {
      buffer += decoder.decode(chunk.value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        settle(buffer.slice(0, newline).trim());
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
  };
  pump().catch((error: unknown) => {
    for (const waiter of pending.values()) {
      waiter.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });

  const send = (payload: Record<string, unknown>): void => {
    proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...payload })}\n`);
    proc.stdin.flush();
  };

  const request = (
    method: string,
    params: Record<string, unknown>
  ): Promise<RpcResponse> => {
    const id = nextId++;
    return new Promise<RpcResponse>((resolve, reject) => {
      pending.set(id, {
        resolve: (value: unknown) => resolve(value as RpcResponse),
        reject,
      });
      send({ id, method, params });
    });
  };

  await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "avazal-design-parity", version: "1" },
  });
  send({ method: "notifications/initialized" });

  const call = async <T>(
    name: string,
    args: Record<string, unknown>
  ): Promise<T> => {
    const response = await request("tools/call", {
      name,
      arguments: { fileId: PAPER_FILE_ID, ...args },
    });
    return parseToolText(response) as T;
  };

  return {
    call,
    nodeInfo: (nodeId: string) =>
      call<PaperNodeInfo>("get_node_info", { nodeId }),
    styles: async (nodeIds: readonly string[]) => {
      const result = await call<{ styles: Record<string, PaperStyles> }>(
        "get_computed_styles",
        { nodeIds }
      );
      return result.styles;
    },
    close: () => {
      proc.stdin.end();
      proc.kill();
    },
  };
};
