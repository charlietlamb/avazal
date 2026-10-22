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
    <fieldset className="flex gap-0.5">
      <legend className="sr-only">Color</legend>
      {LABEL_COLOR_ORDER.map((color) => (
        <label
          className="flex size-6 cursor-pointer items-center justify-center rounded-sm hover:bg-chip has-checked:bg-chip has-focus-visible:ring-2 has-focus-visible:ring-ring"
          key={color}
          title={LABEL_COLORS[color].name}
        >
          <input
            aria-label={LABEL_COLORS[color].name}
            checked={value === color}
            className="sr-only"
            name="label-color"
            onChange={() => onChange(color)}
            type="radio"
            value={color}
          />
          <span
            aria-hidden
            className={cn("size-2.5 rounded-xs", LABEL_COLORS[color].fill)}
          />
        </label>
      ))}
    </fieldset>
  );
}
