import { useRef } from "react";
import type { NewRun } from "@/agents/use-new-run";
import type { RunCaptains } from "@/agents/use-run-captains";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";
import { NewRunCaptainMenu } from "@/components/agents/new-run/new-run-captain-menu";
import { AGENT_CHIP_BUTTON } from "@/components/chat/composer/agent/agent-chip";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { CaretDownIcon } from "@/components/chat/composer/frame/composer-icons";

export function NewRunCaptain({
  agent,
  captains,
  form,
}: {
  readonly agent: NewRun["agent"];
  readonly captains: RunCaptains;
  readonly form: NewRun["form"];
}) {
  const chip = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  if (!captains.available) {
    return null;
  }
  const open = agent.state.menu === "captains";
  return (
    <form.Field name="captainId">
      {(field) => {
        const chosen = captains.list.find(
          (captain) => captain.id === field.state.value
        );
        return (
          <>
            <button
              aria-expanded={open}
              aria-haspopup="listbox"
              aria-label={`Captain: ${chosen?.name ?? "none"}`}
              className={AGENT_CHIP_BUTTON}
              onClick={(event) => {
                if (!open) {
                  const active = document.activeElement;
                  returnTo.current =
                    active instanceof HTMLElement
                      ? active
                      : event.currentTarget;
                }
                agent.actions.captains();
              }}
              onMouseDown={keepFocus}
              ref={chip}
              type="button"
            >
              {chosen === undefined ? null : <CaptainAvatar captain={chosen} />}
              <span className="truncate">{chosen?.name ?? "No captain"}</span>
              <CaretDownIcon className="shrink-0 text-icon" strokeWidth="1.6" />
            </button>
            {open ? (
              <NewRunCaptainMenu
                anchor={chip}
                captains={captains.list}
                chosen={chosen?.id ?? null}
                onChoose={(captainId) => {
                  field.handleChange(captainId);
                  agent.actions.close();
                }}
                onClose={agent.actions.close}
                place={captains.place}
                restoreFocus={() => returnTo.current?.focus()}
              />
            ) : null}
          </>
        );
      }}
    </form.Field>
  );
}
