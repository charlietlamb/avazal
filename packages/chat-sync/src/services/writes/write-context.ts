import { CAPABILITIES } from "@avazal/chat/domain/capabilities";
import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import { operationsOf } from "@avazal/chat/domain/operation-availability";
import {
  type ChatProviderShape,
  ChatProviders,
  type ChatSession,
} from "@avazal/chat/ports/chat-provider";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import type { AccountScope } from "@avazal/chat/repositories/chat-events";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import type {
  ConversationViewer,
  Viewer,
} from "@avazal/chat/repositories/db/viewer";
import type {
  ChatCapabilities,
  ConversationKind,
} from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { ChatOperation } from "@avazal/schema/chat/operations/operations";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { writeRejection } from "../../domain/write-rejection";
import { ChatTokens, providerToken } from "../connections/chat-tokens";

export class WriteNotFound extends Schema.TaggedError<WriteNotFound>()(
  "WriteNotFound",
  {}
) {}

export type WriteError = WriteNotFound | Rejected;

export interface Writer {
  readonly capabilities: ChatCapabilities;
  readonly guard: <A>(
    effect: Effect.Effect<A, ChatWriteError>
  ) => Effect.Effect<A, Rejected>;
  readonly provider: ChatProviderShape;
  readonly run: <A>(
    effect: (session: ChatSession) => Effect.Effect<A, ChatWriteError>
  ) => Effect.Effect<A, Rejected>;
  readonly scope: AccountScope;
  readonly viewer: Viewer;
  readonly workspaceId: ChatWorkspaceId;
}

export interface ConversationWriter extends Writer {
  readonly conversationExternalId: ExternalId;
  readonly conversationId: ConversationId;
  readonly viewer: ConversationViewer;
}

export interface WriteContextShape {
  readonly forViewer: (viewer: Viewer) => Effect.Effect<Writer, WriteNotFound>;
  readonly inConversation: (
    session: Session,
    conversationId: ConversationId
  ) => Effect.Effect<ConversationWriter, WriteNotFound>;
  readonly inWorkspace: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Writer, WriteNotFound>;
}

export class WriteContext extends Context.Tag("@avazal/chat-sync/WriteContext")<
  WriteContext,
  WriteContextShape
>() {}

const found = <A>(lookup: Effect.Effect<Option.Option<A>>) =>
  Effect.flatMap(
    lookup,
    Option.match({
      onNone: () => Effect.fail(new WriteNotFound()),
      onSome: Effect.succeed,
    })
  );

export const WriteContextLive = Layer.effect(
  WriteContext,
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const providers = yield* ChatProviders;
    const tokens = yield* ChatTokens;
    const accounts = yield* ChatAccounts;

    const writerFor = <V extends Viewer>(viewer: V) =>
      Effect.gen(function* () {
        const providerId = viewer.workspace.provider;
        const capabilities = CAPABILITIES[providerId];
        const label = capabilities.linkOut?.label ?? "The chat provider";
        const provider = yield* providers
          .forProvider(providerId)
          .pipe(Effect.orElseFail(() => new WriteNotFound()));
        const sessionOf = Effect.map(
          providerToken(tokens, provider, viewer.accountId),
          (token) => provider.session(token, viewer.memberId)
        );
        const guard = <A>(
          effect: Effect.Effect<A, ChatWriteError>
        ): Effect.Effect<A, Rejected> =>
          effect.pipe(
            Effect.tapErrorTag("AuthRevoked", () =>
              accounts.requireReconnect(viewer.accountId)
            ),
            Effect.mapError((error) => writeRejection(label, error)),
            Effect.annotateLogs({ accountId: viewer.accountId })
          );
        const run = <A>(
          use: (session: ChatSession) => Effect.Effect<A, ChatWriteError>
        ) => guard(Effect.flatMap(sessionOf, use));
        const workspaceId = toWorkspaceId(viewer.workspace.id);
        return {
          viewer,
          provider,
          capabilities,
          guard,
          workspaceId,
          scope: {
            accountId: viewer.accountId,
            organizationId: viewer.workspace.organizationId,
            workspaceId,
          },
          run,
        };
      });

    const inWorkspace = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.flatMap(
        found(lookups.workspaceViewer(session, workspaceId)),
        writerFor
      );

    const inConversation = (session: Session, conversationId: ConversationId) =>
      Effect.gen(function* () {
        const viewer = yield* found(
          lookups.conversationViewer(session, conversationId)
        );
        const writer = yield* writerFor(viewer);
        const run: Writer["run"] = viewer.preview
          ? () =>
              Effect.fail(
                new Rejected({ reason: "Join this channel to do that" })
              )
          : writer.run;
        return {
          ...writer,
          run,
          viewer,
          conversationId,
          conversationExternalId: toExternalId(viewer.conversation.externalId),
        } satisfies ConversationWriter;
      });

    return WriteContext.of({
      forViewer: writerFor,
      inConversation,
      inWorkspace,
    });
  })
);

export const requireOperation = (
  writer: Writer,
  operation: ChatOperation,
  inviteKind?: ConversationKind
) => {
  const availability = operationsOf({
    provider: writer.viewer.workspace.provider,
    status: "active",
    scope: writer.viewer.scope ?? null,
    inviteKind,
  })[operation];
  return availability._tag === "Available"
    ? Effect.void
    : Effect.fail(
        new Rejected({
          reason:
            availability._tag === "MissingScope"
              ? `Reconnect Slack to grant ${availability.scopes.join(", ")}`
              : "This action is not available for this account",
        })
      );
};
