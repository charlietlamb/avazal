import type {
  AgentChoice,
  AgentHandoffMode,
} from "@avazal/schema/tasks/agent-claim";
import { Button } from "@avazal/ui/components/buttons/button";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { CaretDownIcon } from "@phosphor-icons/react";
import { DateTime } from "effect";
import { type ReactNode, useRef, useState } from "react";
import { AgentHandoffIdentity } from "@/components/tasks/agents/agent-handoff-identity";
import { AgentHandoffInstructions } from "@/components/tasks/agents/agent-handoff-instructions";
import { AgentHandoffModes } from "@/components/tasks/agents/agent-handoff-modes";
import { AgentHandoffRun } from "@/components/tasks/agents/agent-handoff-run";
import { AgentPickMenu } from "@/components/tasks/agents/agent-pick-menu";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { choiceId, claimOf, pickValue } from "@/tasks/agents/agent-claim";
import {
  activeRunOf,
  availableModes,
  confirmLabel,
  handoffHint,
  preferredMode,
} from "@/tasks/agents/agent-handoff";
import { useAgentDirectory } from "@/tasks/agents/use-agent-directory";
import { useHandoffInstructions } from "@/tasks/agents/use-handoff-instructions";
import { useViewer } from "@/tasks/agents/use-viewer";

export function AgentHandoff({
  cell,
  children,
  design,
  label,
  lane,
  opened,
  save,
  starting,
  value,
}: Pick<
  EditorProps,
  "cell" | "design" | "label" | "lane" | "opened" | "save" | "value"
> & { readonly children: ReactNode; readonly starting: boolean }) {
  const claim = claimOf(value);
  const activeRun = activeRunOf(claim);
  const readOnly = activeRun !== null || starting;
  const held = claim === null ? null : choiceId(claim);
  const directory = useAgentDirectory();
  const viewer = useViewer();
  const mod = useMetaKeyLabel();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(opened ?? false);
  const [pickerOpen, setPickerOpen] = useState(
    open && !readOnly && claim === null
  );
  const [draft, setDraft] = useState<{
    readonly choice: AgentChoice | null;
    readonly mode: AgentHandoffMode;
  } | null>(null);
  const choice =
    draft === null
      ? (directory.data?.find((entry) => choiceId(entry) === held) ?? claim)
      : draft.choice;
  const selected = choice === null ? null : choiceId(choice);
  const mode = draft?.mode ?? preferredMode(choice);
  const available = availableModes(choice);
  const valid = choice === null ? claim !== null : available.includes(mode);
  const hint = handoffHint(choice, mode, claim?.informDelivery);
  const instructions = useHandoffInstructions(
    claim?.instructions,
    choice,
    mode
  );
  const reset = () => {
    setDraft(null);
    instructions.reset();
    setPickerOpen(false);
  };
  const confirm = () => {
    if (readOnly || !valid || pickerOpen) {
      return;
    }
    if (
      selected !== held ||
      mode !== "assign" ||
      (claim?.mode ?? "assign") !== "assign"
    ) {
      save(
        pickValue(
          choice ?? undefined,
          viewer,
          DateTime.unsafeNow(),
          mode,
          instructions.sent
        )
      );
    }
    setOpen(false);
    reset();
    trigger.current?.focus();
  };
  const runStatus =
    activeRun === null ? (
      <div
        className="flex items-center gap-1.5 p-2.5 text-ink-muted leading-4.5"
        role="status"
      >
        <RingSpinner
          aria-hidden
          className="text-ink-faint"
          size={14}
          strokeWidth={1.6}
        />
        Starting
      </div>
    ) : (
      <AgentHandoffRun run={activeRun} />
    );
  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        setPickerOpen(next && !readOnly && claim === null);
        if (!next) {
          reset();
        }
      }}
      open={open}
    >
      <PopoverTrigger
        aria-label={label}
        className={lane}
        data-cell={cell}
        data-design={design}
        ref={trigger}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Agent handoff"
        className="w-83 rounded-lg border border-line-strong text-xs leading-4 [scrollbar-gutter:auto]"
        finalFocus={trigger}
        onKeyDown={
          readOnly
            ? undefined
            : (event) => {
                if (
                  event.key === "Enter" &&
                  (mod === "⌘" ? event.metaKey : event.ctrlKey) &&
                  !event.repeat &&
                  !pickerOpen
                ) {
                  event.preventDefault();
                  confirm();
                }
              }
        }
        sideOffset={4}
      >
        {readOnly ? (
          runStatus
        ) : (
          <>
            <div className="flex flex-col gap-1.5 px-2.5 pt-2.5 pb-1.75">
              <span className="font-medium text-ink-muted text-xs">Agent</span>
              <AgentPickMenu
                held={selected}
                onOpenChange={setPickerOpen}
                onPick={(next) =>
                  setDraft({ choice: next, mode: preferredMode(next) })
                }
                open={pickerOpen}
              >
                {choice === null ? (
                  <span className="min-w-0 truncate text-ink-muted text-label">
                    Choose an agent
                  </span>
                ) : (
                  <AgentHandoffIdentity choice={choice} />
                )}
                <CaretDownIcon
                  aria-hidden
                  className="ml-auto size-3.5 shrink-0 text-ink-muted"
                />
              </AgentPickMenu>
            </div>
            <div className="flex flex-col gap-1.75 px-2.5 pt-1 pb-2.25">
              <AgentHandoffModes
                available={choice === null ? [] : available}
                onChange={(next) => setDraft({ choice, mode: next })}
                value={mode}
              />
              <AgentHandoffInstructions
                agent={instructions.agent}
                hint={hint}
                onChange={instructions.change}
                value={instructions.value}
              />
              <Button
                aria-keyshortcuts={mod === "⌘" ? "Meta+Enter" : "Control+Enter"}
                className="w-full border-0 bg-ink font-semibold text-panel text-xs tracking-normal shadow-none hover:bg-ink/90"
                disabled={!valid || pickerOpen}
                onClick={confirm}
                size="toolbar"
              >
                {confirmLabel(choice, claim, mode)}
                <KbdChord
                  aria-hidden
                  className="min-w-6.75 rounded-tile bg-panel/10 px-1 font-semibold text-2xs text-panel shadow-none"
                  keys="mod+enter"
                />
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
