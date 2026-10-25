import type { SearchCounts, SearchType } from "@avazal/schema/chat-search-api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { SEARCH_TYPES, TYPE_LABEL } from "@/chat/search-filters";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChoiceItem } from "@/components/chat/search/choice-item";
import { CHIP } from "@/components/chat/search/filter-chip";
import { ChevronIcon } from "@/components/mail/nav-icons";

export function SearchTypeMenu({
  counts,
  onChange,
  type,
}: {
  readonly counts: SearchCounts;
  readonly onChange: (type: SearchType) => void;
  readonly type: SearchType;
}) {
  const { capabilities } = useChatDirectory();
  const types = SEARCH_TYPES.filter(
    (candidate) => candidate !== "canvases" || capabilities?.canvases === true
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(CHIP, "bg-alpha-8 pr-2 pl-2.5 data-popup-open:bg-chip")}
      >
        {TYPE_LABEL[type]}
        <span className="text-ink-muted tabular-nums">{counts[type]}</span>
        <ChevronIcon className="text-ink-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-50">
        {types.map((candidate) => (
          <ChoiceItem
            checked={candidate === type}
            key={candidate}
            label={TYPE_LABEL[candidate]}
            muted={counts[candidate] === 0}
            note={String(counts[candidate])}
            onPick={() => onChange(candidate)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
