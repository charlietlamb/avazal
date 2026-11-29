import {
  GRANTS_PATH,
  Grant,
  GrantList,
  GrantsQuery,
  ShareInput,
} from "@avazal/schema/access/api";
import type { GrantId } from "@avazal/schema/access/ids";
import type { ShareableRef } from "@avazal/schema/access/object-ref";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { UserId } from "@avazal/schema/principal";
import { Schema } from "effect";
import { createContext, use } from "react";
import { fetchWorkspaces } from "@/chat/api/chat-api";
import { fetchChannelDirectory } from "@/chat/api/directory-api";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export interface ShareCandidates {
  readonly channels: readonly {
    readonly conversationId: ConversationId;
    readonly name: string;
    readonly memberCount: number;
    readonly external: boolean;
  }[];
  readonly me: UserId | null;
  readonly organization: { readonly name: string; readonly size: number };
  readonly people: readonly {
    readonly userId: UserId;
    readonly name: string;
    readonly email: string;
    readonly image: string | null;
  }[];
}

const encodeQuery = Schema.encodeSync(GrantsQuery);
const encodeShare = Schema.encodeSync(ShareInput);

const fetchGrants = (ref: ShareableRef, signal?: AbortSignal) =>
  requestJson(
    GrantList,
    `${GRANTS_PATH}?${new URLSearchParams(encodeQuery(ref))}`,
    { signal }
  );

const share = (input: ShareInput) =>
  requestJson(Grant, GRANTS_PATH, jsonBody("POST", encodeShare(input)));

const revoke = async (grantId: GrantId) => {
  await request(`${GRANTS_PATH}/${encodeURIComponent(grantId)}`, {
    method: "DELETE",
  });
};

const channelsOf = async (workspaceId: ChatWorkspaceId) => {
  const directory = await fetchChannelDirectory(workspaceId, "");
  return directory.channels.map((channel) => ({
    conversationId: channel.conversation.id,
    name: channel.conversation.name ?? "",
    memberCount: channel.memberCount,
    external: channel.conversation.shared === "external",
  }));
};

const fetchCandidates = async (
  signal?: AbortSignal
): Promise<ShareCandidates> => {
  const [organization, session, workspaces] = await Promise.all([
    unwrap(authClient.organization.getFullOrganization()),
    authClient.getSession(),
    fetchWorkspaces(signal),
  ]);
  const channels = await Promise.all(
    workspaces.map((connection) => channelsOf(connection.workspace.id))
  );
  const members = organization?.members ?? [];
  return {
    me: session.data ? UserId.make(session.data.user.id) : null,
    organization: {
      name: organization?.name ?? "",
      size: members.length,
    },
    people: members.map((member) => ({
      userId: UserId.make(member.userId),
      name: member.user.name,
      email: member.user.email,
      image: member.user.image ?? null,
    })),
    channels: channels.flat(),
  };
};

const API_SHARE_BACKEND = {
  fetchCandidates,
  fetchGrants,
  revoke,
  share,
};

export type ShareBackend = typeof API_SHARE_BACKEND;

export const ShareBackendContext =
  createContext<ShareBackend>(API_SHARE_BACKEND);

export const useShareBackend = () => use(ShareBackendContext);
