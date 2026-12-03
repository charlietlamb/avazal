import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import { cn } from "@avazal/ui/lib/utils";
import { Slider } from "@base-ui/react/slider";
import {
  LEVEL_HINT,
  LEVEL_LABEL,
  LEVELS,
  levelAt,
} from "@/triggers/sensitivity";

const LAST = LEVELS.length - 1;
const positionOf = (index: number) => ((index + 0.5) / LEVELS.length) * 100;

export function SensitivitySlider({
  disabled = false,
  onChange,
  value,
  variant = "popover",
}: {
  readonly disabled?: boolean;
  readonly onChange: (level: TriggerSensitivity) => void;
  readonly value: TriggerSensitivity;
  readonly variant?: "pane" | "popover";
}) {
  const index = LEVELS.indexOf(value);
  const pane = variant === "pane";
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
      value={index}
    >
      <span
        className={cn(
          "flex items-center justify-between text-label",
          pane ? "leading-4" : "leading-5"
        )}
      >
        <Slider.Label className="text-ink-body">Sensitivity</Slider.Label>
        <span className="font-medium text-ink">{LEVEL_LABEL[value]}</span>
      </span>
      <Slider.Control
        className={cn(
          "relative flex h-7 touch-none items-center data-disabled:opacity-50",
          pane
            ? "rounded-md bg-[#0000000b] px-[16.666667%] dark:bg-[#ffffff0d]"
            : "rounded-full bg-chip px-2.5"
        )}
        data-design="sensitivity-track"
      >
        {pane ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-0 rounded-s-md bg-[#18181b1f] dark:bg-[#ececee2e]"
            style={{ width: `${positionOf(index)}%` }}
          />
        ) : null}
        {pane &&
          [0, LAST].map((end) => (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-[9px] w-[1.5px] -translate-x-1/2 rounded-full bg-black/20 rtl:translate-x-1/2 dark:bg-white/20"
              key={end}
              style={{ insetInlineStart: `${positionOf(end)}%` }}
            />
          ))}
        <Slider.Track className="relative h-full w-full">
          {pane ? null : (
            <>
              <Slider.Indicator className="absolute inset-y-0 -left-2.5 rounded-l-pill bg-selected" />
              {LEVELS.map((level, step) => (
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-ink-ghost"
                  key={level}
                  style={{ left: `${(step / LAST) * 100}%` }}
                />
              ))}
            </>
          )}
          <Slider.Thumb
            className={cn(
              "outline-none duration-control ease-out has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink-muted",
              pane
                ? "size-[22px] rounded-sm bg-white shadow-[0_0_0_1px_#00000033,0_1px_3px_#0000001f] transition-[inset-inline-start] dark:bg-[#ececee] dark:shadow-[0_1px_3px_#00000066]"
                : "h-5 w-4 rounded-[5px] bg-ink shadow-[0_1px_2px_rgb(0_0_0/25%)] transition-[left]"
            )}
            getAriaValueText={(_, index) =>
              `${LEVEL_LABEL[levelAt(index)]}: ${LEVEL_HINT[levelAt(index)]}`
            }
          />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}
