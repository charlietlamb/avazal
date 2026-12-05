import { Input } from "@avazal/ui/components/inputs/input";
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
}: Omit<ComponentProps<"input">, "onChange" | "placeholder" | "size"> & {
  readonly onValue: (value: string) => void;
  readonly placeholder: string;
}) {
  const variant = use(SearchFieldContext);
  return (
    <Input
      aria-label={placeholder}
      className={cn(SEARCH_FIELD_VARIANT[variant].input, className)}
      onChange={(event) => onValue(event.target.value)}
      placeholder={placeholder}
      type="search"
      variant="inline"
      {...props}
    />
  );
}
