import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { cn } from "@avazal/ui/lib/utils";
import { GaugeIcon } from "@phosphor-icons/react";
import { ComposeChip } from "@/components/triggers/compose/compose-chip";
import { SensitivitySlider } from "@/components/triggers/sensitivity-slider";
import { LEVEL_HINT, LEVEL_LABEL, LEVELS } from "@/triggers/sensitivity";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

export function SensitivityChip({
  compose,
}: {
  readonly compose: TriggerCompose;
}) {
  const { actions, state } = compose;
  const { sensitivity } = state.values;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ComposeChip
            aria-label="Sensitivity"
            empty={false}
            icon={<GaugeIcon />}
          >
            {LEVEL_LABEL[sensitivity]}
          </ComposeChip>
        }
      />
      <PopoverContent
        align="start"
        className="flex w-70 flex-col overflow-clip"
        data-design="sensitivity-popover"
      >
        <div className="p-3">
          <SensitivitySlider
            onChange={actions.pinSensitivity}
            value={sensitivity}
          />
        </div>
        <ul
          className="flex flex-col gap-1.5 border-hairline border-t px-3 pt-2.5 pb-3"
          data-design="sensitivity-levels"
        >
          {LEVELS.map((level) => (
            <li
              className={cn(
                "flex items-baseline gap-3 text-label leading-4.5",
                level === sensitivity
                  ? "font-medium text-ink"
                  : "text-ink-muted"
              )}
              key={level}
            >
              <span className="w-16 shrink-0">{LEVEL_LABEL[level]}</span>
              <span className="min-w-0 flex-1">{LEVEL_HINT[level]}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
