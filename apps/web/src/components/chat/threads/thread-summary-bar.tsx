import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useThreadPrefetch } from "@/chat/channels/use-thread-prefetch";
import { replyStamp } from "@/chat/chat-time";
import { replierSpeaker } from "@/chat/directory/chat-directory";
import { ThreadSummaryAgents } from "@/components/chat/agent-status/thread-summary-agents";
import type { AgentStatusView } from "@/components/chat/agent-status/use-agent-status-views";
import { ChevronRightIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useMessageThread } from "@/components/chat/message/message-context";
import { useMessageRuns } from "@/components/chat/message/message-signals";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";
import type { ThreadMark } from "@/panes/pane-store";

const MAX_FACES = 3;

const LINK =
  "group/thread -ml-1 flex h-5.5 w-full shrink-0 items-center gap-2 rounded-md pr-2 pl-1 outline-none hover:bg-alpha-4 data-open:bg-alpha-4 hover:ring-1 hover:ring-border hover:ring-inset focus-visible:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-border focus-visible:ring-inset";

const SLOT =
  "col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap";

export function ThreadSummaryBar({
  agents,
  message,
  thread,
}: {
  readonly agents: readonly AgentStatusView[];
  readonly message: ChatMessage;
  readonly thread: ChatMessage["thread"];
}) {
  const { members, now } = useChatDirectory();
  const replies = thread?.replyCount ?? 0;
  const lastReply =
    thread?.latestReplyAt == null
      ? null
      : `Last reply ${replyStamp(thread.latestReplyAt, now)}`;
  const runs = useMessageRuns(message);
  const run = replies <= runs.length ? runs.at(0) : undefined;
  return (
    <ThreadLink
      mark={useMessageThread()}
      message={message}
      run={run}
      thread={thread}
    >
      {replies === 0 ? null : (
        <>
          <Avatar.Stack>
            {thread?.replyMemberIds.slice(0, MAX_FACES).map((memberId) => (
              <ChatAvatar
                key={memberId}
                size="sm"
                speaker={replierSpeaker(members, thread, memberId)}
              />
            ))}
          </Avatar.Stack>
          <span className="shrink-0 font-semibold text-ink-menu text-label tabular-nums leading-4">
            {plural(replies, "reply", "replies")}
          </span>
        </>
      )}
      <span className="grid min-w-0 text-xs">
        <span
          className={cn(
            SLOT,
            "text-ink-muted group-hover/thread:invisible group-focus-visible/thread:invisible group-data-open/thread:invisible"
          )}
        >
          {agents.length === 0 ? (
            <span className="truncate">{lastReply}</span>
          ) : (
            <ThreadSummaryAgents agents={agents} />
          )}
        </span>
        <span
          className={cn(
            SLOT,
            "invisible text-ink-muted group-hover/thread:visible group-focus-visible/thread:visible group-data-open/thread:visible"
          )}
        >
          {run === undefined ? "View thread" : "View run"}
          <ChevronRightIcon />
        </span>
      </span>
    </ThreadLink>
  );
}

function ThreadLink({
  children,
  mark,
  message,
  run,
  thread,
}: {
  readonly children: ReactNode;
  readonly mark: ThreadMark;
  readonly message: ChatMessage;
  readonly run: RunView | undefined;
  readonly thread: ChatMessage["thread"];
}) {
  const rootId = thread?.rootId ?? message.id;
  const warm = useThreadPrefetch(message.conversationId, rootId);
  return run === undefined ? (
    <ChatLink
      className={cn(LINK, mark === "fading" && "transition-colors ease-out")}
      data-open={mark === "open" ? "" : undefined}
      onFocus={warm}
      onPointerEnter={warm}
      to={{
        kind: "conversation",
        conversationId: message.conversationId,
        threadId: rootId,
      }}
    >
      {children}
    </ChatLink>
  ) : (
    <RunLink className={LINK} run={run.id}>
      {children}
    </RunLink>
  );
}

function RunLink({
  children,
  className,
  run,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly run: AgentRunId;
}) {
  const openRun = useRunLinkClick(run);
  return (
    <Link className={className} search={{ run }} to="/w/agents" {...openRun}>
      {children}
    </Link>
  );
}
