import type { ChatEmoji } from "@avazal/schema/chat";
import type {
  ActivityPage,
  ConversationDetail,
  MessagePage,
  SidebarPage,
  ThreadPage,
  ThreadsPage,
  WorkspaceConnection,
} from "@avazal/schema/chat-api";
import type { ChatProviderId } from "@avazal/schema/chat-ids";
import type { ShownActivityTab } from "@/chat/chat-view";
import type { OlderMessages } from "@/chat/use-older-messages";

export interface Slot<T> {
  readonly data: T | null;
  readonly failure?: LoadFailure | null;
  readonly loading: boolean;
  readonly missing: boolean;
}

export interface LoadFailure {
  readonly error: unknown;
  readonly retry: () => void;
}

export interface ChatData {
  readonly activity: Slot<ActivityPage>;
  readonly activityCounts: Readonly<Record<ShownActivityTab, number | null>>;
  readonly connectable: readonly ChatProviderId[] | null;
  readonly connection: Slot<WorkspaceConnection>;
  readonly detail: ConversationDetail | null;
  readonly emoji: readonly ChatEmoji[];
  readonly linking: boolean;
  readonly messages: Slot<MessagePage>;
  readonly older: OlderMessages;
  readonly sidebar: Slot<SidebarPage>;
  readonly thread: Slot<ThreadPage>;
  readonly threadImporting: boolean;
  readonly threads: Slot<ThreadsPage>;
  readonly workspaces: readonly WorkspaceConnection[];
  readonly workspacesFailure: LoadFailure | null;
}

export const slot = <T>(
  data: T | null | undefined,
  loading = false,
  missing = false,
  failure: LoadFailure | null = null
): Slot<T> => ({ data: data ?? null, loading, missing, failure });
