import {
  index,
  type PgTableFn,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { instant } from "./columns";
import { user } from "./users";

const accountColumns = () => ({
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: instant("access_token_expires_at"),
  refreshTokenExpiresAt: instant("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});

export const accountTable = <Schema extends string | undefined>(
  table: PgTableFn<Schema>,
  name: string
) =>
  table(name, accountColumns(), (columns) => [
    index(`${name}_user_id_idx`).on(columns.userId),
  ]);

export const account = pgTable(
  "account",
  {
    ...accountColumns(),
    gmailCredentialVersion: uuid("gmail_credential_version"),
    gmailGrantGeneration: uuid("gmail_grant_generation"),
  },
  (columns) => [index("account_user_id_idx").on(columns.userId)]
);
