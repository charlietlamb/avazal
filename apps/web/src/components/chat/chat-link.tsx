import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";

export function ChatLink({
  to,
  ...props
}: { readonly to: ChatView } & Omit<ComponentProps<"a">, "href">) {
  return (
    <Link search={patchChatSearch(to)} to="." {...PRESS_NAVIGATE} {...props} />
  );
}
