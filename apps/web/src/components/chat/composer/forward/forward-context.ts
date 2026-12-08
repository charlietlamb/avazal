import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";

export interface ForwardValue {
  readonly actions: {
    readonly close: () => void;
    readonly pick: (target: ConversationId | null) => void;
    readonly submit: () => void;
  };
  readonly meta: { readonly message: ChatMessage };
  readonly state: {
    readonly error: string | null;
    readonly submitting: boolean;
    readonly target: ConversationId | null;
    readonly unconfirmed: boolean;
  };
}

export const ForwardContext = createContext<ForwardValue | null>(null);

export const useForward = (): ForwardValue => {
  const value = use(ForwardContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "ForwardContext",
      message: "Forward parts need a forward composer provider",
    });
  }
  return value;
};
