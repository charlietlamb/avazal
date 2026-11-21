import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { useRef } from "react";
import {
  AGENT_CHIP,
  AGENT_CHIP_BUTTON,
} from "@/components/chat/composer/agent/agent-chip";
import type { ComposerAgentValue } from "@/components/chat/composer/agent/composer-agent-context";
import { ComposerTargetMenu } from "@/components/chat/composer/agent/composer-target-menu";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";

function Slash() {
  return (
    <span aria-hidden className="shrink-0 text-ink-ghost text-label">
      /
    </span>
  );
}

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
  if (selected.targets.length < 2) {
    return (
      <>
        <Slash />
        <span className={AGENT_CHIP} data-agent-project="" title={label}>
          <span className="truncate">{target.label}</span>
        </span>
      </>
    );
  }
  const open = menu === "projects";
  return (
    <>
      <Slash />
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${label}: ${target.label}`}
        className={AGENT_CHIP_BUTTON}
        data-agent-project=""
        onClick={agent.actions.projects}
        onMouseDown={keepFocus}
        ref={chip}
        type="button"
      >
        <span className="truncate">{target.label}</span>
        <CaretDownIcon className="shrink-0 text-icon" strokeWidth="1.6" />
      </button>
      {open ? (
        <ComposerTargetMenu agent={agent} anchor={chip} nested={false} />
      ) : null}
    </>
  );
}
