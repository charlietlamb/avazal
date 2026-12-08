import { Database } from "@avazal/db/client";
import { agentIdentity } from "@avazal/db/schema";
import {
  type AgentIdentityId,
  IdentityAudience,
} from "@avazal/schema/agents/identity";
import { RoutableIdentity } from "@avazal/schema/agents/route";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";

const decodeAudience = Schema.decodeUnknownOption(IdentityAudience);

export class IdentityDirectory extends Context.Tag(
  "@avazal/chat/IdentityDirectory"
)<
  IdentityDirectory,
  {
    readonly routable: (
      organizationId: string
    ) => Effect.Effect<readonly RoutableIdentity[]>;
  }
>() {}

export const IdentityDirectoryLive = Layer.effect(
  IdentityDirectory,
  Effect.map(Database, (db) =>
    IdentityDirectory.of({
      routable: Effect.fn("IdentityDirectory.routable")(function* (
        organizationId: string
      ) {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              id: agentIdentity.id,
              name: agentIdentity.name,
              handle: agentIdentity.handle,
              audience: agentIdentity.audience,
              ownerUserId: agentIdentity.ownerUserId,
            })
            .from(agentIdentity)
            .where(
              and(
                eq(agentIdentity.organizationId, organizationId),
                eq(agentIdentity.enabled, true)
              )
            )
        );
        return rows.map(
          (row): RoutableIdentity => ({
            id: row.id as AgentIdentityId,
            name: row.name,
            handle: row.handle,
            ownerUserId: RoutableIdentity.fields.ownerUserId.make(
              row.ownerUserId
            ),
            audience: Option.getOrElse(
              decodeAudience(row.audience),
              () => "owner" as const
            ),
          })
        );
      }),
    })
  )
);
