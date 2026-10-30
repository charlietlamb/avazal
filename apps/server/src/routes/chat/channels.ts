import { ChatChannels } from "@avazal/chat-sync/chat-channels";
import type {
  ConversationAction,
  CreateChannelRequest,
  MemberIdsRequest,
  UpdateConversationRequest,
} from "@avazal/schema/chat-channels-api";
import { ConversationMembers } from "@avazal/schema/chat-channels-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";
import { journaled } from "./operation";

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

interface ConversationPath {
  readonly path: { readonly conversationId: ConversationId };
}

const answered = answeredIn("ChatChannelsApi");

const channels = Effect.zip(ChatChannels, CurrentMember);

export const chatChannelDirectory = ({
  path,
  urlParams,
}: WorkspacePath & {
  readonly urlParams: { readonly query?: string | undefined };
}) =>
  answered(
    "directory",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.directory(session, path.workspaceId, urlParams.query ?? "")
    )
  ).pipe(Effect.annotateLogs(path));

export const chatCreateChannel = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: CreateChannelRequest }) =>
  answered(
    "create",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.create(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatUpdateConversation = ({
  path,
  payload,
}: ConversationPath & { readonly payload: UpdateConversationRequest }) =>
  answered(
    "update",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.update(session, path.conversationId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatConversationAction = ({
  path,
}: {
  readonly path: ConversationPath["path"] & {
    readonly action: ConversationAction;
  };
}) =>
  answered(
    "act",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.act(session, path.conversationId, path.action)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatConversationMembers = ({ path }: ConversationPath) =>
  answered(
    "members",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.members(session, path.conversationId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatInviteMembers = ({
  path,
  payload,
  headers,
}: ConversationPath & {
  readonly payload: MemberIdsRequest;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "invite",
    Effect.flatMap(channels, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "invite",
        payload,
        ConversationMembers,
        chat.invite(session, path.conversationId, payload.memberIds)
      )
    )
  ).pipe(Effect.annotateLogs(path));

export const chatKickMember = ({
  path,
}: {
  readonly path: ConversationPath["path"] & { readonly memberId: ExternalId };
}) =>
  answered(
    "kick",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.kick(session, path.conversationId, path.memberId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatOpenDm = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: MemberIdsRequest }) =>
  answered(
    "openDm",
    Effect.flatMap(channels, ([chat, session]) =>
      chat.openDm(session, path.workspaceId, payload.memberIds)
    )
  ).pipe(Effect.annotateLogs(path));
