import {
  ChannelDirectory,
  type ConversationAction,
  ConversationMembers,
  type CreateChannelRequest,
  type UpdateConversationRequest,
} from "@avazal/schema/chat/api/channels";
import {
  Affinity,
  DndRequest,
  type PresenceRequest,
  type ProfileRequest,
  UsergroupPage,
} from "@avazal/schema/chat/api/people";
import {
  ConversationDetail,
  MemberProfile,
} from "@avazal/schema/chat/api/read";
import {
  SEARCH_PAGE,
  SearchPage,
  SearchParams,
} from "@avazal/schema/chat/api/search";
import { Conversation, Member, MemberStatus } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ProfilePhotoRequest } from "@avazal/schema/chat/profile-photo";
import {
  type UsergroupCommand,
  UsergroupWriteResult,
} from "@avazal/schema/chat/usergroups";
import { Schema } from "effect";
import { conversationPath, workspacePath } from "@/chat/api/chat-http";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import { operationRequest } from "./operation-request";

const decodeMembers = Schema.decodeUnknownSync(ConversationMembers);
const decodeProfile = Schema.decodeUnknownSync(MemberProfile);
const encodeSearch = Schema.encodeSync(SearchParams);
const encodeStatus = Schema.encodeSync(MemberStatus);
const encodeDnd = Schema.encodeSync(DndRequest);

export const fetchChannelDirectory = async (
  workspaceId: ChatWorkspaceId,
  query: string
) =>
  requestJson(
    ChannelDirectory,
    `${workspacePath(workspaceId)}/conversations?${new URLSearchParams(query === "" ? {} : { query })}`
  );

export const createChannel = async (
  workspaceId: ChatWorkspaceId,
  body: Partial<CreateChannelRequest> & Pick<CreateChannelRequest, "name">
) =>
  requestJson(
    Conversation,
    `${workspacePath(workspaceId)}/conversations`,
    jsonBody("POST", body)
  );

export const updateConversation = async (
  conversationId: ConversationId,
  body: UpdateConversationRequest
) =>
  requestJson(
    ConversationDetail,
    conversationPath(conversationId),
    jsonBody("PATCH", body)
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
) =>
  requestJson(
    ConversationMembers,
    `${conversationPath(conversationId)}/members`
  );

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
  requestJson(
    ConversationMembers,
    `${conversationPath(conversationId)}/members/${encodeURIComponent(memberId)}`,
    { method: "DELETE" }
  );

export const openDirectMessage = async (
  workspaceId: ChatWorkspaceId,
  memberIds: readonly ExternalId[]
) =>
  requestJson(
    Conversation,
    `${workspacePath(workspaceId)}/dms`,
    jsonBody("POST", { memberIds })
  );

export const DIRECTORY_LIMIT = 1000;

export const fetchDirectoryMembers = async (
  workspaceId: ChatWorkspaceId,
  query: string
) =>
  requestJson(
    Schema.Array(Member),
    `${workspacePath(workspaceId)}/members?${new URLSearchParams({ query, limit: String(DIRECTORY_LIMIT) })}`
  );

export const fetchUsergroups = async (workspaceId: ChatWorkspaceId) =>
  requestJson(UsergroupPage, `${workspacePath(workspaceId)}/usergroups`);

export const fetchAffinity = async (workspaceId: ChatWorkspaceId) =>
  requestJson(Schema.Array(Affinity), `${workspacePath(workspaceId)}/affinity`);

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
  requestJson(
    MemberProfile,
    `${workspacePath(workspaceId)}/members/${encodeURIComponent(memberId)}`
  );

const putMe = async (
  workspaceId: ChatWorkspaceId,
  resource: "status" | "dnd" | "presence" | "profile",
  body: unknown
) =>
  requestJson(
    MemberProfile,
    `${workspacePath(workspaceId)}/me/${resource}`,
    jsonBody("PUT", body)
  );

export const setMyStatus = (
  workspaceId: ChatWorkspaceId,
  status: MemberStatus
) => putMe(workspaceId, "status", encodeStatus(status));

export const setMyDnd = (workspaceId: ChatWorkspaceId, body: DndRequest) =>
  putMe(workspaceId, "dnd", encodeDnd(body));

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
    type: "all",
    threads: false,
    sort: "relevant",
    limit: SEARCH_PAGE,
    ...input,
  });
  return new URLSearchParams(
    Object.entries(encoded).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  );
};

export const searchChat = async (input: SearchInput, signal?: AbortSignal) =>
  requestJson(SearchPage, `/v1/chat/search?${searchParams(input)}`, { signal });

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
