import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  useCurrentMessage,
  useMessageActions,
} from "@/components/chat/message-actions-context";

const TONE: Record<ButtonTone, string> = {
  primary:
    "bg-action-primary text-primary-foreground shadow-action hover:brightness-110",
  danger:
    "bg-action-danger text-primary-foreground shadow-action hover:brightness-110",
  default: "text-ink shadow-line hover:bg-alpha-4",
};

const SIZE = {
  md: "h-6.5 rounded-sm px-2.5",
  sm: "h-5.5 rounded-item px-2",
} as const;

export const isOwnApp = (message: ChatMessage, ownAppId: string | null) =>
  ownAppId !== null &&
  message.author._tag === "App" &&
  message.author.appId === ownAppId;

export function BlockButton({
  button,
  size = "md",
}: {
  readonly button: AppButton;
  readonly size?: keyof typeof SIZE;
}) {
  const { capabilities, ownAppId } = useChatDirectory();
  const target = useCurrentMessage();
  const value = useMessageActions();
  const [pending, setPending] = useState(false);
  const className = cn(
    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium text-xs leading-4 outline-none transition-[background-color,filter,opacity] focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60",
    SIZE[size],
    TONE[button.tone]
  );
  if (button.url !== null) {
    return (
      <a
        className={className}
        href={button.url}
        rel="noreferrer"
        target="_blank"
      >
        {button.label} ↗
      </a>
    );
  }
  if (target === null || value === null) {
    return <span className={className}>{button.label}</span>;
  }
  const { message } = target;
  const { action } = button;
  if (action !== null && isOwnApp(message, ownAppId)) {
    return (
      <button
        className={className}
        disabled={pending}
        onClick={() => {
          setPending(true);
          value.actions
            .runAction(message, action)
            .catch(() => undefined)
            .finally(() => setPending(false));
        }}
        type="button"
      >
        {button.label}
      </button>
    );
  }
  if (capabilities?.linkOut) {
    return (
      <button
        className={className}
        onClick={() => value.actions.openInProvider(message)}
        type="button"
      >
        {button.label}
      </button>
    );
  }
  return <span className={className}>{button.label}</span>;
}
