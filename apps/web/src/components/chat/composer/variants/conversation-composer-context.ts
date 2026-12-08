import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { Snippet } from "@/chat/composer/attachments/use-share-snippet";
import type {
  SurfaceIntent,
  SurfaceKind,
  SurfaceOption,
} from "@/chat/surfaces/surface-command";
import type { ListDraft } from "@/chat/surfaces/use-surface-command";

interface ConversationComposerState {
  readonly list: ListDraft | null;
  readonly picking: boolean;
  readonly scheduled: readonly ScheduledMessage[];
  readonly scheduleEnabled: boolean;
  readonly scheduling: boolean;
  readonly shareFailed: boolean;
  readonly sharing: boolean;
  readonly surface: SurfaceIntent | null;
  readonly surfaceOptions: readonly SurfaceOption[];
}

interface ConversationComposerActions {
  readonly cancelScheduled: (item: ScheduledMessage) => void;
  readonly chooseSurface: (kind: SurfaceKind) => void;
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
    throw new MissingProvider({
      provider: "ConversationComposerContext",
      message: "This part needs a conversation composer provider",
    });
  }
  return value;
};
