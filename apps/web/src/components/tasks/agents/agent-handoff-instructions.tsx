import { MAX_INSTRUCTIONS } from "@avazal/schema/tasks/agent-claim";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretUpIcon, PlusIcon } from "@phosphor-icons/react";

export function AgentHandoffInstructions({
  agent,
  hint,
  onChange,
  value,
}: {
  readonly agent: string | null;
  readonly hint: string;
  readonly onChange: (value: string | null) => void;
  readonly value: string | null;
}) {
  const open = agent !== null && value !== null;
  return (
    <>
      <div className="flex min-h-4.5 items-center gap-2 px-0.5">
        <p
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-ink-muted text-xs leading-4.5"
          title={hint}
        >
          {hint}
        </p>
        {agent === null ? null : (
          <button
            aria-expanded={open}
            className={cn(
              `flex shrink-0 items-center gap-1 rounded-sm font-medium text-xs leading-4.5 outline-none hover:text-ink-secondary ${FOCUS_RING}`,
              open ? "text-ink-secondary" : "text-ink-faint"
            )}
            onClick={() => onChange(open ? null : "")}
            type="button"
          >
            {open ? null : <PlusIcon aria-hidden className="size-3" />}
            Instructions
            {open ? <CaretUpIcon aria-hidden className="size-3" /> : null}
          </button>
        )}
      </div>
      {open ? (
        <Textarea
          aria-label="Instructions"
          autoFocus
          className="min-h-21 border-line-strong px-2.25 py-1.75 text-ink-body text-label leading-4.5"
          maxLength={MAX_INSTRUCTIONS}
          onChange={(event) => onChange(event.target.value)}
          placeholder={`What should ${agent} know?`}
          value={value}
        />
      ) : null}
    </>
  );
}
