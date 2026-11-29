import type { CanvasCommentThread as Thread } from "@avazal/schema/documents/canvas-comments";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { replyStamp } from "@/chat/chat-time";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { CloseIcon } from "@/components/icons/app-icons";
import { PANE_NOTE, PaneAction } from "@/components/tasks/pane/pane-section";
import { CanvasCommentQuote } from "@/documents/canvas/comments/canvas-comment-quote";
import { CanvasCommentThread } from "@/documents/canvas/comments/canvas-comment-thread";
import { CanvasNewComment } from "@/documents/canvas/comments/canvas-new-comment";
import {
  type CanvasComments,
  type CanvasCommentsTarget,
  useCanvasComments,
} from "@/documents/canvas/comments/use-canvas-comments";
import { inOverlay } from "@/keyboard/use-command-keys";
import { usePaneBar } from "@/panes/frame/pane-header";
import { usePaneId } from "@/panes/pane-context";

const MAX_FACES = 3;
const HEADER_BUTTON = "[&_svg]:size-3.5";
const TITLES = { all: "Comments", new: "New comment", thread: "Thread" };

function ThreadCard({
  onOpen,
  thread,
}: {
  readonly onOpen: () => void;
  readonly thread: Thread;
}) {
  const { members, now } = useChatDirectory();
  return (
    <button
      className="flex w-full flex-col gap-2 rounded-md px-3 py-2.5 text-left outline-none transition-colors duration-fast hover:bg-alpha-4 focus-visible:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-border focus-visible:ring-inset"
      data-canvas-comment-thread={thread.id}
      onClick={onOpen}
      type="button"
    >
      <CanvasCommentQuote className="line-clamp-2" text={thread.text} />
      <span className="flex min-w-0 items-center gap-2">
        <Avatar.Stack>
          {thread.memberIds.slice(0, MAX_FACES).map((memberId) => (
            <ChatAvatar
              key={memberId}
              size="sm"
              speaker={memberSpeaker(members, memberId)}
            />
          ))}
        </Avatar.Stack>
        <span className="shrink-0 font-semibold text-ink-menu text-label tabular-nums leading-4">
          {plural(thread.replyCount, "reply", "replies")}
        </span>
        {thread.latestReplyAt === null ? null : (
          <span className="truncate text-ink-muted text-xs">
            Last reply {replyStamp(thread.latestReplyAt, now)}
          </span>
        )}
      </span>
    </button>
  );
}

function ThreadList({ comments }: { readonly comments: CanvasComments }) {
  return (
    <SidePane.Body className="gap-1 px-2 py-3">
      {comments.failed ? (
        <div
          className="flex items-center justify-between gap-2 px-3"
          role="status"
        >
          <span className={PANE_NOTE}>Couldn’t load comments.</span>
          <PaneAction onClick={comments.retry}>Retry</PaneAction>
        </div>
      ) : null}
      {!(comments.loading || comments.failed) &&
      comments.threads.length === 0 ? (
        <p className={`${PANE_NOTE} px-3`}>
          No comments yet. Hover a section and choose Add comment to start a
          thread.
        </p>
      ) : null}
      {comments.threads.map((thread) => (
        <ThreadCard
          key={thread.id}
          onOpen={() => comments.open(thread.id)}
          thread={thread}
        />
      ))}
    </SidePane.Body>
  );
}

export function CanvasCommentsPane({
  target,
}: {
  readonly target: CanvasCommentsTarget;
}) {
  const comments = useCanvasComments(target);
  const bar = usePaneBar({ compact: true, enabled: usePaneId() !== null });
  const { pane } = comments;
  useKeymap(
    {
      escape: () => {
        comments.close();
        return true;
      },
    },
    { ignore: (event) => event.defaultPrevented || inOverlay(event) }
  );
  return (
    <SidePane
      aria-label="Canvas comments"
      className="border-transparent border-l bg-panel"
      data-canvas-comments-pane
    >
      <SidePane.Header
        className={cn("gap-1", bar.className)}
        data-pane-drag={bar.id ?? undefined}
        size="pane"
      >
        {pane?.view === "all" ? null : (
          <IconButton
            aria-label="All comments"
            className={HEADER_BUTTON}
            onClick={comments.showAll}
            size="lg"
            variant="toolbar"
          >
            <CaretLeftIcon />
          </IconButton>
        )}
        <HeaderBar.Title
          className="min-w-0 flex-1 truncate"
          data-pane-title={bar.id === null ? undefined : ""}
        >
          {TITLES[pane?.view ?? "all"]}
        </HeaderBar.Title>
        {bar.trail ?? (
          <IconButton
            aria-label="Close comments"
            className={HEADER_BUTTON}
            onClick={comments.close}
            size="lg"
            variant="toolbar"
          >
            <CloseIcon />
          </IconButton>
        )}
      </SidePane.Header>
      {pane?.view === "thread" ? (
        <CanvasCommentThread
          comments={comments}
          key={pane.threadId}
          threadId={pane.threadId}
        />
      ) : null}
      {pane?.view === "new" ? (
        <CanvasNewComment
          block={pane.block}
          comments={comments}
          key={pane.block}
        />
      ) : null}
      {pane?.view === "all" ? <ThreadList comments={comments} /> : null}
    </SidePane>
  );
}
