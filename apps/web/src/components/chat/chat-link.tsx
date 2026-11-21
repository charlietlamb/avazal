import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import { isPlainClick } from "@/lib/input/plain-click";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";
import { animateLayout } from "@/panes/pane-motion";
import { opensThread, useOpenThread } from "@/panes/use-open-thread";

export function ChatLink({
  onClick,
  to,
  ...props
}: { readonly to: ChatView } & Omit<ComponentProps<"a">, "href">) {
  const openThread = useOpenThread({ motion: animateLayout });
  /* Threads open in a pane on the click, so they skip press-to-navigate. */
  const thread = opensThread(to);
  return (
    <Link
      search={patchChatSearch(to)}
      to="."
      {...(thread ? {} : PRESS_NAVIGATE)}
      onClick={(event) => {
        onClick?.(event);
        if (
          thread &&
          !event.defaultPrevented &&
          isPlainClick(event) &&
          openThread(to, event.currentTarget)
        ) {
          event.preventDefault();
        }
      }}
      {...props}
    />
  );
}
