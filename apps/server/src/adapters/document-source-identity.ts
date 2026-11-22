import { Membership } from "@avazal/auth/membership/membership";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { ChatTokens } from "@avazal/chat-sync/services/connections/chat-tokens";
import {
  ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
} from "@avazal/schema/chat/ids";
import {
  type DocumentError,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import type { DocumentSourceRef } from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import type { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { scopeSet } from "@avazal/schema/providers/oauth-scope";
import type { Caller } from "@avazal/slack/transport/wire";
import { Context, Effect, Layer, Option, Schema } from "effect";

export class DocumentSourceIdentity extends Context.Tag(
  "@avazal/server/DocumentSourceIdentity"
)<
  DocumentSourceIdentity,
  {
    readonly authorize: (
      member: Member,
      source: DocumentSourceRef
    ) => Effect.Effect<
      {
        readonly caller: Effect.Effect<Caller, AuthRevoked | Transient>;
        readonly canWrite: boolean;
      },
      DocumentError
    >;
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
const notFound = () => new DocumentNotFound();
const orNotFound = <A>(found: Option.Option<A>) =>
  Option.match(found, {
    onNone: () => Effect.fail(notFound()),
    onSome: Effect.succeed,
  });

export const DocumentSourceIdentityLive = Layer.effect(
  DocumentSourceIdentity,
  Effect.gen(function* () {
    const membership = yield* Membership;
    const lookups = yield* ChatLookups;
    const tokens = yield* ChatTokens;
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
      lookups.conversationWorkspace(member, conversationId).pipe(
        Effect.mapError(
          () =>
            new DocumentStorageFailed({
              reason: "Could not find the Slack conversation",
            })
        ),
        Effect.flatMap(orNotFound)
      );
    const authorize: typeof DocumentSourceIdentity.Service.authorize = (
      member,
      source
    ) =>
      Effect.gen(function* () {
        const viewer = yield* viewerFor(member, source);
        const scope = yield* lookups
          .authScopeOf(member, viewer.accountId, viewer.workspace.provider)
          .pipe(
            Effect.mapError(
              () =>
                new DocumentStorageFailed({
                  reason: "Could not verify the Slack connection",
                })
            ),
            Effect.flatMap(orNotFound)
          );
        return {
          caller: tokens
            .accessToken(viewer.accountId)
            .pipe(
              Effect.map((token) => ({
                token,
                teamId: viewer.workspace.externalId,
              }))
            ),
          canWrite: scopeSet(scope).has("canvases:write"),
        };
      }).pipe(Effect.withSpan("DocumentSourceIdentity.authorize"));
    const resolve: typeof DocumentSourceIdentity.Service.resolve = (
      member,
      source
    ) =>
      authorize(member, source).pipe(
        Effect.flatMap(({ caller, canWrite }) =>
          caller.pipe(
            Effect.map((resolved) => ({ caller: resolved, canWrite })),
            Effect.mapError((error) =>
              error._tag === "AuthRevoked"
                ? notFound()
                : new DocumentStorageFailed({
                    reason: "Slack connection is temporarily unavailable",
                  })
            )
          )
        ),
        Effect.withSpan("DocumentSourceIdentity.resolve")
      );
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
    return DocumentSourceIdentity.of({ authorize, resolve, connect });
  })
);
