import type { Ref } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";

export function TriggerListSearch({
  label = "Search triggers",
  onChange,
  ref,
  value,
}: {
  readonly label?: string;
  readonly onChange: (value: string) => void;
  readonly ref?: Ref<HTMLInputElement>;
  readonly value: string;
}) {
  return (
    <SearchBox
      aria-label={label}
      className="w-full min-w-0 max-w-65"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && value !== "") {
          event.preventDefault();
          event.stopPropagation();
          onChange("");
        }
      }}
      placeholder={label}
      ref={ref}
      value={value}
    />
  );
}
