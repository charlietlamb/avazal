import {
  SEARCH_FIELD_VARIANT,
  SearchFieldContext,
} from "@avazal/ui/lib/styles/search-field-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function SearchFieldInput({
  className,
  onValue,
  placeholder,
  ...props
}: Omit<ComponentProps<"input">, "onChange" | "placeholder"> & {
  readonly onValue: (value: string) => void;
  readonly placeholder: string;
}) {
  const variant = use(SearchFieldContext);
  return (
    <input
      aria-label={placeholder}
      className={cn(
        "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-subtle",
        SEARCH_FIELD_VARIANT[variant].input,
        className
      )}
      onChange={(event) => onValue(event.target.value)}
      placeholder={placeholder}
      type="search"
      {...props}
    />
  );
}
