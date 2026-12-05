import { Segmented } from "@avazal/ui/components/inputs/segmented";
import { SegmentedItem } from "@avazal/ui/components/inputs/segmented-item";
import { useFieldContext } from "@avazal/ui/hooks/form/form-context";

export function SegmentedField<T extends string>({
  options,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly options: readonly { readonly label: string; readonly value: T }[];
}) {
  const field = useFieldContext<T>();
  return (
    <Segmented
      aria-label={label}
      className="rounded-[7px]"
      onValueChange={field.handleChange}
      value={field.state.value}
    >
      {options.map((option) => (
        <SegmentedItem
          className="h-6 w-13 shrink-0 cursor-default rounded-[5px] text-xs/4 data-checked:bg-raised data-checked:shadow-[0_0_0_0.5px_#FFFFFF1A,0_1px_2px_#00000066]"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}
