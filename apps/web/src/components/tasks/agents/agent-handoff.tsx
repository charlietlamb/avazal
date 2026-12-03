import type {
  AgentChoice,
  AgentHandoffMode,
} from "@avazal/schema/tasks/agent-claim";
import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { CaretDownIcon } from "@phosphor-icons/react";
import { DateTime } from "effect";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { AgentHandoffIdentity } from "@/components/tasks/agents/agent-handoff-identity";
import { AgentHandoffModes } from "@/components/tasks/agents/agent-handoff-modes";
import { AgentHandoffRun } from "@/components/tasks/agents/agent-handoff-run";
import { AgentPickMenu } from "@/components/tasks/agents/agent-pick-menu";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { choiceId, claimOf, pickValue } from "@/tasks/agents/agent-claim";
import {
  activeRunOf,
  availableModes,
  HANDOFF_LABELS,
  handoffHint,
  preferredMode,
} from "@/tasks/agents/agent-handoff";
import { useAgentDirectory } from "@/tasks/agents/use-agent-directory";
import { useViewer } from "@/tasks/agents/use-viewer";

const isConfirmShortcut = (event: KeyboardEvent, mod: string) =>
  event.key === "Enter" &&
  !event.repeat &&
  (mod === "⌘" ? event.metaKey : event.ctrlKey);

export function AgentHandoff({
  cell,
  children,
  design,
  label,
  lane,
  opened,
  save,
  value,
}: Pick<
  EditorProps,
  "cell" | "design" | "label" | "lane" | "opened" | "save" | "value"
> & { readonly children: ReactNode }) {
  const claim = claimOf(value);
  const activeRun = activeRunOf(claim);
  const held = claim === null ? null : choiceId(claim);
  const directory = useAgentDirectory();
  const viewer = useViewer();
  const mod = useMetaKeyLabel();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(opened ?? false);
  const [pickerOpen, setPickerOpen] = useState(
    (opened ?? false) && claim === null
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
  const confirm = () => {
    if (activeRun !== null || !valid || pickerOpen) {
      return;
    }
    if (
      selected !== held ||
      mode !== "assign" ||
      (claim?.mode ?? "assign") !== "assign"
    ) {
      save(pickValue(choice ?? undefined, viewer, DateTime.unsafeNow(), mode));
    }
    setOpen(false);
    setDraft(null);
    trigger.current?.focus();
  };
  const confirmLabel =
    choice === null && claim !== null ? "Clear agent" : HANDOFF_LABELS[mode];
  const identity =
    choice === null ? (
      <span className="min-w-0 truncate text-ink-muted text-label">
        Choose an agent
      </span>
    ) : (
      <AgentHandoffIdentity choice={choice} />
    );
  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        setPickerOpen(next && claim === null);
        if (!next) {
          setDraft(null);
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
        className="w-83 rounded-[10px] border border-line-strong text-xs leading-4 [scrollbar-gutter:auto]"
        finalFocus={trigger}
        initialFocus={activeRun === null && pickerOpen ? false : undefined}
        onKeyDown={(event) => {
          if (
            activeRun === null &&
            !pickerOpen &&
            isConfirmShortcut(event, mod)
          ) {
            event.preventDefault();
            confirm();
          }
        }}
        sideOffset={4}
      >
        {activeRun === null ? (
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
                {identity}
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
              <p
                aria-live="polite"
                className="min-h-4.5 truncate px-0.5 text-ink-muted text-xs leading-4.5"
                title={hint}
              >
                {hint}
              </p>
              <Button
                aria-keyshortcuts={mod === "⌘" ? "Meta+Enter" : "Control+Enter"}
                className="w-full border-0 bg-ink font-semibold text-panel text-xs tracking-normal shadow-none hover:bg-ink/90"
                disabled={!valid || pickerOpen}
                onClick={confirm}
                size="toolbar"
              >
                {confirmLabel}
                <KbdChord
                  aria-hidden
                  className="min-w-6.75 rounded-[4px] bg-panel/10 px-1 font-semibold text-[11px] text-panel shadow-none"
                  keys="mod+enter"
                />
              </Button>
            </div>
          </>
        ) : (
          <AgentHandoffRun run={activeRun} />
        )}
      </PopoverContent>
    </Popover>
  );
}
