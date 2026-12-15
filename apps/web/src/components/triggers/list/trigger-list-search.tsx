import type { Ref } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";

export function TriggerListSearch({
  onChange,
  ref,
  value,
}: {
  readonly onChange: (value: string) => void;
  readonly ref?: Ref<HTMLInputElement>;
  readonly value: string;
}) {
  return (
    <SearchBox
      aria-label="Search triggers"
      className="w-full min-w-0 max-w-65"
      onKeyDown={(event) => {
        if (event.key === "Escape" && value !== "") {
          event.preventDefault();
          event.stopPropagation();
          onChange("");
        }
      }}
      onValue={onChange}
      placeholder="Search triggers"
      ref={ref}
      value={value}
    />
  );
}
