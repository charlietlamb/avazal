import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { type ReactNode, useState } from "react";
import { PickItem } from "@/components/triggers/when/pick-item";
import { SearchGlyph } from "@/components/triggers/when/when-icons";
import type { WhenOption } from "@/triggers/use-when-options";

const MAX_SHOWN = 50;

export function PickList<Id extends string>({
  any,
  creates,
  iconOf,
  isDisabled,
  limit = MAX_SHOWN,
  onAny,
  onToggle,
  options,
  picked,
  search,
}: {
  readonly any?: {
    readonly checked: boolean;
    readonly icon?: ReactNode;
    readonly label: string;
  };
  readonly creates?: (text: string) => WhenOption<Id>;
  readonly iconOf?: (option: WhenOption<Id>) => ReactNode;
  readonly isDisabled?: (id: Id) => boolean;
  readonly limit?: number;
  readonly onAny?: () => void;
  readonly onToggle: (id: Id) => void;
  readonly options: readonly WhenOption<Id>[];
  readonly picked: readonly Id[];
  readonly search?: string;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim();
  const matching = options
    .filter(({ label }) => label.toLowerCase().includes(needle.toLowerCase()))
    .slice(0, limit);
  const shown =
    creates === undefined ||
    needle === "" ||
    options.some(({ label }) => label === needle)
      ? matching
      : [...matching, creates(needle)];
  return (
    <>
      {search === undefined ? null : (
        <>
          <PickerSearch
            glyph={<SearchGlyph />}
            label={search}
            look="row"
            onChange={setQuery}
            onSubmit={() => {
              const [first] = shown;
              if (first !== undefined && !isDisabled?.(first.id)) {
                onToggle(first.id);
              }
            }}
            value={query}
          />
          <DropdownMenuSeparator />
        </>
      )}
      {any === undefined || onAny === undefined ? null : (
        <>
          <PickItem
            checked={any.checked}
            icon={any.icon}
            label={any.label}
            onToggle={onAny}
          />
          <DropdownMenuSeparator />
        </>
      )}
      {shown.length === 0 && search !== undefined ? (
        <p className={MENU_NOTE}>No results</p>
      ) : null}
      <div
        className="no-scrollbar max-h-75 overflow-y-auto"
        data-design="pick-options"
      >
        {shown.map((option) => (
          <PickItem
            checked={picked.includes(option.id)}
            disabled={isDisabled?.(option.id) ?? false}
            icon={iconOf?.(option)}
            key={option.id}
            label={option.label}
            onToggle={() => onToggle(option.id)}
          />
        ))}
      </div>
    </>
  );
}
