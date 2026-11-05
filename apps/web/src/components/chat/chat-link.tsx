import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { patchChatSearch } from "@/chat/chat-search-patches";
import type { ChatView } from "@/chat/chat-view";
import { PRESS_NAVIGATE } from "@/lib/press-navigation";

export function ChatLink({
  to,
  ...props
}: { readonly to: ChatView } & Omit<ComponentProps<"a">, "href">) {
  return (
    <Link search={patchChatSearch(to)} to="." {...PRESS_NAVIGATE} {...props} />
  );
}
