import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { createContext, use } from "react";
import { fetchWorkspaces } from "@/chat/api/chat-api";
import { fetchChannelDirectory } from "@/chat/api/directory-api";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export const Level = Schema.Literal("view", "reply", "manage");
export type Level = typeof Level.Type;

export const ShareRef = Schema.Union(
  Schema.TaggedStruct("MailThread", { id: Schema.String }),
  Schema.TaggedStruct("Contact", { id: Schema.String }),
  Schema.TaggedStruct("CalendarEvent", { id: Schema.String })
);
export type ShareRef = typeof ShareRef.Type;

export const Grantee = Schema.Union(
  Schema.TaggedStruct("Person", { userId: Schema.String }),
  Schema.TaggedStruct("Conversation", { conversationId: Schema.String }),
  Schema.TaggedStruct("Organization", {})
);
export type Grantee = typeof Grantee.Type;

export const GrantAudience = Schema.Union(
  Schema.TaggedStruct("Person", {
    userId: Schema.String,
    name: Schema.String,
    email: Schema.String,
    image: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("Conversation", {
    conversationId: Schema.String,
    name: Schema.String,
    kind: Schema.String,
    memberCount: Schema.Number,
  }),
  Schema.TaggedStruct("Organization", {
    name: Schema.String,
    memberCount: Schema.Number,
  })
);
export type GrantAudience = typeof GrantAudience.Type;

export const Grant = Schema.Struct({
  id: Schema.String,
  ref: ShareRef,
  to: GrantAudience,
  level: Level,
  sharedBy: Schema.NullOr(
    Schema.Struct({ userId: Schema.String, name: Schema.String })
  ),
  createdAt: Schema.DateTimeUtc,
  card: Schema.NullOr(Schema.Struct({ url: Schema.String })),
});
export type Grant = typeof Grant.Type;

const ObjectAccess = Schema.Struct({
  level: Level,
  canShare: Schema.Boolean,
});

export const GrantList = Schema.Struct({
  access: ObjectAccess,
  grants: Schema.Array(Grant),
});
export type GrantList = typeof GrantList.Type;

interface ShareRequest {
  readonly card: boolean;
  readonly level: Level;
  readonly ref: ShareRef;
  readonly to: Grantee;
}

export interface ShareCandidates {
  readonly channels: readonly {
    readonly conversationId: string;
    readonly name: string;
    readonly memberCount: number;
    readonly external: boolean;
  }[];
  readonly me: string | null;
  readonly organization: { readonly name: string; readonly size: number };
  readonly people: readonly {
    readonly userId: string;
    readonly name: string;
    readonly email: string;
    readonly image: string | null;
  }[];
}

const encodeRef = Schema.encodeSync(ShareRef);
const encodeGrantee = Schema.encodeSync(Grantee);

const fetchGrants = (ref: ShareRef, signal?: AbortSignal) =>
  requestJson(
    GrantList,
    `/v1/access/grants?${new URLSearchParams({ kind: ref._tag, id: ref.id })}`,
    { signal }
  );

const share = (request: ShareRequest) =>
  requestJson(
    Grant,
    "/v1/access/grants",
    jsonBody("POST", {
      ref: encodeRef(request.ref),
      to: encodeGrantee(request.to),
      level: request.level,
      card: request.card,
    })
  );

const revoke = async (grantId: string) => {
  await request(`/v1/access/grants/${encodeURIComponent(grantId)}`, {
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
    me: session.data?.user.id ?? null,
    organization: {
      name: organization?.name ?? "",
      size: members.length,
    },
    people: members.map((member) => ({
      userId: member.userId,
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
