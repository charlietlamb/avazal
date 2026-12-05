import {
  ChatConversations,
  ChatMembers,
  ChatMessages,
  ChatOrgs,
  ChatWorkspaces,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMessage,
  chatOrg,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";

class ExportRefused extends Schema.TaggedError<ExportRefused>()(
  "ExportRefused",
  { reason: Schema.String }
) {}

export interface ExportWindow {
  readonly channels: readonly string[];
  readonly org: string;
  readonly since: Date;
  readonly until: Date;
}

const RoleAccess = Schema.Struct({
  replica: Schema.Boolean,
  superuser: Schema.Boolean,
  writable: Schema.Boolean,
});

const query = <A>(run: () => Promise<A>) => Effect.promise(run);

export const refuseWritableRole = Effect.gen(function* () {
  const db = yield* Database;
  const { rows } = yield* query(() =>
    db.execute(sql`
      select
        pg_is_in_recovery() as replica,
        r.rolsuper as superuser,
        exists (
          select 1 from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
          where n.nspname not in ('pg_catalog', 'information_schema')
            and c.relkind in ('r', 'p')
            and has_table_privilege(c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
        ) as writable
      from pg_roles r where r.rolname = current_user`)
  );
  const access = yield* Schema.decodeUnknown(RoleAccess)(rows[0]).pipe(
    Effect.orDie
  );
  const readOnly = access.replica || !(access.superuser || access.writable);
  if (!readOnly) {
    return yield* new ExportRefused({
      reason:
        "DATABASE_URL can write. Use a read replica or a role with SELECT only.",
    });
  }
}).pipe(Effect.withSpan("autumnExport.refuseWritableRole"));

export const readSlack = ({ channels, org, since, until }: ExportWindow) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const workspaces = yield* sealed.open(
      ChatWorkspaces,
      yield* query(() =>
        db
          .select()
          .from(chatWorkspace)
          .where(eq(chatWorkspace.organizationId, org))
      )
    );
    const workspaceIds = workspaces.map(({ id }) => id);
    if (workspaceIds.length === 0) {
      return yield* new ExportRefused({ reason: `no Slack data for ${org}` });
    }
    const conversations = (yield* sealed.open(
      ChatConversations,
      yield* query(() =>
        db
          .select()
          .from(chatConversation)
          .where(
            and(
              inArray(chatConversation.workspaceId, workspaceIds),
              inArray(chatConversation.kind, ["channel", "private"])
            )
          )
      )
    )).filter(
      ({ externalId, name }) =>
        channels.includes(externalId) ||
        (name !== null && channels.includes(name))
    );
    const found = new Set(
      conversations.flatMap(({ externalId, name }) => [externalId, name ?? ""])
    );
    const missing = channels.filter((channel) => !found.has(channel));
    if (missing.length > 0) {
      return yield* new ExportRefused({
        reason: `channels not found: ${missing.join(", ")}`,
      });
    }
    const messages = yield* sealed.open(
      ChatMessages,
      yield* query(() =>
        db
          .select()
          .from(chatMessage)
          .where(
            and(
              inArray(
                chatMessage.conversationId,
                conversations.map(({ id }) => id)
              ),
              inArray(chatMessage.kind, ["message", "me", "app"]),
              gte(chatMessage.sentAt, since),
              lt(chatMessage.sentAt, until),
              isNull(chatMessage.deletedAt)
            )
          )
          .orderBy(asc(chatMessage.sentAt))
      )
    );
    const members = yield* sealed.open(
      ChatMembers,
      yield* query(() =>
        db
          .select()
          .from(chatMember)
          .where(inArray(chatMember.workspaceId, workspaceIds))
      )
    );
    const orgs = yield* sealed.open(
      ChatOrgs,
      yield* query(() =>
        db
          .select()
          .from(chatOrg)
          .where(inArray(chatOrg.workspaceId, workspaceIds))
      )
    );
    return {
      conversations,
      messages,
      people: members.map(({ externalId, name, displayName }) => ({
        id: externalId,
        names: [name, displayName],
      })),
      companies: [...workspaces, ...orgs].flatMap(({ name, domain }) => [
        name,
        domain,
      ]),
    };
  }).pipe(
    Effect.withSpan("autumnExport.readSlack"),
    Effect.annotateLogs({ org })
  );
