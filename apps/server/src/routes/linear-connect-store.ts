import type { Database } from "@avazal/db/client";
import { linearConnectIntent } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { and, eq, gt } from "drizzle-orm";
import type { ConnectionActor } from "./connection-actor";

const query = tracedQuery("LinearConnectIntent");

export const linearConnectStore = (db: typeof Database.Service) => ({
  begin: (actor: ConnectionActor, expiresAt: Date) =>
    query("begin")(async () => {
      const [intent] = await db
        .insert(linearConnectIntent)
        .values({ ...actor, expiresAt })
        .returning({ id: linearConnectIntent.id });
      return intent?.id;
    }),
  consume: (actor: ConnectionActor, state: string, now: Date) =>
    query("consume")(async () => {
      const consumed = await db
        .delete(linearConnectIntent)
        .where(
          and(
            eq(linearConnectIntent.id, state),
            eq(linearConnectIntent.organizationId, actor.organizationId),
            eq(linearConnectIntent.userId, actor.userId),
            eq(linearConnectIntent.sessionId, actor.sessionId),
            gt(linearConnectIntent.expiresAt, now)
          )
        )
        .returning({ id: linearConnectIntent.id });
      return consumed.length > 0;
    }),
});
