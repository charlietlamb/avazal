import { cn } from "@avazal/ui/lib/utils";
import { SearchGlyph, SmallCloseGlyph } from "@/components/tasks/sheet-icons";

export function TasksSearch({
  label,
  onSearch,
  search,
}: {
  readonly label: string;
  readonly onSearch: (search: string) => void;
  readonly search: string;
}) {
  const active = search !== "";
  return (
    <label
      className={cn(
        "flex h-7 w-34 shrink-0 items-center gap-1.5 rounded-control px-2 text-icon focus-within:inset-ring focus-within:inset-ring-line-strong hover:bg-alpha-4",
        active && "inset-ring inset-ring-line-strong"
      )}
      data-design="todo-search"
    >
      <SearchGlyph />
      <input
        aria-label={`Search ${label}`}
        className="w-full min-w-0 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-subtle"
        onChange={(event) => onSearch(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && active) {
            event.stopPropagation();
            onSearch("");
          }
        }}
        placeholder="Search"
        value={search}
      />
      {active ? (
        <button
          aria-label="Clear search"
          className="flex shrink-0 rounded-xs outline-none focus-visible:inset-ring focus-visible:inset-ring-ring"
          onClick={() => onSearch("")}
          type="button"
        >
          <SmallCloseGlyph />
        </button>
      ) : null}
    </label>
  );
}
