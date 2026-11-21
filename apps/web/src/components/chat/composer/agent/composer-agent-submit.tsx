import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useRef } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerAgentMenu } from "@/components/chat/composer/agent/composer-agent-menu";
import { ComposerProjectChip } from "@/components/chat/composer/agent/composer-project-chip";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";

const HALF =
  "flex h-6 items-center gap-1.5 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default";

export function ComposerAgentSubmit({
  agent,
  children,
  onSubmit,
  ready,
}: {
  readonly agent: ComposerAgentValue;
  readonly children?: ReactNode;
  readonly onSubmit: () => void;
  readonly ready: boolean;
}) {
  const pill = useRef<HTMLSpanElement>(null);
  const { menu, selected } = agent.state;
  const picking = menu === "agents" || menu === "targets";
  if (selected === undefined) {
    return null;
  }
  return (
    <span className="layout-end flex min-w-0 items-center gap-1.5">
      <ComposerProjectChip agent={agent} />
      {children}
      <span
        className="fade-in-0 flex h-6 shrink-0 animate-in items-center rounded-sm bg-selected text-ink ring-1 ring-border ring-inset duration-150"
        data-agent-submit=""
        ref={pill}
      >
        <button
          aria-expanded={picking}
          aria-haspopup="listbox"
          aria-label={`Agent: ${selected.name}`}
          className={cn(
            HALF,
            "rounded-l-sm pr-1.5 pl-1.5 hover:bg-alpha-4 aria-expanded:bg-alpha-8"
          )}
          onClick={picking ? agent.actions.close : agent.actions.open}
          onMouseDown={keepFocus}
          type="button"
        >
          <AgentMark harness={selected.harness} />
          {selected.name}
          <CaretDownIcon className="text-icon" strokeWidth="1.6" />
        </button>
        <span aria-hidden className="h-3 w-px shrink-0 bg-border" />
        <button
          aria-keyshortcuts="Enter"
          className={cn(
            HALF,
            "rounded-r-sm pr-1.5 pl-2 hover:bg-alpha-4 disabled:text-ink-faint disabled:hover:bg-transparent"
          )}
          disabled={!ready}
          onClick={onSubmit}
          onMouseDown={keepFocus}
          type="button"
        >
          Start
          <Kbd aria-hidden variant="inline">
            ↵
          </Kbd>
        </button>
        <ComposerAgentMenu agent={agent} anchor={pill} />
      </span>
    </span>
  );
}
