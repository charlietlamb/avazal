import { account } from "@avazal/accounts/tables/accounts";
import { invitation } from "@avazal/accounts/tables/invitations";
import { member } from "@avazal/accounts/tables/members";
import { oauthTables } from "@avazal/accounts/tables/oauth";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { verification } from "@avazal/accounts/tables/verifications";
import { makeDatabase } from "@avazal/db-client/make-database";
import {
  migrationsFolder,
  migrationsTable,
} from "@avazal/ledger/db/migrations";
import { pushSchema } from "drizzle-kit/api";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pgTable } from "drizzle-orm/pg-core";
import { Context, Effect, Layer } from "effect";
import { authSchema } from "../../src/auth/auth-database";

const publicTables = {
  account,
  invitation,
  member,
  organization,
  session,
  user,
  verification,
  ...oauthTables(pgTable),
};

const makeAdmin = makeDatabase(authSchema);

export class Admin extends Context.Tag("@avazal/ledger-api/tests/Admin")<
  Admin,
  Effect.Effect.Success<typeof makeAdmin>
>() {}

export const AuthTables = Layer.effectDiscard(
  Effect.flatMap(Admin, (db) =>
    Effect.promise(async () => {
      const workspace = await pushSchema(
        publicTables,
        drizzle({ client: db.$client })
      );
      await workspace.apply();
      await migrate(db, { migrationsFolder, ...migrationsTable });
    })
  )
).pipe(Layer.provideMerge(Layer.scoped(Admin, makeAdmin)));
