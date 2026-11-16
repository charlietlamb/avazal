import { KbdSequence } from "@avazal/ui/components/kbd";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { SearchIcon } from "@/components/chat/chat-icons";
import type { ShortcutFilter } from "@/keyboard/shortcut-filter";
import { useKeyRecorder } from "@/keyboard/use-key-recorder";

export function KeyboardToolbar({
  edited,
  filter,
  onFilter,
}: {
  readonly edited: number;
  readonly filter: ShortcutFilter;
  readonly onFilter: (filter: ShortcutFilter) => void;
}) {
  const byKeys = filter.keys !== null;
  const first = useKeyRecorder({
    active: byKeys,
    onCancel: () => onFilter({ ...filter, keys: null }),
    onRecord: (keys) => onFilter({ ...filter, keys }),
  });
  const pressed = first ?? filter.keys;
  return (
    <div className="flex items-center gap-2">
      <SearchField className="h-8 flex-1">
        <SearchField.Icon render={<SearchIcon />} />
        {byKeys ? (
          <span className="flex min-w-0 flex-1 items-center text-ink-subtle text-label leading-4">
            {pressed ? <KbdSequence keys={pressed} /> : "Press keys to search"}
          </span>
        ) : (
          <SearchField.Input
            onValue={(query) => onFilter({ ...filter, query })}
            placeholder="Search by name or key"
            value={filter.query}
          />
        )}
        <button
          aria-pressed={byKeys}
          className={cn(
            "flex h-5.5 shrink-0 items-center rounded-sm px-1.5 font-medium text-ink-muted text-xs leading-4 hover:bg-alpha-8 aria-pressed:bg-selected aria-pressed:text-ink",
            FOCUS_RING
          )}
          onClick={() => onFilter({ ...filter, keys: byKeys ? null : "" })}
          type="button"
        >
          Record keys
        </button>
      </SearchField>
      <Tabs aria-label="Show" size="md" variant="segmented">
        <Tabs.Tab
          active={!filter.edited}
          onClick={() => onFilter({ ...filter, edited: false })}
        >
          All
        </Tabs.Tab>
        <Tabs.Tab
          active={filter.edited}
          onClick={() => onFilter({ ...filter, edited: true })}
        >
          Edited
          {edited > 0 ? <Tabs.Count>{edited}</Tabs.Count> : null}
        </Tabs.Tab>
      </Tabs>
    </div>
  );
}
