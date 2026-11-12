import type { Readable, Writable } from "node:stream";
import { localMcpUrl } from "@avazal/schema/desktop/local-mcp";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  isJSONRPCRequest,
  type JSONRPCMessage,
} from "@modelcontextprotocol/sdk/types.js";
import { Effect } from "effect";

const CLOSED =
  "Avazal isn't running. Open the Avazal desktop app and try again.";
const CLOSED_CODE = -32_000;

interface Relay {
  readonly client: string;
  readonly input?: Readable;
  readonly output?: Writable;
  readonly url: URL;
}

export const relay = ({ url, client, input, output }: Relay) =>
  new Promise<void>((done) => {
    const stdio = new StdioServerTransport(input, output);
    let upstream: Promise<StreamableHTTPClientTransport> | null = null;
    const connect = () => {
      upstream ??= (async () => {
        const http = new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { "user-agent": `${client}/avazal-cli` } },
        });
        http.onmessage = (message) => {
          stdio.send(message);
        };
        http.onclose = () => {
          upstream = null;
        };
        await http.start();
        return http;
      })();
      return upstream;
    };
    const refuse = (message: JSONRPCMessage) => {
      upstream = null;
      if (isJSONRPCRequest(message)) {
        stdio.send({
          jsonrpc: "2.0",
          id: message.id,
          error: { code: CLOSED_CODE, message: CLOSED },
        });
      }
    };
    stdio.onmessage = (message) => {
      connect()
        .then((http) => http.send(message))
        .catch(() => refuse(message));
    };
    stdio.onclose = () => {
      upstream?.then((http) => http.close()).catch(() => undefined);
      done();
    };
    (input ?? process.stdin).once("end", () => stdio.close());
    stdio.start();
  });

export const mcpBridge = (client: string, handle: string | undefined) =>
  Effect.promise(() =>
    relay({ url: new URL(localMcpUrl(handle)), client })
  ).pipe(Effect.withSpan("cli.mcp", { attributes: { client } }));
