import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import { Slider } from "@base-ui/react/slider";
import {
  LEVEL_HINT,
  LEVEL_LABEL,
  LEVELS,
  levelAt,
} from "@/triggers/sensitivity";

const LAST = LEVELS.length - 1;

export function SensitivitySlider({
  disabled = false,
  onChange,
  value,
}: {
  readonly disabled?: boolean;
  readonly onChange: (level: TriggerSensitivity) => void;
  readonly value: TriggerSensitivity;
}) {
  return (
    <Slider.Root
      className="flex flex-col gap-2"
      data-design="sensitivity"
      disabled={disabled}
      max={LAST}
      min={0}
      onValueChange={(index) => {
        const level = levelAt(index);
        if (level !== value) {
          onChange(level);
        }
      }}
      step={1}
      value={LEVELS.indexOf(value)}
    >
      <span className="flex items-center justify-between text-label leading-5">
        <Slider.Label className="text-ink-body">Sensitivity</Slider.Label>
        <span className="font-medium text-ink">{LEVEL_LABEL[value]}</span>
      </span>
      <Slider.Control className="relative flex h-7 touch-none items-center rounded-pill bg-chip px-2.5 data-disabled:opacity-50">
        <Slider.Track className="relative h-full w-full">
          <Slider.Indicator className="absolute inset-y-0 -left-2.5 rounded-l-pill bg-selected" />
          {LEVELS.map((level, index) => (
            <span
              aria-hidden="true"
              className="absolute top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-ink-ghost"
              key={level}
              style={{ left: `${(index / LAST) * 100}%` }}
            />
          ))}
          <Slider.Thumb
            className="h-5 w-4 rounded-[5px] bg-ink shadow-[0_1px_2px_rgb(0_0_0/25%)] outline-none transition-[left] duration-control ease-out has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink-muted"
            getAriaValueText={(_, index) =>
              `${LEVEL_LABEL[levelAt(index)]}: ${LEVEL_HINT[levelAt(index)]}`
            }
          />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}
