import { useRouter } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import { openThreadPane } from "@/panes/pane-store";

export const opensThread = (view: ChatView) =>
  view.kind === "conversation" && view.threadId !== null;

/* Opens a thread in the tab's thread pane. False where there is no pane grid,
   so the caller navigates and the thread opens inside the card as before. */
export function useOpenThread() {
  const router = useRouter();
  return (view: ChatView) => {
    if (
      !opensThread(view) ||
      document.querySelector("[data-pane-grid]") === null
    ) {
      return false;
    }
    const { href } = router.buildLocation({
      to: ".",
      search: patchChatSearch(view),
    } as Parameters<typeof router.buildLocation>[0]);
    openThreadPane(href);
    return true;
  };
}
