import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import { Link, useRouter } from "@tanstack/react-router";
import { useMessageRuns } from "@/agents/use-message-runs";
import { AgentMark } from "@/components/agents/agent-mark";
import { ChevronRightIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { isPlainClick } from "@/lib/input/plain-click";
import { openRunPane } from "@/panes/pane-store";

const BUSY = new Set<RunView["state"]>(["queued", "working"]);

const SLOT =
  "col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap";

function RunLine({ run }: { readonly run: RunView }) {
  const router = useRouter();
  const needsYou = run.state === "needs_input";
  return (
    <Link
      className="group/run -ml-1 flex h-5.5 w-fit max-w-full items-center gap-1.5 rounded-md pr-2 pl-1 text-xs outline-none hover:bg-alpha-4 hover:ring-1 hover:ring-border hover:ring-inset focus-visible:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-border focus-visible:ring-inset"
      data-run-line={run.id}
      onClick={(event) => {
        if (!isPlainClick(event)) {
          return;
        }
        const { href } = router.buildLocation({
          to: "/agents",
          search: { run: run.id },
        });
        if (openRunPane(href, event.currentTarget) !== null) {
          event.preventDefault();
        }
      }}
      search={{ run: run.id }}
      to="/agents"
    >
      <AgentMark harness={run.harness} />
      <span className="shrink-0 font-medium text-ink-menu">
        {HARNESS_INFO[run.harness].name}
      </span>
      <span className="grid min-w-0">
        <span
          className={cn(
            SLOT,
            needsYou ? "font-medium text-ink" : "text-ink-muted",
            "group-hover/run:invisible group-focus-visible/run:invisible"
          )}
        >
          {BUSY.has(run.state) ? (
            <RingSpinner
              className="text-ink-faint"
              size={10}
              strokeWidth={1.6}
            />
          ) : null}
          <span className="truncate">{STATE_LABEL[run.state]}</span>
        </span>
        <span
          className={cn(
            SLOT,
            "invisible text-ink-muted group-hover/run:visible group-focus-visible/run:visible"
          )}
        >
          Open in Agents
          <ChevronRightIcon className="size-3" />
        </span>
      </span>
    </Link>
  );
}

export function MessageRuns() {
  const { message } = useMessage().state;
  const runs = useMessageRuns(message);
  if (runs.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col">
      {runs.map((run) => (
        <RunLine key={run.id} run={run} />
      ))}
    </div>
  );
}
