import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";

export function ChatLink({
  to,
  ...props
}: { readonly to: ChatView } & Omit<ComponentProps<"a">, "href">) {
  return <Link search={patchChatSearch(to)} to="." {...props} />;
}
