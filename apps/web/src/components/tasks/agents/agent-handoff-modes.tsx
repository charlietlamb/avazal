import { AgentHandoffMode } from "@avazal/schema/tasks/agent-claim";
import { RadioGroup } from "@avazal/ui/components/inputs/radio-group";
import { Radio } from "@base-ui/react/radio";
import { PlayIcon, TrayIcon, UserPlusIcon } from "@phosphor-icons/react";
import { Schema } from "effect";

const MODES = [
  { mode: "assign", label: "Assign", Icon: UserPlusIcon },
  { mode: "inform", label: "Inform", Icon: TrayIcon },
  { mode: "start", label: "Start", Icon: PlayIcon },
] as const;

const isMode = Schema.is(AgentHandoffMode);

export function AgentHandoffModes({
  available,
  onChange,
  value,
}: {
  readonly available: readonly AgentHandoffMode[];
  readonly onChange: (mode: AgentHandoffMode) => void;
  readonly value: AgentHandoffMode;
}) {
  return (
    <RadioGroup
      aria-label="What should happen now?"
      className="grid h-7.5 grid-cols-3 gap-0.5 rounded-control bg-alpha-8 p-0.5"
      onValueChange={(next) => {
        if (isMode(next)) {
          onChange(next);
        }
      }}
      value={value}
    >
      {MODES.map(({ mode, label, Icon }) => (
        <Radio.Root
          className="flex min-w-0 items-center justify-center gap-1.5 rounded-item font-medium text-ink-muted text-label leading-4.5 outline-none hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-line-strong data-checked:inset-ring data-checked:inset-ring-border data-checked:bg-panel data-checked:text-ink data-disabled:opacity-45"
          disabled={!available.includes(mode)}
          key={mode}
          value={mode}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
