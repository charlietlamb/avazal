import type { Database } from "@avazal/db/client";
import { connectIntent } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { and, eq, gt } from "drizzle-orm";
import type { ConnectionActor } from "./connection-actor";

const query = tracedQuery("LinearConnectIntent");

export const linearConnectStore = (db: typeof Database.Service) => ({
  begin: (actor: ConnectionActor, expiresAt: Date) =>
    query("begin")(async () => {
      const [intent] = await db
        .insert(connectIntent)
        .values({ ...actor, provider: "linear", expiresAt })
        .returning({ id: connectIntent.id });
      return intent?.id;
    }),
  consume: (actor: ConnectionActor, state: string, now: Date) =>
    query("consume")(async () => {
      const consumed = await db
        .delete(connectIntent)
        .where(
          and(
            eq(connectIntent.id, state),
            eq(connectIntent.provider, "linear"),
            eq(connectIntent.organizationId, actor.organizationId),
            eq(connectIntent.userId, actor.userId),
            eq(connectIntent.sessionId, actor.sessionId),
            gt(connectIntent.expiresAt, now)
          )
        )
        .returning({ id: connectIntent.id });
      return consumed.length > 0;
    }),
});
