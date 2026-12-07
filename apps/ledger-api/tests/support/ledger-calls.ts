import { BUDGET_HEADER, BUDGET_TOKENS } from "@avazal/ledger/api/budget";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { AppendRequest } from "@avazal/ledger/store/append-request";
import { EventStore } from "@avazal/ledger/store/event-store";
import { Viewer } from "@avazal/ledger/store/viewer";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Admin } from "./auth-tables";
import { json, MCP, type Send } from "./harness";

const SOURCE = "src_api";

export const call = (
  send: Send,
  name: string,
  body: object,
  auth: {
    readonly cookie?: string;
    readonly key?: string;
    readonly budget?: boolean;
  }
) =>
  send(
    `/v1/${name}`,
    json(body, {
      ...(auth.key ? { authorization: `Bearer ${auth.key}` } : {}),
      ...(auth.budget ? { [BUDGET_HEADER]: BUDGET_TOKENS } : {}),
    }),
    auth.cookie
  );

export const mcp = (send: Send, key: string, method: string, params: object) =>
  send(
    MCP,
    json(
      { jsonrpc: "2.0", id: 1, method, params },
      {
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${key}`,
      }
    )
  );

export const addSource = (orgId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(() =>
      admin.execute(
        sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values (${orgId}, ${SOURCE}, 'generic', ${SOURCE}, 'test', now(), now())`
      )
    )
  );

export const appendEvents = (
  { orgId, userId }: { readonly orgId: string; readonly userId: string },
  events: readonly object[]
) =>
  Effect.gen(function* () {
    const request = yield* Effect.orDie(
      Schema.decodeUnknown(AppendRequest)({
        sourceId: SOURCE,
        mode: "live",
        items: events.map((event) => ({
          refTier: "asserted",
          basis: "writer",
          event,
        })),
      })
    );
    const org = OrganizationId.make(orgId);
    const written = yield* Effect.flatMap(EventStore, (store) =>
      store.append(org, request)
    ).pipe(
      Effect.provideService(Viewer, { orgId: org, principal: userId }),
      Effect.orDie
    );
    return (
      written.flatMap((item) =>
        item._tag === "rejected" ? [] : [item.event.id]
      )[0] ?? ""
    );
  });
