import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AgentIdentity } from "@avazal/schema/agents/identity";
import {
  clientDraft,
  IdentityPick,
  pickIdentity,
} from "@avazal/schema/agents/pick-identity";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import type { IdentityClient } from "./identity-client";
import { admits, clientOf } from "./local-mcp-guard";
import type { LocalMcpStore } from "./local-mcp-store";

const FORWARDED = [
  "accept",
  "content-type",
  "last-event-id",
  "mcp-protocol-version",
  "mcp-session-id",
];
const RETURNED = ["content-type", "mcp-session-id"];
const HANDLE_PATH = new RegExp(`^${MCP_PATH}/([a-z0-9-]+)/?$`);

export interface Choice {
  readonly identity: AgentIdentity;
  readonly remember: boolean;
}

export interface LocalMcpOptions {
  readonly apiUrl: string;
  readonly ask: (
    client: string,
    identities: readonly AgentIdentity[]
  ) => Promise<Choice | null>;
  readonly identities: IdentityClient;
  readonly port: number;
  readonly store: LocalMcpStore;
}

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
};

const refuse = (response: ServerResponse, status: number, message: string) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: message }));
};

export const makeLocalMcp = (options: LocalMcpOptions) => {
  const chosen = new Map<string, Promise<AgentIdentity | null>>();
  let server: Server | null = null;

  const decide = async (client: string, handle: string | undefined) => {
    const identities = await options.identities.list();
    const named = identities.find(
      (identity) => identity.enabled && identity.handle === handle
    );
    if (named !== undefined) {
      return named;
    }
    const pick = pickIdentity(
      client,
      identities,
      options.store.rememberedFor(client)
    );
    const choice = await IdentityPick.$match(pick, {
      Use: ({ identity }) =>
        Promise.resolve<Choice>({ identity, remember: true }),
      Create: ({ name, handle: fresh }) =>
        options.identities
          .create(clientDraft(name, fresh))
          .then((identity): Choice => ({ identity, remember: true })),
      Ask: ({ identities: choices }) => options.ask(client, choices),
    });
    if (choice === null) {
      return null;
    }
    if (choice.remember) {
      await options.store.remember(client, choice.identity.id);
    }
    return choice.identity;
  };

  const identityFor = (client: string, handle: string | undefined) => {
    const slot = `${client}:${handle ?? ""}`;
    const known = chosen.get(slot);
    if (known !== undefined) {
      return known;
    }
    const pending = decide(client, handle).catch((error: unknown) => {
      chosen.delete(slot);
      throw error;
    });
    chosen.set(slot, pending);
    return pending;
  };

  const keyFor = async (identity: AgentIdentity) => {
    const stored = options.store.keyFor(identity.id);
    if (stored !== undefined) {
      return stored.secret;
    }
    const minted = await options.identities.mintKey(identity);
    await options.store.saveKey(identity.id, minted);
    return minted.secret;
  };

  const forget = async (client: string) => {
    for (const slot of chosen.keys()) {
      if (slot.startsWith(`${client}:`)) {
        chosen.delete(slot);
      }
    }
    await options.store.forget(client);
  };

  const disconnect = async (client: string) => {
    const identityId = options.store.rememberedFor(client);
    await forget(client);
    const key =
      identityId === undefined ? undefined : options.store.keyFor(identityId);
    if (identityId === undefined || key === undefined) {
      return;
    }
    await options.identities
      .revokeKey(key.id)
      .catch((error: unknown) =>
        console.error(`local mcp key not revoked: ${String(error)}`)
      );
    await options.store.forgetKey(identityId);
  };

  const forward = (request: IncomingMessage, body: Buffer, secret: string) =>
    fetch(new URL(MCP_PATH, options.apiUrl), {
      method: request.method,
      headers: {
        ...Object.fromEntries(
          FORWARDED.flatMap((name) => {
            const value = request.headers[name];
            return typeof value === "string" ? [[name, value]] : [];
          })
        ),
        authorization: `Bearer ${secret}`,
      },
      body: body.length === 0 ? undefined : new Uint8Array(body),
    });

  const relay = async (
    request: IncomingMessage,
    response: ServerResponse,
    identity: AgentIdentity
  ) => {
    const body = await readBody(request);
    let upstream = await forward(request, body, await keyFor(identity));
    if (upstream.status === 401) {
      await options.store.forgetKey(identity.id);
      upstream = await forward(request, body, await keyFor(identity));
    }
    response.writeHead(
      upstream.status,
      Object.fromEntries(
        RETURNED.flatMap((name) => {
          const value = upstream.headers.get(name);
          return value === null ? [] : [[name, value]];
        })
      )
    );
    const reader = upstream.body?.getReader();
    for (
      let read = await reader?.read();
      read !== undefined && !read.done;
      read = await reader?.read()
    ) {
      response.write(read.value);
    }
    response.end();
  };

  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const { host, origin } = request.headers;
    if (!admits({ host, origin }, options.port)) {
      refuse(response, 403, "Only local programs can use this server.");
      return;
    }
    const path = new URL(request.url ?? MCP_PATH, "http://local").pathname;
    const handleOf = HANDLE_PATH.exec(path)?.[1];
    if (path !== MCP_PATH && handleOf === undefined) {
      refuse(response, 404, `Use ${MCP_PATH} or ${MCP_PATH}/<handle>.`);
      return;
    }
    const client = clientOf(request.headers["user-agent"]);
    const identity = await identityFor(client, handleOf);
    if (identity === null) {
      refuse(response, 403, "No identity was chosen for this client.");
      return;
    }
    await relay(request, response, identity);
  };

  const start = () =>
    new Promise<void>((done, failed) => {
      if (server !== null) {
        done();
        return;
      }
      const listening = createServer((request, response) => {
        handle(request, response).catch((error: unknown) => {
          console.error(`local mcp request failed: ${String(error)}`);
          if (!response.headersSent) {
            refuse(response, 502, "Avazal could not be reached.");
          }
        });
      });
      listening.once("error", failed);
      listening.listen(options.port, "127.0.0.1", () => {
        server = listening;
        done();
      });
    });

  const stop = () =>
    new Promise<void>((done) => {
      chosen.clear();
      if (server === null) {
        done();
        return;
      }
      server.close(() => done());
      server = null;
    });

  const signedOut = async () => {
    await stop();
    await options.store.forgetKeys();
  };

  return {
    start,
    stop,
    forget,
    disconnect,
    signedOut,
    running: () => server !== null,
  };
};

export type LocalMcp = ReturnType<typeof makeLocalMcp>;
