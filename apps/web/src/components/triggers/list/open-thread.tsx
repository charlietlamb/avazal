import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import type { RunEntry } from "@/triggers/trigger-runs";

export function OpenThread({ entry }: { readonly entry: RunEntry }) {
  const source = entry.run?.source;
  if (source?._tag !== "ChatThread") {
    return null;
  }
  return (
    <Link
      className={cn(
        buttonVariants({ size: "compact-sm", variant: "ghost" }),
        "relative text-ink-body"
      )}
      search={validateChatSearch({
        conversation: source.conversationId,
        thread: source.threadRootId,
      })}
      to="/w/chat"
    >
      Open thread
    </Link>
  );
}
