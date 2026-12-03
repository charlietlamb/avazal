import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";

export type TriggerNeighbors = readonly [
  previous: TriggerId | undefined,
  next: TriggerId | undefined,
];

const DIRECTIONS = [
  { Icon: CaretLeftIcon, label: "Previous trigger" },
  { Icon: CaretRightIcon, label: "Next trigger" },
] as const;

export function PaneNavigation({
  neighbors,
  onSelect,
}: {
  readonly neighbors: TriggerNeighbors;
  readonly onSelect: (id: TriggerId) => void;
}) {
  return (
    <fieldset aria-label="Browse triggers" className="mr-1 flex shrink-0">
      {DIRECTIONS.map(({ Icon, label }, index) => {
        const id = neighbors[index];
        return (
          <IconButton
            aria-label={label}
            className="w-6 aria-disabled:text-ink-ghost aria-disabled:hover:bg-transparent [&_svg]:size-3.5"
            disabled={id === undefined}
            focusableWhenDisabled
            key={label}
            onClick={() => {
              if (id !== undefined) {
                onSelect(id);
              }
            }}
            size="lg"
            variant="toolbar"
          >
            <Icon />
          </IconButton>
        );
      })}
    </fieldset>
  );
}
