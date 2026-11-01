import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMember,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import { objectKind } from "@avazal/refs/object-kinds";
import type { ConversationKind } from "@avazal/schema/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { type RefKey, refKey } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { matchesTitle, typeAheadQuery } from "@avazal/schema/refs/title-match";
import { and, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { ChatProviders } from "../ports/chat-provider";
import { webLink } from "../services/chat-links";
import { ChatConversations, ChatMembers } from "./sealed-tables";
import { ownedBy } from "./viewer";

const toExternalId = Schema.decodeSync(ExternalId);

export const makeChatObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const providers = yield* ChatProviders;
  const query = <A>(run: () => Promise<A>) => Effect.promise(run);

  const memberNames = (
    pairs: readonly { workspaceId: string; externalId: string }[]
  ) =>
    pairs.length === 0
      ? Effect.succeed(new Map<string, string>())
      : query(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
              name: chatMember.name,
              displayName: chatMember.displayName,
            })
            .from(chatMember)
            .where(
              or(
                ...pairs.map((pair) =>
                  and(
                    eq(chatMember.workspaceId, pair.workspaceId),
                    eq(chatMember.externalId, pair.externalId)
                  )
                )
              )
            )
        ).pipe(
          Effect.flatMap((rows) => sealed.open(ChatMembers, rows)),
          Effect.map(
            (rows) =>
              new Map(
                rows.map((row) => [
                  `${row.workspaceId}:${row.externalId}`,
                  row.displayName ?? row.name,
                ])
              )
          )
        );

  const visible = (viewer: Session, match: SQL) =>
    Effect.gen(function* () {
      const rows = yield* query(() =>
        db
          .select({
            id: chatConversation.id,
            workspaceId: chatConversation.workspaceId,
            externalId: chatConversation.externalId,
            kind: chatConversation.kind,
            name: chatConversation.name,
            dmMemberExternalId: chatConversation.dmMemberExternalId,
            provider: chatWorkspace.provider,
            workspaceExternalId: chatWorkspace.externalId,
          })
          .from(chatMembership)
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatAccount.workspaceId)
          )
          .where(and(ownedBy(viewer), isNull(chatMembership.leftAt), match))
          .orderBy(sql`${chatConversation.latestMessageAt} desc nulls last`)
      );
      const conversations = yield* sealed.open(ChatConversations, rows);
      const names = yield* memberNames(
        conversations.flatMap((row) =>
          row.dmMemberExternalId === null
            ? []
            : [
                {
                  workspaceId: row.workspaceId,
                  externalId: row.dmMemberExternalId,
                },
              ]
        )
      );
      return conversations.map((row) => ({
        ...row,
        title:
          (row.dmMemberExternalId === null
            ? null
            : names.get(`${row.workspaceId}:${row.dmMemberExternalId}`)) ??
          row.name ??
          "Conversation",
      }));
    });

  type Visible = Effect.Effect.Success<ReturnType<typeof visible>>[number];

  const summaryOf = (
    row: Visible,
    focus: { readonly message: string | null; readonly thread: string | null }
  ) =>
    webLink(
      providers,
      { provider: row.provider, externalId: row.workspaceExternalId },
      { conversationId: toExternalId(row.externalId) }
    ).pipe(
      Effect.map(
        (url): ObjectSummary => ({
          _tag: "Conversation",
          id: row.id as ConversationId,
          url: Option.getOrElse(url, () =>
            objectUrl(row.id as ConversationId, focus.message)
          ),
          title: row.title,
          kind: row.kind as ConversationKind,
          workspaceId: row.workspaceId as ChatWorkspaceId,
          message: focus.message,
          thread: focus.thread,
        })
      )
    );

  return objectKind({
    prefix: "chcv",
    tags: ["ChatRef"],
    search: (viewer, text, limit) =>
      visible(viewer, eq(chatConversation.isArchived, false)).pipe(
        Effect.map((rows) => {
          const wanted = typeAheadQuery(text);
          return [
            ...new Set(
              rows
                .filter(({ title }) => matchesTitle(wanted, title))
                .map(({ id }) => id as ConversationId)
            ),
          ].slice(0, limit);
        }),
        Effect.withSpan("ChatObjectKind.search")
      ),
    resolve: (viewer, refs) =>
      Effect.gen(function* () {
        const conversations = yield* visible(
          viewer,
          or(
            inArray(
              chatConversation.id,
              refs.flatMap((ref) => (ref._tag === "Avazal" ? [ref.id] : []))
            ),
            inArray(
              chatConversation.externalId,
              refs.flatMap((ref) =>
                ref._tag === "ChatRef" ? [ref.conversation] : []
              )
            )
          ) ?? sql`false`
        );
        const found = yield* Effect.forEach(refs, (ref) => {
          const row = conversations.find((candidate) =>
            ref._tag === "Avazal"
              ? candidate.id === ref.id
              : candidate.externalId === ref.conversation
          );
          return row === undefined
            ? Effect.succeed([])
            : summaryOf(row, ref).pipe(
                Effect.map((summary) => [[refKey(ref), summary] as const])
              );
        });
        return new Map<RefKey, ObjectSummary>(found.flat());
      }).pipe(Effect.withSpan("ChatObjectKind.resolve")),
  });
});
