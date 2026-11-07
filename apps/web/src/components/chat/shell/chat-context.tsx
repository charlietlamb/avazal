import {
  type ChatCapabilities,
  type ChatOrg,
  type Conversation,
  DEFAULT_HISTORY_DAYS,
  type HistoryDays,
  type Workspace,
} from "@avazal/schema/chat/chat";
import type {
  ChatProviderId,
  ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatOperations } from "@avazal/schema/chat/operations/operations";
import { createContext, use } from "react";
import type { Members } from "@/chat/directory/chat-directory";
import type { EmojiSet } from "@/chat/emoji/emoji";

export interface ChatDirectory {
  readonly capabilities: ChatCapabilities | null;
  readonly connectable: readonly ChatProviderId[];
  readonly conversations: ReadonlyMap<string, Conversation>;
  readonly emoji: EmojiSet;
  readonly historyDays: HistoryDays;
  readonly me: ExternalId | null;
  readonly members: Members;
  readonly now: Date;
  readonly operations?: ChatOperations;
  readonly orgs: readonly ChatOrg[];
  readonly ownAppId: ExternalId | null;
  readonly plan: Workspace["plan"];
  readonly provider: ChatProviderId | null;
  readonly sendingPaused: boolean;
  readonly withFiles: boolean;
  readonly workspaceId: ChatWorkspaceId | null;
  readonly workspaceName: string | null;
}

const EMPTY: ChatDirectory = {
  capabilities: null,
  connectable: [],
  conversations: new Map(),
  emoji: new Map(),
  historyDays: DEFAULT_HISTORY_DAYS,
  me: null,
  members: new Map(),
  now: new Date(0),
  orgs: [],
  ownAppId: null,
  plan: null,
  provider: null,
  sendingPaused: false,
  withFiles: false,
  workspaceId: null,
  workspaceName: null,
};

export const ChatDirectoryContext = createContext<ChatDirectory>(EMPTY);

export const useChatDirectory = () => use(ChatDirectoryContext);

export const useServiceLabel = () =>
  useChatDirectory().capabilities?.linkOut?.label ?? null;

export const useServiceName = () => useServiceLabel() ?? "The chat service";
