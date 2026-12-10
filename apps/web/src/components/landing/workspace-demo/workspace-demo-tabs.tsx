import { cn } from "@avazal/ui/lib/utils";
import { HashIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { AgentMark } from "@/components/agents/agent-mark";
import { TabFace } from "@/components/tabs/tab-face";
import { ACTIVE_TAB, TAB, TAB_LINK } from "@/components/tabs/tab-styles";

export function WorkspaceDemoTabs({
  channel,
  showChannel,
}: {
  readonly channel: boolean;
  readonly showChannel: boolean;
}) {
  return (
    <div
      className="flex h-9 shrink-0 items-center gap-1 px-1"
      data-workspace-demo-tabs=""
    >
      <div className={cn(TAB, !channel && ACTIVE_TAB)}>
        <span className={TAB_LINK}>
          <TabFace
            active={!channel}
            mark={<AgentMark harness="codex" />}
            title="Custom domains"
          />
        </span>
        {channel ? null : <XIcon className="size-3 shrink-0 text-icon" />}
      </div>
      {showChannel ? (
        <div className={cn(TAB, channel && ACTIVE_TAB)}>
          <span className={TAB_LINK}>
            <TabFace active={channel} mark={<HashIcon />} title="launch" />
          </span>
          {channel ? <XIcon className="size-3 shrink-0 text-icon" /> : null}
        </div>
      ) : null}
      <PlusIcon className="mx-1.5 size-3.5 shrink-0 text-icon" />
    </div>
  );
}
