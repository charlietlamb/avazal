import { Slider } from "@base-ui/react/slider";

const clamp = (index: number, last: number) =>
  Math.min(last, Math.max(0, Math.round(index)));

export function StopSlider<T extends string>({
  disabled = false,
  hints,
  label,
  labels,
  levels,
  onChange,
  value,
}: {
  readonly disabled?: boolean;
  readonly hints: Readonly<Record<T, string>>;
  readonly label: string;
  readonly labels: Readonly<Record<T, string>>;
  readonly levels: readonly [T, ...T[]];
  readonly onChange: (level: T) => void;
  readonly value: T;
}) {
  const last = levels.length - 1;
  const at = (index: number) => levels[clamp(index, last)] ?? levels[0];
  const positionOf = (index: number) => ((index + 0.5) / levels.length) * 100;
  const index = levels.indexOf(value);
  const edge = 50 / levels.length;
  return (
    <Slider.Root
      className="flex flex-col gap-2"
      data-design="sensitivity"
      disabled={disabled}
      max={last}
      min={0}
      onValueChange={(next) => {
        const level = at(next);
        if (level !== value) {
          onChange(level);
        }
      }}
      step={1}
      value={index}
    >
      <span className="flex items-center justify-between text-label leading-4">
        <Slider.Label className="text-ink-body">{label}</Slider.Label>
        <span className="font-medium text-ink">{labels[value]}</span>
      </span>
      <Slider.Control
        className="relative flex h-7 touch-none items-center rounded-md bg-alpha-4 data-disabled:opacity-50"
        data-design="sensitivity-track"
        style={{ paddingInline: `${edge}%` }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-0 rounded-s-md bg-foreground/12"
          style={{ width: `${positionOf(index)}%` }}
        />
        {[0, last].map((end) => (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-2.25 w-0.375 -translate-x-1/2 rounded-full bg-foreground/20 rtl:translate-x-1/2"
            key={end}
            style={{ insetInlineStart: `${positionOf(end)}%` }}
          />
        ))}
        <Slider.Track className="relative h-full w-full">
          <Slider.Thumb
            className="size-5.5 rounded-item bg-primary-foreground shadow-popover outline-none transition-[inset-inline-start] duration-control ease-out has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink-muted"
            getAriaValueText={(_, step) =>
              `${labels[at(step)]}: ${hints[at(step)]}`
            }
          />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}
