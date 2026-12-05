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
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import { and, asc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";

export class ExportRefused extends Schema.TaggedError<ExportRefused>()(
  "ExportRefused",
  { reason: Schema.String }
) {}

export interface ExportWindow {
  readonly channels: readonly string[];
  readonly org: string;
  readonly since: Date;
  readonly until: Date;
}

const CHANNEL_KINDS = ["channel", "private"];
const MEMBER_ID = /^[UW]/u;

const Access = Schema.Struct({
  replica: Schema.Boolean,
  superuser: Schema.Boolean,
  writable: Schema.Boolean,
  readOnlySession: Schema.String,
});

const query = <A>(run: () => Promise<A>) => Effect.promise(run);

export const refuseWritableSession = Effect.gen(function* () {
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
        ) as writable,
        current_setting('transaction_read_only') as "readOnlySession"
      from pg_roles r where r.rolname = current_user`)
  );
  const access = yield* Schema.decodeUnknown(Access)(rows[0]).pipe(
    Effect.mapError(
      () => new ExportRefused({ reason: "could not read role privileges" })
    )
  );
  if (access.readOnlySession !== "on") {
    return yield* new ExportRefused({
      reason:
        "the session is not read-only. Connect directly (not through a pooler) so default_transaction_read_only applies.",
    });
  }
  if (!access.replica && (access.superuser || access.writable)) {
    return yield* new ExportRefused({
      reason:
        "DATABASE_URL can write. Use a read replica or a role with SELECT only.",
    });
  }
}).pipe(Effect.withSpan("autumnExport.refuseWritableSession"));

const workspaceIdsOf = (org: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* query(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, org))
    );
    if (rows.length === 0) {
      return yield* new ExportRefused({
        reason: "no Slack data for that org id",
      });
    }
    return rows.map(({ id }) => id);
  });

const conversationsOf = (
  workspaceIds: readonly string[],
  ids?: readonly string[]
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    return yield* sealed.open(
      ChatConversations,
      yield* query(() =>
        db
          .select({
            id: chatConversation.id,
            workspaceId: chatConversation.workspaceId,
            externalId: chatConversation.externalId,
            kind: chatConversation.kind,
            shared: chatConversation.shared,
            name: chatConversation.name,
          })
          .from(chatConversation)
          .where(
            and(
              inArray(chatConversation.workspaceId, [...workspaceIds]),
              inArray(chatConversation.kind, CHANNEL_KINDS),
              ids === undefined
                ? undefined
                : inArray(chatConversation.externalId, [...ids])
            )
          )
      )
    );
  });

export const listChannels = (org: string) =>
  Effect.gen(function* () {
    const conversations = yield* conversationsOf(yield* workspaceIdsOf(org));
    return conversations
      .map(({ externalId, kind, name }) => ({ externalId, kind, name }))
      .toSorted((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  }).pipe(Effect.withSpan("autumnExport.listChannels"));

export const readSlack = ({ channels, org, since, until }: ExportWindow) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const workspaceIds = yield* workspaceIdsOf(org);
    const conversations = yield* conversationsOf(workspaceIds, channels);
    const found = new Set(conversations.map(({ externalId }) => externalId));
    const missing = channels.filter((channel) => !found.has(channel));
    if (missing.length > 0) {
      return yield* new ExportRefused({
        reason: `channels not found or not channel/private: ${missing.join(", ")}`,
      });
    }
    const messages = yield* sealed.open(
      ChatMessages,
      yield* query(() =>
        db
          .select({
            workspaceId: chatMessage.workspaceId,
            conversationId: chatMessage.conversationId,
            externalId: chatMessage.externalId,
            threadRootId: chatMessage.threadRootId,
            authorExternalId: chatMessage.authorExternalId,
            appExternalId: chatMessage.appExternalId,
            content: chatMessage.content,
          })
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
    const memberIds = [
      ...new Set(
        messages.flatMap(({ authorExternalId, content }) => [
          ...(authorExternalId === null ? [] : [authorExternalId]),
          ...mentionTargets(content).filter((id) => MEMBER_ID.test(id)),
        ])
      ),
    ];
    const members =
      memberIds.length === 0
        ? []
        : yield* sealed.open(
            ChatMembers,
            yield* query(() =>
              db
                .select({
                  workspaceId: chatMember.workspaceId,
                  externalId: chatMember.externalId,
                  kind: chatMember.kind,
                  name: chatMember.name,
                  displayName: chatMember.displayName,
                })
                .from(chatMember)
                .where(
                  and(
                    inArray(chatMember.workspaceId, workspaceIds),
                    inArray(chatMember.externalId, memberIds)
                  )
                )
            )
          );
    const places = yield* Effect.all([
      sealed.open(
        ChatWorkspaces,
        yield* query(() =>
          db
            .select({
              id: chatWorkspace.id,
              name: chatWorkspace.name,
              domain: chatWorkspace.domain,
            })
            .from(chatWorkspace)
            .where(inArray(chatWorkspace.id, workspaceIds))
        )
      ),
      sealed.open(
        ChatOrgs,
        yield* query(() =>
          db
            .select({
              workspaceId: chatOrg.workspaceId,
              externalId: chatOrg.externalId,
              name: chatOrg.name,
              domain: chatOrg.domain,
            })
            .from(chatOrg)
            .where(inArray(chatOrg.workspaceId, workspaceIds))
        )
      ),
    ]);
    return {
      conversations,
      messages,
      people: members.map(({ externalId, kind, name, displayName }) => ({
        id: externalId,
        kind,
        names: [name, displayName],
      })),
      companies: places.flat().flatMap(({ name, domain }) => [name, domain]),
    };
  }).pipe(
    Effect.withSpan("autumnExport.readSlack"),
    Effect.annotateLogs({ org })
  );
