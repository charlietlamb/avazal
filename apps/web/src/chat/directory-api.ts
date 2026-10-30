import { Conversation, Member, type MemberStatus } from "@avazal/schema/chat";
import {
  ConversationDetail,
  type DndRequest,
  MemberProfile,
  type PresenceRequest,
  type ProfileRequest,
  UsergroupPage,
} from "@avazal/schema/chat-api";
import {
  ChannelDirectory,
  type ConversationAction,
  ConversationMembers,
  type CreateChannelRequest,
  type UpdateConversationRequest,
} from "@avazal/schema/chat-channels-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import { SearchPage, SearchParams } from "@avazal/schema/chat-search-api";
import {
  type UsergroupCommand,
  UsergroupWriteResult,
} from "@avazal/schema/chat-usergroups";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";
import { operationRequest } from "./operation-request";

const decodeDirectory = Schema.decodeUnknownSync(ChannelDirectory);
const decodeConversation = Schema.decodeUnknownSync(Conversation);
const decodeDetail = Schema.decodeUnknownSync(ConversationDetail);
const decodeMembers = Schema.decodeUnknownSync(ConversationMembers);
const decodeMemberList = Schema.decodeUnknownSync(Schema.Array(Member));
const decodeUsergroups = Schema.decodeUnknownSync(UsergroupPage);
const decodeProfile = Schema.decodeUnknownSync(MemberProfile);
const decodeSearch = Schema.decodeUnknownSync(SearchPage);
const encodeSearch = Schema.encodeSync(SearchParams);
const encodeStatus = Schema.encodeSync(
  Schema.Struct({
    emoji: Schema.NullOr(Schema.String),
    text: Schema.String,
    expiresAt: Schema.NullOr(Schema.Date),
  })
);

const json = async (path: string, init?: RequestInit) =>
  (await request(path, init)).json();

const workspacePath = (workspaceId: ChatWorkspaceId) =>
  `/v1/chat/workspaces/${workspaceId}`;

const conversationPath = (conversationId: ConversationId) =>
  `/v1/chat/conversations/${conversationId}`;

export const fetchChannelDirectory = async (
  workspaceId: ChatWorkspaceId,
  query: string
) =>
  decodeDirectory(
    await json(
      `${workspacePath(workspaceId)}/conversations?${new URLSearchParams(query === "" ? {} : { query })}`
    )
  );

export const createChannel = async (
  workspaceId: ChatWorkspaceId,
  body: Partial<CreateChannelRequest> & Pick<CreateChannelRequest, "name">
) =>
  decodeConversation(
    await json(
      `${workspacePath(workspaceId)}/conversations`,
      jsonBody("POST", body)
    )
  );

export const updateConversation = async (
  conversationId: ConversationId,
  body: UpdateConversationRequest
) =>
  decodeDetail(
    await json(conversationPath(conversationId), jsonBody("PATCH", body))
  );

export const actOnConversation = async (
  conversationId: ConversationId,
  action: ConversationAction
) => {
  await request(`${conversationPath(conversationId)}/${action}`, {
    method: "POST",
  });
};

export const fetchConversationMembers = async (
  conversationId: ConversationId
) => decodeMembers(await json(`${conversationPath(conversationId)}/members`));

export const inviteMembers = async (
  conversationId: ConversationId,
  memberIds: readonly ExternalId[]
) =>
  operationRequest(
    `${conversationPath(conversationId)}/members`,
    "POST",
    { memberIds },
    decodeMembers
  );

export const removeMember = async (
  conversationId: ConversationId,
  memberId: ExternalId
) =>
  decodeMembers(
    await json(
      `${conversationPath(conversationId)}/members/${encodeURIComponent(memberId)}`,
      { method: "DELETE" }
    )
  );

export const openDirectMessage = async (
  workspaceId: ChatWorkspaceId,
  memberIds: readonly ExternalId[]
) =>
  decodeConversation(
    await json(
      `${workspacePath(workspaceId)}/dms`,
      jsonBody("POST", { memberIds })
    )
  );

export const fetchDirectoryMembers = async (
  workspaceId: ChatWorkspaceId,
  query: string
) =>
  decodeMemberList(
    await json(
      `${workspacePath(workspaceId)}/members?${new URLSearchParams({ query, limit: "1000" })}`
    )
  );

export const fetchUsergroups = async (workspaceId: ChatWorkspaceId) =>
  decodeUsergroups(await json(`${workspacePath(workspaceId)}/usergroups`));

export const resolveMembers = async (
  workspaceId: ChatWorkspaceId,
  memberIds: readonly string[]
) => {
  await request(
    `${workspacePath(workspaceId)}/members/resolve`,
    jsonBody("POST", { memberIds })
  );
};

export const fetchProfile = async (
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) =>
  decodeProfile(
    await json(
      `${workspacePath(workspaceId)}/members/${encodeURIComponent(memberId)}`
    )
  );

const putMe = async (
  workspaceId: ChatWorkspaceId,
  resource: "status" | "dnd" | "presence" | "profile",
  body: unknown
) =>
  decodeProfile(
    await json(
      `${workspacePath(workspaceId)}/me/${resource}`,
      jsonBody("PUT", body)
    )
  );

export const setMyStatus = (
  workspaceId: ChatWorkspaceId,
  status: MemberStatus
) => putMe(workspaceId, "status", encodeStatus(status));

export const setMyDnd = (workspaceId: ChatWorkspaceId, body: DndRequest) =>
  putMe(workspaceId, "dnd", {
    until: body.until === null ? null : body.until.toISOString(),
  });

export const setMyPresence = (
  workspaceId: ChatWorkspaceId,
  body: PresenceRequest
) => putMe(workspaceId, "presence", body);

export const setMyProfile = (
  workspaceId: ChatWorkspaceId,
  body: ProfileRequest
) => putMe(workspaceId, "profile", body);

export type SearchInput = Partial<SearchParams> &
  Pick<SearchParams, "workspaceId" | "q">;

const searchParams = (input: SearchInput) => {
  const encoded = encodeSearch({
    type: "messages",
    threads: false,
    sort: "relevant",
    ...input,
  });
  return new URLSearchParams(
    Object.entries(encoded).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  );
};

export const searchChat = async (input: SearchInput) =>
  decodeSearch(await json(`/v1/chat/search?${searchParams(input)}`));

const decodeGroupWrite = Schema.decodeUnknownSync(UsergroupWriteResult);
export const writeUsergroup = (
  workspaceId: ChatWorkspaceId,
  command: UsergroupCommand
) =>
  operationRequest(
    `${workspacePath(workspaceId)}/usergroups`,
    "POST",
    command,
    decodeGroupWrite
  );

export const setMyPhoto = (
  workspaceId: ChatWorkspaceId,
  photo: ProfilePhotoRequest
) =>
  operationRequest(
    `${workspacePath(workspaceId)}/me/photo`,
    "PUT",
    Schema.encodeSync(ProfilePhotoRequest)(photo),
    decodeProfile
  );
