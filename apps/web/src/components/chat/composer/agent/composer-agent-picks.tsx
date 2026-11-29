import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { accessTone } from "@/agents/agent-labels";
import { AgentMark } from "@/components/agents/agent-mark";
import { AGENT_CHIP_BUTTON } from "@/components/chat/composer/agent/agent-chip";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentMenu } from "@/components/chat/composer/agent/composer-agent-menu";
import { ComposerProjectChip } from "@/components/chat/composer/agent/composer-project-chip";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";

export function ComposerAgentPicks({
  agent,
}: {
  readonly agent: ComposerAgentValue;
}) {
  const picks = useRef<HTMLSpanElement>(null);
  const { menu, selected } = agent.state;
  if (selected === undefined) {
    return null;
  }
  const picking = menu === "agents" || menu === "targets";
  const offline = accessTone(selected.access) === "neutral";
  return (
    <span className="flex min-w-0 items-center" data-agent-picks="" ref={picks}>
      <button
        aria-expanded={picking}
        aria-haspopup="listbox"
        aria-label={`Agent: ${selected.name}${offline ? ", offline" : ""}`}
        className={cn(AGENT_CHIP_BUTTON, "shrink-0 font-medium text-ink")}
        onClick={picking ? agent.actions.close : agent.actions.open}
        onMouseDown={keepFocus}
        type="button"
      >
        <AgentMark harness={selected.harness} />
        {selected.name}
        {offline ? <Badge.Dot data-offline="" tone="neutral" /> : null}
        <CaretDownIcon className="text-icon" strokeWidth="1.6" />
      </button>
      <ComposerProjectChip agent={agent} />
      <ComposerAgentMenu agent={agent} anchor={picks} />
    </span>
  );
}
