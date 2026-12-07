import { heldScopes } from "@avazal/ledger/api/caller";
import { Effect } from "effect";
import { client, MCP, type Send, workspaceSession } from "./harness";
import { addSource, appendEvents, call, mcp } from "./ledger-calls";

export const SEAN = "slack:user:T1:U1";
const ZOE = "slack:user:T1:U2";

export const seeded = (email: string) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(email);
    yield* addSource(session.orgId);
    yield* appendEvents(
      session,
      [
        [SEAN, "Seán O'Brien"],
        [ZOE, "Zoë Ádám"],
      ].map(([actor, actorName], index) => ({
        type: "slack.message.posted",
        subject: `slack:T1:C1:${index}.0`,
        title: "hello",
        actor,
        data: { actorName },
        refs: [],
      }))
    );
    const created = yield* call(
      send,
      "keys.create",
      { name: "edges", scopes: heldScopes("owner") },
      session
    );
    const key = created.body.secret as string;
    return {
      send,
      session,
      key,
      rpc: (method: string, params: object) => mcp(send, key, method, params),
    };
  });

export const posted = (send: Send, key: string, body: string) =>
  send(MCP, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${key}`,
    },
    body,
  });
