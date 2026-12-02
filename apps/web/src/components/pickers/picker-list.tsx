import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";

const MAX_OPTIONS = 50;

export interface PickerOption<Id extends string> {
  readonly id: Id;
  readonly label: string;
  readonly leading: ReactNode;
  readonly note?: string;
}

export function PickerList<Id extends string>({
  onPick,
  options,
  picked,
  placeholder,
}: {
  readonly onPick: (id: Id) => void;
  readonly options: readonly PickerOption<Id>[];
  readonly picked: readonly Id[];
  readonly placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const selection = new Set(picked);
  const shown: PickerOption<Id>[] = [];
  for (const option of options) {
    if (option.label.toLowerCase().includes(needle)) {
      shown.push(option);
      if (shown.length === MAX_OPTIONS) {
        break;
      }
    }
  }
  return (
    <>
      <input
        aria-label={placeholder}
        autoFocus
        className="h-7.5 shrink-0 bg-transparent px-2 text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          const [first] = shown;
          if (event.key === "Enter" && first !== undefined) {
            onPick(first.id);
          }
        }}
        placeholder={placeholder}
        value={query}
      />
      <div className="-mx-1 my-1 h-px shrink-0 bg-border" />
      <div className="no-scrollbar flex max-h-60 flex-col overflow-y-auto overscroll-contain">
        {shown.length === 0 ? (
          <p className="flex h-7.5 items-center px-2 text-ink-subtle text-xs">
            No matches
          </p>
        ) : (
          shown.map((option) => (
            <button
              className={cn(
                "flex h-7.5 w-full shrink-0 items-center gap-2 rounded-item px-2 text-left font-medium text-ink-secondary text-label leading-4 outline-none hover:bg-chip hover:text-ink focus-visible:bg-chip focus-visible:text-ink",
                selection.has(option.id) && "bg-chip text-ink"
              )}
              key={option.id}
              onClick={() => onPick(option.id)}
              type="button"
            >
              <span className="flex w-4 shrink-0 justify-center">
                {option.leading}
              </span>
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {selection.has(option.id) ? (
                <CheckIcon className="size-3.5 shrink-0 text-icon" />
              ) : null}
              {option.note === undefined || selection.has(option.id) ? null : (
                <span className="shrink-0 font-normal text-2xs text-ink-subtle leading-3.5">
                  {option.note}
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </>
  );
}
