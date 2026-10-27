import type { SearchCounts, SearchType } from "@avazal/schema/chat-search-api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { PILL, PILL_CARET } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import { SEARCH_TYPES, TYPE_LABEL } from "@/chat/search-filters";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChoiceItem } from "@/components/chat/search/choice-item";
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
        className={cn(
          PILL,
          PILL_CARET,
          "bg-tab-active hover:bg-tab-active data-popup-open:bg-tab-active"
        )}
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
