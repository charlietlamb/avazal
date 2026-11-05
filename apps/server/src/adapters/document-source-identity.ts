import { Membership } from "@avazal/auth/membership";
import { ChatLookups } from "@avazal/chat/chat-lookups";
import type { Viewer } from "@avazal/chat/viewer";
import { ChatTokens } from "@avazal/chat-sync/chat-tokens";
import { Database } from "@avazal/db/client";
import { account, chatAccount, chatConversation } from "@avazal/db/schema";
import {
  ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
} from "@avazal/schema/chat-ids";
import type { DocumentSourceRef } from "@avazal/schema/document-sync";
import {
  type DocumentError,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import type { Caller } from "@avazal/slack/wire";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";

export class DocumentSourceIdentity extends Context.Tag(
  "@avazal/server/DocumentSourceIdentity"
)<
  DocumentSourceIdentity,
  {
    readonly resolve: (
      member: Member,
      source: DocumentSourceRef
    ) => Effect.Effect<
      { readonly caller: Caller; readonly canWrite: boolean },
      DocumentError
    >;
    readonly connect: (
      member: Member,
      conversationId: ConversationId,
      fileId: ExternalId
    ) => Effect.Effect<DocumentSourceRef, DocumentError>;
  }
>() {}
const SCOPE_SEPARATOR = /[\s,]+/;
const notFound = () => new DocumentNotFound();

export const DocumentSourceIdentityLive = Layer.effect(
  DocumentSourceIdentity,
  Effect.gen(function* () {
    const membership = yield* Membership;
    const lookups = yield* ChatLookups;
    const tokens = yield* ChatTokens;
    const db = yield* Database;
    const memberStillExists = (member: Member) =>
      membership
        .lookup(member.userId, member.organizationId)
        .pipe(Effect.filterOrFail(Option.isSome, notFound), Effect.asVoid);
    const validViewer = (member: Member, viewer: Viewer) =>
      viewer.workspace.provider === "slack" &&
      viewer.workspace.organizationId === member.organizationId &&
      viewer.workspace.status === "live";
    const workspaceViewer = (member: Member, workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        yield* memberStillExists(member);
        const viewer = yield* lookups.workspaceViewer(member, workspaceId);
        if (Option.isNone(viewer) || !validViewer(member, viewer.value)) {
          return yield* notFound();
        }
        return viewer.value;
      });
    const viewerFor = (member: Member, source: DocumentSourceRef) =>
      Effect.gen(function* () {
        const workspaceId = yield* Schema.decodeUnknown(ChatWorkspaceId)(
          source.workspaceId
        ).pipe(Effect.orElseFail(notFound));
        const viewer = yield* workspaceViewer(member, workspaceId);
        if (
          source.provider !== "slack" ||
          viewer.workspace.externalId !== source.remoteWorkspaceId
        ) {
          return yield* notFound();
        }
        return viewer;
      });
    const conversationWorkspace = (
      member: Member,
      conversationId: ConversationId
    ) =>
      Effect.tryPromise({
        try: () =>
          db
            .select({ workspaceId: chatConversation.workspaceId })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.id, conversationId),
                eq(chatConversation.organizationId, member.organizationId)
              )
            )
            .limit(1),
        catch: () =>
          new DocumentStorageFailed({
            reason: "Could not find the Slack conversation",
          }),
      }).pipe(
        Effect.flatMap(([row]) =>
          row === undefined
            ? Effect.fail(notFound())
            : Schema.decodeUnknown(ChatWorkspaceId)(row.workspaceId).pipe(
                Effect.orElseFail(notFound)
              )
        )
      );
    const resolve: typeof DocumentSourceIdentity.Service.resolve = (
      member,
      source
    ) =>
      Effect.gen(function* () {
        const viewer = yield* viewerFor(member, source);
        const [auth] = yield* Effect.tryPromise({
          try: () =>
            db
              .select({ scope: account.scope })
              .from(chatAccount)
              .innerJoin(account, eq(account.id, chatAccount.authAccountId))
              .where(
                and(
                  eq(chatAccount.id, viewer.accountId),
                  eq(chatAccount.organizationId, member.organizationId),
                  eq(chatAccount.userId, member.userId),
                  eq(account.userId, member.userId),
                  eq(account.providerId, "slack")
                )
              )
              .limit(1),
          catch: () =>
            new DocumentStorageFailed({
              reason: "Could not verify the Slack connection",
            }),
        });
        if (auth === undefined) {
          return yield* notFound();
        }
        const token = yield* tokens.accessToken(viewer.accountId).pipe(
          Effect.mapError((error) =>
            error._tag === "AuthRevoked"
              ? notFound()
              : new DocumentStorageFailed({
                  reason: "Slack connection is temporarily unavailable",
                })
          )
        );
        return {
          caller: { token, teamId: viewer.workspace.externalId },
          canWrite: (auth.scope ?? "")
            .split(SCOPE_SEPARATOR)
            .includes("canvases:write"),
        };
      }).pipe(Effect.withSpan("DocumentSourceIdentity.resolve"));
    const connect: typeof DocumentSourceIdentity.Service.connect = (
      member,
      conversationId,
      fileId
    ) =>
      Effect.gen(function* () {
        const workspaceId = yield* conversationWorkspace(
          member,
          conversationId
        );
        const viewer = yield* workspaceViewer(member, workspaceId);
        if (!fileId.trim()) {
          return yield* new DocumentInvalid({
            reason: "Choose a Slack canvas",
          });
        }
        return {
          provider: "slack",
          workspaceId: viewer.workspace.id,
          remoteWorkspaceId: viewer.workspace.externalId,
          remoteObjectId: fileId,
          conversationId,
        };
      }).pipe(Effect.withSpan("DocumentSourceIdentity.connect"));
    return DocumentSourceIdentity.of({ resolve, connect });
  })
);
