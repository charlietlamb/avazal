import { Database } from "@avazal/db/client";
import { chatAccount, chatMembership } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type {
  HeartbeatRequest,
  SlackAgentStatusSeen,
  SlackTypingSeen,
  TypingRequest,
  WorkspacePresences,
} from "@avazal/schema/chat/api/realtime";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { and, eq, isNull } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Match, Option } from "effect";
import { capabilitiesOf } from "../repositories/db/rows";
import {
  type ConversationViewer,
  ownedBy,
  viewerIn,
  viewerOf,
  viewerOfExternal,
} from "../repositories/db/viewer";
import {
  anyDue,
  knownPeople,
  markSeen,
  notifyPresence,
  notifyRealtime,
  readPresences,
  watchMembers,
} from "../repositories/members/presence";
import type { ChatHintSignal } from "./chat-hints";

export interface Heartbeat {
  readonly due: readonly ChatWorkspaceId[];
  readonly workspaces: readonly WorkspacePresences[];
}

export interface ChatRealtimeShape {
  readonly audience: (
    session: Session
  ) => Effect.Effect<(signal: ChatHintSignal) => Effect.Effect<boolean>>;
  readonly heartbeat: (
    session: Session,
    request: HeartbeatRequest
  ) => Effect.Effect<Heartbeat>;
  readonly slackAgentStatus: (
    session: Session,
    request: SlackAgentStatusSeen
  ) => Effect.Effect<Option.Option<void>>;
  readonly slackReader: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<
    Option.Option<{ readonly teamId: string; readonly memberId: ExternalId }>
  >;
  readonly slackTyping: (
    session: Session,
    request: SlackTypingSeen
  ) => Effect.Effect<Option.Option<void>>;
  readonly typing: (
    session: Session,
    request: TypingRequest
  ) => Effect.Effect<Option.Option<void>>;
}

export class ChatRealtime extends Context.Tag("@avazal/chat/ChatRealtime")<
  ChatRealtime,
  ChatRealtimeShape
>() {}

const traced = tracedQuery("ChatRealtime");

const AUDIENCE_TTL = "30 seconds";

interface Seen {
  readonly conversations: ReadonlyMap<string, string>;
  readonly workspaces: ReadonlySet<string>;
}

export const ChatRealtimeLive = Layer.effect(
  ChatRealtime,
  Effect.gen(function* () {
    const db = yield* Database;

    const beatIn = async (
      session: Session,
      workspaceId: ChatWorkspaceId,
      watching: readonly string[],
      now: Date
    ) => {
      const viewer = await viewerIn(db, session, workspaceId);
      if (viewer === undefined) {
        return Option.none();
      }
      const scope = {
        organizationId: session.organizationId,
        workspaceId,
      };
      const people = (await knownPeople(db, workspaceId, watching)).filter(
        (memberId) => memberId !== viewer.memberId
      );
      const arrived = await markSeen(db, scope, viewer.memberId, now);
      await watchMembers(db, scope, people, now);
      if (arrived) {
        await notifyPresence(db, scope, [viewer.memberId], now);
      }
      const polls = capabilitiesOf(viewer.workspace).presence !== "avazal-only";
      return Option.some({
        workspaceId,
        presences: await readPresences(
          db,
          workspaceId,
          [viewer.memberId, ...people],
          now
        ),
        due: polls && (await anyDue(db, workspaceId, people, now)),
      });
    };

    const heartbeat = (session: Session, request: HeartbeatRequest) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const beats = yield* Effect.forEach(
          [...new Set(request.workspaceIds)],
          (workspaceId) =>
            traced("beatIn")(() =>
              beatIn(session, workspaceId, request.watching, now)
            ),
          { concurrency: "unbounded" }
        );
        const found = beats.flatMap(Option.toArray);
        return {
          workspaces: found.map(({ workspaceId, presences }) => ({
            workspaceId,
            presences,
          })),
          due: found.flatMap((beat) => (beat.due ? [beat.workspaceId] : [])),
        };
      }).pipe(Effect.withSpan("ChatRealtime.heartbeat"));

    const notifyTyping = async (
      session: Session,
      viewer: ConversationViewer,
      threadRootId: ExternalId | undefined,
      memberId: ExternalId
    ) => {
      await notifyRealtime(db, session.organizationId, {
        _tag: "Typing",
        workspaceId: toWorkspaceId(viewer.workspace.id),
        conversationId: toConversationId(viewer.conversation.id),
        ...(threadRootId === undefined ? {} : { threadRootId }),
        memberId,
      });
      return Option.some(undefined);
    };

    const typing = (session: Session, request: TypingRequest) =>
      traced("typing")(async () => {
        const viewer = await viewerOf(db, session, request.conversationId);
        return viewer === undefined
          ? Option.none()
          : notifyTyping(
              session,
              viewer,
              request.threadRootId,
              viewer.memberId
            );
      });

    const slackTyping = (session: Session, request: SlackTypingSeen) =>
      traced("slackTyping")(async () => {
        const viewer = await viewerOfExternal(
          db,
          session,
          request.workspaceId,
          request.channelId
        );
        return viewer?.workspace.provider === "slack"
          ? notifyTyping(
              session,
              viewer,
              request.threadRootId,
              request.memberId
            )
          : Option.none();
      });

    const slackAgentStatus = (
      session: Session,
      { channelId, workspaceId, ...status }: SlackAgentStatusSeen
    ) =>
      traced("slackAgentStatus")(async () => {
        const viewer = await viewerOfExternal(
          db,
          session,
          workspaceId,
          channelId
        );
        if (viewer?.workspace.provider !== "slack") {
          return Option.none();
        }
        await notifyRealtime(db, session.organizationId, {
          _tag: "AgentStatus",
          workspaceId: toWorkspaceId(viewer.workspace.id),
          conversationId: toConversationId(viewer.conversation.id),
          ...status,
        });
        return Option.some(undefined);
      });

    const seenBy = (session: Session) =>
      traced("audience")(async (): Promise<Seen> => {
        const rows = await db
          .select({
            workspaceId: chatAccount.workspaceId,
            memberId: chatAccount.memberExternalId,
            conversationId: chatMembership.conversationId,
          })
          .from(chatAccount)
          .leftJoin(
            chatMembership,
            and(
              eq(chatMembership.accountId, chatAccount.id),
              isNull(chatMembership.leftAt)
            )
          )
          .where(ownedBy(session));
        return {
          workspaces: new Set(rows.map((row) => row.workspaceId)),
          conversations: new Map(
            rows.flatMap((row) =>
              row.conversationId === null
                ? []
                : [[row.conversationId, row.memberId] as const]
            )
          ),
        };
      });

    const audience = (session: Session) =>
      Effect.map(
        Effect.cachedInvalidateWithTTL(seenBy(session), AUDIENCE_TTL),
        ([seen, refresh]) =>
          (signal: ChatHintSignal): Effect.Effect<boolean> =>
            Match.value(signal).pipe(
              Match.tag("Resync", () => Effect.as(refresh, true)),
              Match.tag("LinearChanged", () => Effect.succeed(true)),
              Match.tag("Changed", ({ workspaceId }) =>
                Effect.zipRight(
                  refresh,
                  Effect.map(seen, ({ workspaces }) =>
                    workspaces.has(workspaceId)
                  )
                )
              ),
              Match.tag("Typing", ({ conversationId, memberId }) =>
                Effect.map(seen, ({ conversations }) => {
                  const own = conversations.get(conversationId);
                  return own !== undefined && own !== memberId;
                })
              ),
              Match.tag("AgentStatus", "AmbientChanged", ({ conversationId }) =>
                Effect.map(seen, ({ conversations }) =>
                  conversations.has(conversationId)
                )
              ),
              Match.orElse(({ workspaceId }) =>
                Effect.map(seen, ({ workspaces }) =>
                  workspaces.has(workspaceId)
                )
              )
            )
      );

    const slackReader = (session: Session, workspaceId: ChatWorkspaceId) =>
      traced("slackReader")(async () => {
        const viewer = await viewerIn(db, session, workspaceId);
        return viewer?.workspace.provider === "slack"
          ? Option.some({
              teamId: viewer.workspace.externalId,
              memberId: viewer.memberId,
            })
          : Option.none();
      });

    return ChatRealtime.of({
      audience,
      heartbeat,
      slackAgentStatus,
      slackReader,
      slackTyping,
      typing,
    });
  })
);
