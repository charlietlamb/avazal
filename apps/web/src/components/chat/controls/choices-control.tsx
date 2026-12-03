import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { Radio, RadioGroup } from "@avazal/ui/components/inputs/radio-group";
import { useState } from "react";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import type { ControlProps } from "@/components/chat/controls/control-props";
import { withValue } from "@/components/chat/controls/with-value";

const CHOICE_LABEL = "text-ink-body text-sm leading-5";

export function ChoicesControl({ control, id }: ControlProps<"choices">) {
  const scope = useActionScope();
  const [override, setOverride] = useState<{
    readonly base: readonly string[];
    readonly selected: readonly string[];
  } | null>(null);
  const selected =
    override?.base === control.selected ? override.selected : control.selected;
  const inline = scope.mode === "inline";
  const choose = (value: string, on: boolean) => {
    if (!inline) {
      scope.run(id, control.action, null);
      return;
    }
    setOverride((current) => ({
      base: control.selected,
      selected:
        control.style === "radios"
          ? [value]
          : [
              ...(current?.base === control.selected
                ? current.selected
                : control.selected
              ).filter((entry) => entry !== value),
              ...(on ? [value] : []),
            ],
    }));
    scope.run(id, withValue(control.action, value), null);
  };
  if (control.style === "radios") {
    return (
      <RadioGroup
        className="flex flex-wrap items-center gap-4"
        disabled={scope.mode === "none" || scope.pending !== null}
        onValueChange={(value) => choose(String(value), true)}
        value={selected[0] ?? null}
      >
        {control.options.map((option) => (
          <span className="flex items-center gap-1.5" key={option.value}>
            <Radio id={`${id}:${option.value}`} value={option.value} />
            <label className={CHOICE_LABEL} htmlFor={`${id}:${option.value}`}>
              {option.label}
            </label>
          </span>
        ))}
      </RadioGroup>
    );
  }
  const checked = new Set(selected);
  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      {control.options.map((option) => (
        <span className="flex items-center gap-2" key={option.value}>
          <Checkbox
            checked={checked.has(option.value)}
            className="size-4 bg-transparent shadow-none ring-[1.5px] ring-line-strong ring-inset data-checked:bg-brand data-checked:ring-0 [&_svg]:text-primary-foreground"
            disabled={scope.mode === "none" || scope.pending !== null}
            id={`${id}:${option.value}`}
            onCheckedChange={(on) => choose(option.value, on)}
          />
          <label className={CHOICE_LABEL} htmlFor={`${id}:${option.value}`}>
            {option.label}
          </label>
        </span>
      ))}
    </div>
  );
}
