import { OrganizationId } from "@avazal/ledger/schema/ids";
import { AppendRequest } from "@avazal/ledger/store/append-request";
import { EventStore } from "@avazal/ledger/store/event-store";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Admin } from "./auth-tables";

const SOURCE = "src_mcp_smoke";
export const MCP_SUBJECT = "pr:acme/app:1";

export const seedMcpEvent = (orgId: string) =>
  Effect.gen(function* () {
    const admin = yield* Admin;
    yield* Effect.promise(() =>
      admin.execute(
        sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values (${orgId}, ${SOURCE}, 'generic', ${SOURCE}, 'test', now(), now())`
      )
    );
    const request = yield* Schema.decodeUnknown(AppendRequest)({
      sourceId: SOURCE,
      mode: "live",
      items: [
        {
          refTier: "asserted",
          basis: "writer",
          event: {
            type: "note.added",
            subject: MCP_SUBJECT,
            title: "Synthetic Ledger MCP receipt",
            text: "Synthetic event detail",
          },
        },
      ],
    });
    const store = yield* EventStore;
    const [written] = yield* store.append(OrganizationId.make(orgId), request);
    if (written === undefined || written._tag === "rejected") {
      return yield* Effect.die(
        "Expected a stored event for the MCP smoke test"
      );
    }
    return written.event.id;
  });

export const hideMcpEvent = (orgId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(() =>
      admin.execute(
        sql`update ledger.sources set enabled = false where org_id = ${orgId} and id = ${SOURCE}`
      )
    )
  );
