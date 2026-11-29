import { viewOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { RunControl } from "@avazal/agents/services/run-control";
import { Membership } from "@avazal/auth/membership/membership";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import { heardFrom } from "@avazal/chat/domain/agents/route-of";
import { AgentThreads } from "@avazal/chat/repositories/agents/agent-threads";
import { makeIdentityRoutes } from "@avazal/chat/services/identity-routes";
import { makeWorkspaceBot } from "@avazal/chat-sync/services/connections/workspace-bot";
import type { HeardMessage } from "@avazal/chat-sync/services/surfaces/app-replies";
import { IdentityWakes } from "@avazal/chat-sync/services/surfaces/identity-wakes";
import { Database } from "@avazal/db/client";
import { chatAccount, chatConversation } from "@avazal/db/schema";
import {
  type AgentIdentity,
  type AgentIdentityId,
  reaches,
} from "@avazal/schema/agents/identity";
import type { RoutableIdentity } from "@avazal/schema/agents/route";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import type { OrganizationId, UserId } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";

const names = (identities: readonly RoutableIdentity[]) =>
  identities.map((identity) => `${identity.name} (\`${identity.handle}:\`)`);

const askText = (identities: readonly RoutableIdentity[]) =>
  identities.length === 0
    ? "No agent here takes prompts from you yet."
    : `Who do you want? You can prompt ${names(identities).join(", ")}. Start with their handle, like \`${identities[0]?.handle}: …\``;

export const IdentityRouterLive = Layer.effect(
  IdentityWakes,
  Effect.gen(function* () {
    const db = yield* Database;
    const routes = yield* makeIdentityRoutes;
    const threads = yield* AgentThreads;
    const identities = yield* AgentIdentities;
    const membership = yield* Membership;
    const runs = yield* RunStore;
    const control = yield* RunControl;
    const bot = yield* makeWorkspaceBot;

    const conversationOf = (heard: HeardMessage) =>
      Effect.promise(() =>
        db
          .select({
            externalId: chatConversation.externalId,
            kind: chatConversation.kind,
            dmMemberExternalId: chatConversation.dmMemberExternalId,
          })
          .from(chatConversation)
          .where(eq(chatConversation.id, heard.conversationId))
      ).pipe(Effect.map(([row]) => Option.fromNullable(row)));

    const ownerMemberOf = (heard: HeardMessage, identity: AgentIdentity) =>
      Effect.promise(() =>
        db
          .select({ memberId: chatAccount.memberExternalId })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.workspaceId, heard.workspaceId),
              eq(chatAccount.userId, identity.ownerUserId)
            )
          )
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) =>
            toExternalId(found.memberId)
          )
        )
      );

    const senderOf = (heard: HeardMessage) => {
      const { author } = heard.message;
      return author._tag === "Member"
        ? Effect.promise(() =>
            db
              .select({ userId: chatAccount.userId })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.workspaceId, heard.workspaceId),
                  eq(chatAccount.memberExternalId, author.memberId)
                )
              )
          ).pipe(
            Effect.map(([row]) =>
              Option.map(Option.fromNullable(row), (found) => found.userId)
            )
          )
        : Effect.succeed(Option.none<string>());
    };

    const ephemeral = (
      heard: HeardMessage,
      channel: ExternalId,
      text: string
    ) =>
      Effect.gen(function* () {
        const { author, thread } = heard.message;
        const session = yield* bot.session(heard.workspaceId);
        if (
          author._tag !== "Member" ||
          Option.isNone(session) ||
          session.value.ephemeral === undefined
        ) {
          return;
        }
        yield* session.value.ephemeral(
          channel,
          author.memberId,
          textSection(text),
          thread?.rootId
        );
      });

    const followUp = (
      heard: HeardMessage,
      identity: AgentIdentity,
      prompt: string
    ) =>
      Effect.gen(function* () {
        const { fronts } = identity;
        const rootId = heard.message.thread?.rootId;
        if (fronts._tag !== "Connection" || rootId === undefined) {
          return;
        }
        const run = yield* runs.inThread({
          organizationId: heard.organizationId,
          userId: identity.ownerUserId,
          connectionId: fronts.connectionId,
          conversationId: heard.conversationId,
          threadRootId: rootId,
        });
        const owner = yield* membership.lookup(
          identity.ownerUserId as UserId,
          heard.organizationId as OrganizationId
        );
        if (Option.isNone(run) || Option.isNone(owner)) {
          return;
        }
        yield* control.send(owner.value, viewOf(run.value).id, {
          text: prompt,
          delivery: "queue",
        });
        yield* Effect.logInfo("identity woke its run").pipe(
          Effect.annotateLogs({ runId: run.value.id })
        );
      });

    const wake = (
      heard: HeardMessage,
      channel: ExternalId,
      identityId: AgentIdentityId,
      prompt: string,
      addressed: boolean
    ) =>
      Effect.gen(function* () {
        const found = yield* identities.find(heard.organizationId, identityId);
        if (Option.isNone(found)) {
          return;
        }
        const identity = found.value;
        const ownerId = yield* ownerMemberOf(heard, identity);
        const allowed =
          identity.enabled &&
          Option.isSome(ownerId) &&
          reaches(identity.reach, heard.conversationId) &&
          heardFrom(heard.message, identity.audience, ownerId.value);
        if (!allowed) {
          return addressed
            ? yield* ephemeral(
                heard,
                channel,
                `${identity.name} doesn't take prompts from you here.`
              )
            : undefined;
        }
        yield* followUp(heard, identity, prompt);
      }).pipe(Effect.annotateLogs({ identityId }));

    const heard = (message: HeardMessage) =>
      Effect.gen(function* () {
        const conversation = yield* conversationOf(message);
        if (Option.isNone(conversation)) {
          return;
        }
        const channel = toExternalId(conversation.value.externalId);
        const routable = yield* routes.identities(message.organizationId);
        const route = yield* routes.route({
          organizationId: message.organizationId,
          conversation: {
            id: message.conversationId,
            kind: conversation.value.kind,
            dmMemberId:
              conversation.value.dmMemberExternalId === null
                ? null
                : toExternalId(conversation.value.dmMemberExternalId),
          },
          message: message.message,
          identities: routable,
          botUserId: yield* routes.botUserOf(message.workspaceId),
        });
        if (route._tag === "None") {
          return;
        }
        const first = yield* threads.firstWake(
          message.organizationId,
          message.conversationId,
          message.message.id
        );
        if (!first) {
          return;
        }
        if (route._tag === "Ask") {
          const sender = yield* senderOf(message);
          const candidates = routable.filter(
            (identity) =>
              route.candidates.includes(identity.id) &&
              (identity.audience === "org" ||
                Option.contains(sender, identity.ownerUserId))
          );
          return yield* ephemeral(message, channel, askText(candidates));
        }
        yield* wake(
          message,
          channel,
          route.identityId,
          route.prompt,
          route.addressed
        );
      }).pipe(
        Effect.catchAllCause((cause) =>
          Effect.logWarning("the identity route failed", cause)
        ),
        Effect.annotateLogs({
          organizationId: message.organizationId,
          conversationId: message.conversationId,
        }),
        Effect.withSpan("IdentityRouter.heard")
      );

    return IdentityWakes.of({ heard });
  })
);
