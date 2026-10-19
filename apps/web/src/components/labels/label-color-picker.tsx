import type { LabelColor } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { LABEL_COLOR_ORDER, LABEL_COLORS } from "@/mail/label-colors";

export function LabelColorPicker({
  onChange,
  value,
}: {
  readonly onChange: (color: LabelColor) => void;
  readonly value: LabelColor;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="pb-2 font-medium text-xs leading-none">Color</legend>
      <div className="flex flex-wrap gap-1.5">
        {LABEL_COLOR_ORDER.map((color) => (
          <label
            className="relative flex size-7 cursor-pointer items-center justify-center rounded-full"
            key={color}
          >
            <input
              aria-label={LABEL_COLORS[color].name}
              checked={value === color}
              className="peer sr-only"
              name="label-color"
              onChange={() => onChange(color)}
              type="radio"
              value={color}
            />
            <span
              aria-hidden
              className={cn(
                "size-4 rounded-full ring-offset-2 ring-offset-panel transition-shadow duration-100 peer-checked:ring-2 peer-checked:ring-ink-faint peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                LABEL_COLORS[color].fill
              )}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
