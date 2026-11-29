import type { ChatCapabilities, Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { SharedObject } from "@avazal/schema/shared/api";
import type { QueryClient } from "@tanstack/react-query";
import {
  API_DIRECTORY_BACKEND,
  type DirectoryBackend,
} from "@/chat/directory/directory-backend";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import type { ChatDirectory } from "@/components/chat/shell/chat-context";
import { tasksQuery } from "@/tasks/api/tasks-queries";

const SHARED_CAPABILITIES: ChatCapabilities = {
  presence: "avazal-only",
  typing: "avazal-only",
  readState: "avazal-only",
  threadReadState: "none",
  threads: "all-conversations",
  customEmoji: false,
  scheduleSend: false,
  pins: false,
  bookmarks: false,
  canvases: false,
  lists: true,
  huddles: false,
  linkOut: { label: "Slack" },
};

export const sharedConversation = (object: SharedObject): Conversation => ({
  id: object.conversationId,
  workspaceId: object.workspaceId,
  externalId: ExternalId.make(object.conversationId),
  kind: object.conversationKind,
  name: object.conversationName,
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [{ kind: "list", label: object.title, fileId: object.fileId }],
  huddle: null,
  latestMessageAt: null,
});

export const sharedDirectory = (
  object: SharedObject,
  now: Date
): ChatDirectory => ({
  capabilities: SHARED_CAPABILITIES,
  connectable: [],
  conversations: new Map(),
  emoji: new Map(),
  historyDays: 90,
  me: object.viewerId ?? null,
  members: new Map(),
  now,
  orgs: [],
  ownAppId: null,
  plan: "paid",
  provider: "slack",
  sendingPaused: false,
  withFiles: false,
  workspaceId: object.workspaceId,
  workspaceName: object.workspaceName,
});

export const sharedDirectoryBackend = (
  queryClient: QueryClient,
  surfaces: SurfacesBackend,
  object: SharedObject
): DirectoryBackend => ({
  ...API_DIRECTORY_BACKEND,
  fetchConversationMembers: (conversationId) =>
    queryClient
      .fetchQuery(
        tasksQuery(surfaces, {
          conversationId,
          fileId: object.fileId,
          workspaceId: object.workspaceId,
        })
      )
      .then(({ members }) => ({ members })),
});
