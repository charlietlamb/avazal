import { useRouter } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import { usePaneId } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { hasPaneGrid, openThreadPane } from "@/panes/pane-store";
import { threadPlace } from "@/panes/thread-placement";

export const opensThread = (view: ChatView) =>
  view.kind === "conversation" && view.threadId !== null;

type Motion = (update: () => void) => void;

const instant: Motion = (update) => update();

/* Opens a thread in the tab's thread pane, through `motion` so pointer opens
   can animate, and into focus unless `focus` is off. False where there is no
   pane grid, so the caller navigates and the thread opens inside the card as
   before. */
export function useOpenThread({
  focus = true,
  motion = instant,
}: {
  readonly focus?: boolean;
  readonly motion?: Motion;
} = {}) {
  const router = useRouter();
  const card = usePaneId() ?? MAIN_PANE;
  return (view: ChatView, origin: Element | null = document.activeElement) => {
    if (!(opensThread(view) && hasPaneGrid())) {
      return false;
    }
    const { href } = router.buildLocation({
      to: ".",
      search: patchChatSearch(view),
    } as Parameters<typeof router.buildLocation>[0]);
    const source = { card, place: threadPlace(router.state.location.href) };
    let opened = false;
    motion(() => {
      opened = openThreadPane(href, origin, source, { focus }) !== null;
    });
    return opened;
  };
}
