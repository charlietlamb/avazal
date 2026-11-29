import type { ExternalId } from "@avazal/schema/chat/ids";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import {
  type CommentsPane,
  commentsPaneOf,
  commentsParam,
} from "@/documents/canvas/comments/comments-pane-search";
import { usePaneId } from "@/panes/pane-context";
import { animateLayout } from "@/panes/pane-motion";
import {
  closePane,
  hasPaneGrid,
  openCommentsPane,
  useCommentsSplit,
} from "@/panes/pane-store";

const splitPaneOf = (href: string, fileId: ExternalId) => {
  const search = parseChatSearch(new URL(href, "http://pane").search);
  const panel = conversationPanel(search);
  return panel.kind === "canvas" && panel.fileId === fileId
    ? commentsPaneOf(search)
    : null;
};

/* Canvas comments live in the `comments` param. With a pane grid they open in
   their own split pane beside the canvas; inside that pane, views navigate it
   and closing closes it. Without a grid they sit in the card's side pane. */
export function useCommentsPane(fileId: ExternalId) {
  const navigate = useNavigate();
  const router = useRouter();
  const paneId = usePaneId();
  const own = commentsPaneOf(useSearch({ strict: false }));
  const split = useCommentsSplit();
  const splitPane = split === null ? null : splitPaneOf(split.href, fileId);
  const patch = (pane: CommentsPane | null) => (prev: object) => ({
    ...prev,
    comments: commentsParam(pane),
  });
  const navigateTo = (pane: CommentsPane | null) =>
    navigate({ to: ".", search: patch(pane), replace: true });
  const show = (pane: CommentsPane | null) => {
    if (paneId !== null && own !== null) {
      if (pane === null) {
        animateLayout(() => closePane(paneId));
      } else {
        navigateTo(pane);
      }
      return;
    }
    if (!hasPaneGrid()) {
      navigateTo(pane);
      return;
    }
    if (pane === null) {
      if (split !== null) {
        animateLayout(() => closePane(split.id));
      }
      return;
    }
    const { href } = router.buildLocation({
      to: ".",
      search: patch(pane),
    } as Parameters<typeof router.buildLocation>[0]);
    const origin = document.activeElement;
    animateLayout(() => openCommentsPane(href, origin));
  };
  return { inline: own, pane: own ?? splitPane, show };
}
