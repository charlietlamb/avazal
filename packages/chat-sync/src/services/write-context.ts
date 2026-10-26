import { CAPABILITIES } from "@avazal/chat/capabilities";
import { ChatDeletion } from "@avazal/chat/chat-deletion";
import {
  ChatLookups,
  type ConversationViewer,
  type Viewer,
} from "@avazal/chat/chat-lookups";
import {
  type ChatProviderShape,
  ChatProviders,
  type ChatSession,
} from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import type { ChatCapabilities } from "@avazal/schema/chat";
import {
  ChatProviderId,
  ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import {
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { ChatTokens } from "./chat-tokens";

export class WriteNotFound extends Schema.TaggedError<WriteNotFound>()(
  "WriteNotFound",
  {}
) {}

export type WriteError = WriteNotFound | Rejected;

const decodeProvider = Schema.decodeUnknownSync(ChatProviderId);
const toExternalId = Schema.decodeSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

export interface Writer {
  readonly capabilities: ChatCapabilities;
  readonly guard: <A>(
    effect: Effect.Effect<A, ChatWriteError>
  ) => Effect.Effect<A, Rejected>;
  readonly provider: ChatProviderShape;
  readonly run: <A>(
    effect: (session: ChatSession) => Effect.Effect<A, ChatWriteError>
  ) => Effect.Effect<A, Rejected>;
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
    const deletion = yield* ChatDeletion;

    const writerFor = <V extends Viewer>(viewer: V) =>
      Effect.gen(function* () {
        const providerId = decodeProvider(viewer.workspace.provider);
        const capabilities = CAPABILITIES[providerId];
        const label = capabilities.linkOut?.label ?? "The chat provider";
        const provider = yield* providers
          .forProvider(providerId)
          .pipe(Effect.orElseFail(() => new WriteNotFound()));
        const revoked = deletion
          .revokeAccount(viewer.accountId)
          .pipe(
            Effect.zipRight(
              new Rejected({ reason: `Reconnect ${label} to keep going` })
            )
          );
        const sessionOf = provider.tokenless
          ? Effect.succeed(provider.session(Redacted.make(""), viewer.memberId))
          : Effect.map(tokens.accessToken(viewer.accountId), (token) =>
              provider.session(token, viewer.memberId)
            );
        const guard = <A>(
          effect: Effect.Effect<A, ChatWriteError>
        ): Effect.Effect<A, Rejected> =>
          effect.pipe(
            Effect.catchTags({
              AuthRevoked: () => revoked,
              RateLimited: (error) =>
                Effect.fail(
                  new Rejected({
                    reason: `${label} is busy. Try again in ${Math.ceil(Duration.toSeconds(error.retryAfter))}s`,
                  })
                ),
              Transient: () =>
                Effect.fail(
                  new Rejected({ reason: `${label} did not respond` })
                ),
              ProviderUnavailable: () =>
                Effect.fail(
                  new Rejected({ reason: `${label} is not available` })
                ),
              OutcomeUnknown: () =>
                Effect.fail(
                  new Rejected({
                    reason: `${label} did not confirm this. Check before trying again`,
                    outcome: "unknown",
                  })
                ),
            }),
            Effect.annotateLogs({ accountId: viewer.accountId })
          );
        const run = <A>(
          use: (session: ChatSession) => Effect.Effect<A, ChatWriteError>
        ) => guard(Effect.flatMap(sessionOf, use));
        return {
          viewer,
          provider,
          capabilities,
          guard,
          workspaceId: toWorkspaceId(viewer.workspace.id),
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
        return {
          ...writer,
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
