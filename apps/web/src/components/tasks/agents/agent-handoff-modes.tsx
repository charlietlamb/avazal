import type { AgentHandoffMode } from "@avazal/schema/tasks/agent-claim";
import { Segmented } from "@avazal/ui/components/inputs/segmented";
import { SegmentedItem } from "@avazal/ui/components/inputs/segmented-item";
import { PlayIcon, TrayIcon, UserPlusIcon } from "@phosphor-icons/react";

const MODES = [
  { mode: "assign", label: "Assign", Icon: UserPlusIcon },
  { mode: "inform", label: "Inform", Icon: TrayIcon },
  { mode: "start", label: "Start", Icon: PlayIcon },
] as const;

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
    <Segmented
      aria-label="What should happen now?"
      className="grid h-7.5 grid-cols-3 gap-0.5 rounded-control bg-alpha-8 p-0.5"
      onValueChange={onChange}
      value={value}
    >
      {MODES.map(({ mode, label, Icon }) => (
        <SegmentedItem
          className="min-w-0 gap-1.5 text-label leading-4.5 hover:text-ink data-checked:inset-ring data-checked:inset-ring-border data-checked:bg-panel"
          disabled={!available.includes(mode)}
          key={mode}
          value={mode}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}
