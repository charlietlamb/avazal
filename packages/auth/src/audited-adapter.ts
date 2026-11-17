import { AsyncLocalStorage } from "node:async_hooks";
import { withAuditActor } from "@avazal/db/audit-actor";
import type { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import type { AuditActor } from "@avazal/schema/audit/audit-event";
import { getCurrentAuthContext } from "@better-auth/core/context";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";

type Factory = ReturnType<typeof drizzleAdapter>;
type Adapter = ReturnType<Factory>;
const actors = new AsyncLocalStorage<typeof AuditActor.Type>();

export const withAuthAuditActor = <A>(
  actor: typeof AuditActor.Type,
  use: () => A
): A => actors.run(actor, use);

const currentActor = async (): Promise<typeof AuditActor.Type> => {
  const actor = actors.getStore();
  if (actor !== undefined) {
    return actor;
  }
  const context = await getCurrentAuthContext().catch(() => undefined);
  const userId = context?.context.session?.user.id;
  return userId
    ? { _tag: "Member", userId }
    : { _tag: "System", source: "database" };
};

export const auditedAdapter =
  (db: typeof Database.Service): Factory =>
  (options) => {
    const base = drizzleAdapter(db, { provider: "pg", schema })(options);
    const mutate = async <A>(use: (adapter: Adapter) => Promise<A>) =>
      withAuditActor(db, await currentActor(), (transaction) =>
        use(drizzleAdapter(transaction, { provider: "pg", schema })(options))
      );

    const adapter: Adapter = {
      ...base,
      /* Keep Drizzle's transaction:false semantics without bypassing attribution. */
      transaction: (use) => use(adapter),
      create: (input) => mutate((adapter) => adapter.create(input)),
      update: (input) => mutate((adapter) => adapter.update(input)),
      updateMany: (input) => mutate((adapter) => adapter.updateMany(input)),
      delete: (input) => mutate((adapter) => adapter.delete(input)),
      deleteMany: (input) => mutate((adapter) => adapter.deleteMany(input)),
      consumeOne: (input) => mutate((adapter) => adapter.consumeOne(input)),
      incrementOne: (input) => mutate((adapter) => adapter.incrementOne(input)),
    };
    return adapter;
  };
