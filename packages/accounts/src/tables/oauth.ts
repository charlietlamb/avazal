import {
  boolean,
  index,
  jsonb,
  type PgTableFn,
  text,
} from "drizzle-orm/pg-core";
import { instant } from "./columns";
import { session } from "./sessions";
import { user } from "./users";

export const oauthTables = <Schema extends string | undefined>(
  table: PgTableFn<Schema>
) => {
  const oauthClient = table(
    "oauth_client",
    {
      id: text("id").primaryKey(),
      clientId: text("client_id").notNull().unique(),
      clientSecret: text("client_secret"),
      disabled: boolean("disabled").default(false),
      skipConsent: boolean("skip_consent"),
      enableEndSession: boolean("enable_end_session"),
      subjectType: text("subject_type"),
      scopes: text("scopes").array(),
      userId: text("user_id").references(() => user.id, {
        onDelete: "cascade",
      }),
      createdAt: instant("created_at"),
      updatedAt: instant("updated_at"),
      name: text("name"),
      uri: text("uri"),
      icon: text("icon"),
      contacts: text("contacts").array(),
      tos: text("tos"),
      policy: text("policy"),
      softwareId: text("software_id"),
      softwareVersion: text("software_version"),
      softwareStatement: text("software_statement"),
      redirectUris: text("redirect_uris").array().notNull(),
      postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
      tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
      grantTypes: text("grant_types").array(),
      responseTypes: text("response_types").array(),
      public: boolean("public"),
      type: text("type"),
      requirePKCE: boolean("require_pkce"),
      referenceId: text("reference_id"),
      metadata: jsonb("metadata"),
    },
    (columns) => [index("oauth_client_user_id_idx").on(columns.userId)]
  );

  const oauthRefreshToken = table(
    "oauth_refresh_token",
    {
      id: text("id").primaryKey(),
      token: text("token").notNull().unique(),
      clientId: text("client_id")
        .notNull()
        .references(() => oauthClient.clientId, { onDelete: "cascade" }),
      sessionId: text("session_id").references(() => session.id, {
        onDelete: "set null",
      }),
      userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
      referenceId: text("reference_id"),
      expiresAt: instant("expires_at"),
      createdAt: instant("created_at"),
      revoked: instant("revoked"),
      authTime: instant("auth_time"),
      scopes: text("scopes").array().notNull(),
    },
    (columns) => [
      index("oauth_refresh_token_client_user_idx").on(
        columns.clientId,
        columns.userId
      ),
      index("oauth_refresh_token_session_id_idx").on(columns.sessionId),
    ]
  );

  const oauthAccessToken = table(
    "oauth_access_token",
    {
      id: text("id").primaryKey(),
      token: text("token").unique(),
      clientId: text("client_id")
        .notNull()
        .references(() => oauthClient.clientId, { onDelete: "cascade" }),
      sessionId: text("session_id").references(() => session.id, {
        onDelete: "set null",
      }),
      userId: text("user_id").references(() => user.id, {
        onDelete: "cascade",
      }),
      referenceId: text("reference_id"),
      refreshId: text("refresh_id").references(() => oauthRefreshToken.id, {
        onDelete: "cascade",
      }),
      expiresAt: instant("expires_at"),
      createdAt: instant("created_at"),
      scopes: text("scopes").array().notNull(),
    },
    (columns) => [
      index("oauth_access_token_client_user_idx").on(
        columns.clientId,
        columns.userId
      ),
      index("oauth_access_token_session_id_idx").on(columns.sessionId),
      index("oauth_access_token_refresh_id_idx").on(columns.refreshId),
    ]
  );

  const oauthConsent = table(
    "oauth_consent",
    {
      id: text("id").primaryKey(),
      clientId: text("client_id")
        .notNull()
        .references(() => oauthClient.clientId, { onDelete: "cascade" }),
      userId: text("user_id").references(() => user.id, {
        onDelete: "cascade",
      }),
      referenceId: text("reference_id"),
      scopes: text("scopes").array().notNull(),
      createdAt: instant("created_at"),
      updatedAt: instant("updated_at"),
    },
    (columns) => [
      index("oauth_consent_user_reference_idx").on(
        columns.userId,
        columns.referenceId
      ),
      index("oauth_consent_client_id_idx").on(columns.clientId),
    ]
  );

  return { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken };
};
