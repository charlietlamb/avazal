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
import { type ReactNode, useRef, useState } from "react";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentHandoffModes } from "@/components/tasks/agents/agent-handoff-modes";
import { AgentPickMenu } from "@/components/tasks/agents/agent-pick-menu";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { choiceId, claimOf, pickValue } from "@/tasks/agents/agent-claim";
import {
  availableModes,
  HANDOFF_LABELS,
  handoffHint,
  preferredMode,
} from "@/tasks/agents/agent-handoff";
import { useAgentDirectory } from "@/tasks/agents/use-agent-directory";
import { useViewer } from "@/tasks/agents/use-viewer";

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
  const mode = draft?.mode ?? preferredMode(choice);
  const available = availableModes(choice);
  const valid = choice === null ? claim !== null : available.includes(mode);
  const hint =
    mode === "assign" && choice !== null && claim?.informDelivery === "queued"
      ? "Withdraws the queued handoff. No run starts."
      : handoffHint(choice, mode);
  const confirm = () => {
    if (!valid || pickerOpen) {
      return;
    }
    if (
      choice === null ||
      choiceId(choice) !== held ||
      mode !== "assign" ||
      (claim?.mode ?? "assign") !== "assign"
    ) {
      save(pickValue(choice ?? undefined, viewer, DateTime.unsafeNow(), mode));
    }
    setOpen(false);
    setDraft(null);
    trigger.current?.focus();
  };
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
        initialFocus={pickerOpen ? false : undefined}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (mod === "⌘" ? event.metaKey : event.ctrlKey) &&
            !event.repeat &&
            !pickerOpen
          ) {
            event.preventDefault();
            confirm();
          }
        }}
        sideOffset={4}
      >
        <div className="flex flex-col gap-1.5 px-2.5 pt-2.5 pb-1.75">
          <div className="flex h-7 items-center justify-between">
            <span className="font-medium text-ink-muted text-xs">Agent</span>
            <Button
              aria-keyshortcuts={mod === "⌘" ? "Meta+Enter" : "Control+Enter"}
              className="gap-1.75 rounded-[6px] border-0 bg-ink pr-1.25 pl-2.5 font-semibold text-panel text-xs leading-[17px] tracking-normal shadow-none hover:bg-ink/90"
              disabled={!valid || pickerOpen}
              onClick={confirm}
              size="toolbar"
              variant="ghost"
            >
              {choice === null && claim !== null
                ? "Clear agent"
                : HANDOFF_LABELS[mode]}
              <KbdChord
                aria-hidden
                className="min-w-6.75 rounded-[4px] bg-panel/10 px-1 font-semibold text-[11px] text-panel shadow-none"
                keys="mod+enter"
              />
            </Button>
          </div>
          <AgentPickMenu
            held={choice === null ? null : choiceId(choice)}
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
              <>
                <AgentAvatar profile={choice.profile} size={20} />
                <span className="min-w-0 truncate font-semibold text-ink text-label leading-4.5">
                  {choice.profile.name}
                </span>
                {choice.target === null ? null : (
                  <span className="min-w-0 flex-1 truncate text-ink-muted text-xs leading-[17px]">
                    · {choice.target.label}
                  </span>
                )}
              </>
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
          <p
            aria-live="polite"
            className="min-h-4.5 truncate px-0.5 text-ink-muted text-xs leading-4.5"
            title={hint}
          >
            {hint}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
