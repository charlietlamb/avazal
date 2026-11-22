import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SurfaceCreate } from "@avazal/schema/chat/surfaces";
import { createContext, use } from "react";
import type { Snippet } from "@/chat/composer/attachments/use-share-snippet";

interface ConversationComposerState {
  readonly picking: boolean;
  readonly scheduled: readonly ScheduledMessage[];
  readonly scheduleEnabled: boolean;
  readonly scheduling: boolean;
  readonly shareFailed: boolean;
  readonly sharing: boolean;
  readonly surface: SurfaceCreate | null;
}

interface ConversationComposerActions {
  readonly cancelScheduled: (item: ScheduledMessage) => void;
  readonly editScheduled: (item: ScheduledMessage) => void;
  readonly schedule: (sendAt: Date) => void;
  readonly sendScheduledNow: (item: ScheduledMessage) => void;
  readonly share: (snippet: Snippet) => void;
}

interface ConversationComposerMeta {
  readonly alsoSendLabel: string;
  readonly threadRootId: ExternalId | null;
}

export interface ConversationComposerValue {
  readonly actions: ConversationComposerActions;
  readonly meta: ConversationComposerMeta;
  readonly state: ConversationComposerState;
}

export const ConversationComposerContext =
  createContext<ConversationComposerValue | null>(null);

export const useConversationComposer = (): ConversationComposerValue => {
  const value = use(ConversationComposerContext);
  if (value === null) {
    throw new Error("This part needs a conversation composer provider");
  }
  return value;
};
