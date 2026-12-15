import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { DesktopIcon } from "@phosphor-icons/react";
import { optionChoice } from "@/agents/composer/agent-choices";
import type { NoticeAction } from "@/agents/composer/route-notice";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";

const TONE = {
  Offline: { bar: "bg-attention-surface", icon: "text-attention" },
  Browser: { bar: "bg-alpha-4", icon: "text-icon" },
} as const;

function NoticeButton({
  action,
  agent,
}: {
  readonly action: NoticeAction;
  readonly agent: ComposerAgentValue;
}) {
  if (action._tag === "Open") {
    return (
      <a
        className={buttonVariants({ size: "compact-sm", variant: "hairline" })}
        href={action.url}
        rel="noopener noreferrer"
        target="_blank"
      >
        {action.label}
      </a>
    );
  }
  return (
    <Button
      onClick={() =>
        agent.actions.choose(
          optionChoice(action.option, agent.state.picks).pick
        )
      }
      size="compact-sm"
      type="button"
      variant="hairline"
    >
      {action.label}
    </Button>
  );
}

export function RouteNoticeBar({
  agent,
}: {
  readonly agent: ComposerAgentValue;
}) {
  const { notice } = agent.state;
  if (notice === null) {
    return null;
  }
  const tone = TONE[notice._tag];
  return (
    <div
      className={cn(
        "flex min-h-10 items-center gap-2.5 border-border-subtle border-t py-2 pr-2.5 pl-4",
        tone.bar
      )}
      data-route-notice={notice._tag}
      role="status"
    >
      <DesktopIcon
        aria-hidden="true"
        className={cn("size-3.5 shrink-0", tone.icon)}
      />
      <p className="min-w-0 flex-1 text-ink-body text-xs leading-4">
        {notice.text}
      </p>
      {notice.action === null ? null : (
        <NoticeButton action={notice.action} agent={agent} />
      )}
    </div>
  );
}
