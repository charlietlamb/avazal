import { cn } from "@avazal/ui/lib/utils";
import type { ChatView } from "@/chat/chat-view";
import { ActivityIcon, ThreadsIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

export function ChatHomeTab({ view }: { readonly view: ChatView }) {
  const threads = view.kind === "threads";
  const active = view.kind !== "conversation";
  return (
    <ChatLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-md bg-tab pr-2.5 pl-2 text-ink-muted text-label leading-4 outline-none transition-surface hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:text-icon",
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:text-ink [&_svg]:text-ink"
      )}
      to={threads ? { kind: "threads" } : { kind: "activity", tab: "all" }}
    >
      {threads ? <ThreadsIcon /> : <ActivityIcon />}
      {threads ? "Threads" : "Activity"}
    </ChatLink>
  );
}
