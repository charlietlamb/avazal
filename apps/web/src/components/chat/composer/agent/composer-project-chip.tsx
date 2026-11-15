import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { cn } from "@avazal/ui/lib/utils";
import { FolderSimpleIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerTargetMenu } from "@/components/chat/composer/agent/composer-target-menu";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";

const CHIP =
  "fade-in-0 flex h-6 min-w-0 shrink animate-in items-center gap-1.5 rounded-sm px-1.5 font-mono text-2xs text-ink-secondary duration-150";

export function ComposerProjectChip({
  agent,
}: {
  readonly agent: ComposerAgentValue;
}) {
  const chip = useRef<HTMLButtonElement>(null);
  const { menu, selected } = agent.state;
  const target = selected?.target;
  if (selected === undefined || target === null || target === undefined) {
    return null;
  }
  const label = HARNESS_INFO[selected.harness].targetLabel;
  const icon = <FolderSimpleIcon aria-hidden className="shrink-0 text-icon" />;
  if (selected.targets.length < 2) {
    return (
      <span className={CHIP} data-agent-project="" title={label}>
        {icon}
        <span className="truncate">{target.label}</span>
      </span>
    );
  }
  const open = menu === "projects";
  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${label}: ${target.label}`}
        className={cn(
          CHIP,
          "outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/40 aria-expanded:bg-alpha-8"
        )}
        data-agent-project=""
        onClick={agent.actions.projects}
        onMouseDown={keepFocus}
        ref={chip}
        type="button"
      >
        {icon}
        <span className="truncate">{target.label}</span>
        <CaretDownIcon className="shrink-0 text-icon" strokeWidth="1.6" />
      </button>
      {open ? (
        <ComposerTargetMenu agent={agent} anchor={chip} nested={false} />
      ) : null}
    </>
  );
}
