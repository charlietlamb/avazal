import type { Captain } from "@avazal/schema/agents/runs/harness";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { type ComponentProps, type KeyboardEvent, useState } from "react";
import { useListCursor } from "@/chat/commands/use-list-cursor";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";
import { CheckIcon } from "@/components/chat/chat-icons";

const matching = (captains: readonly Captain[], query: string) => {
  const needle = query.trim().toLowerCase();
  return needle === ""
    ? [null, ...captains]
    : captains.filter((captain) => captain.name.toLowerCase().includes(needle));
};

export function NewRunCaptainMenu({
  anchor,
  captains,
  chosen,
  onChoose,
  onClose,
  place,
}: {
  readonly anchor: ComponentProps<typeof SuggestionMenu.Positioner>["anchor"];
  readonly captains: readonly Captain[];
  readonly chosen: string | null;
  readonly onChoose: (captainId: string | null) => void;
  readonly onClose: () => void;
  readonly place: string;
}) {
  const [returnTo] = useState(() => document.activeElement);
  const { active, onKey, query, setActive, setQuery } = useListCursor();
  const options = matching(captains, query);
  const label = `Captains in ${place}`;

  const leave = (finish: () => void) => {
    finish();
    if (returnTo instanceof HTMLElement) {
      returnTo.focus();
    }
  };
  const choose = (option: Captain | null) =>
    leave(() => onChoose(option?.id ?? null));

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const option = options[active];
    if (onKey(event.key, options.length)) {
      event.preventDefault();
    } else if (event.key === "Enter" && option !== undefined) {
      event.preventDefault();
      choose(option);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      leave(onClose);
    }
  };

  return (
    <SuggestionMenu.Positioner anchor={anchor} className="w-60">
      <SearchField className="mx-0.5 mb-1 w-auto">
        <SearchField.Icon render={<MagnifyingGlassIcon />} />
        <SearchField.Input
          aria-controls="captain-options"
          aria-expanded
          autoFocus
          onBlur={onClose}
          onKeyDown={onKeyDown}
          onValue={setQuery}
          placeholder="Find a captain"
          role="combobox"
          value={query}
        />
      </SearchField>
      <SuggestionMenu.List aria-label={label} id="captain-options">
        <SuggestionMenu.Label>{label}</SuggestionMenu.Label>
        {options.length === 0 ? (
          <SuggestionMenu.Empty>No captains match</SuggestionMenu.Empty>
        ) : null}
        {options.map((option, index) => (
          <SuggestionMenu.Item
            highlighted={index === active}
            key={option?.id ?? "none"}
            onChoose={() => choose(option)}
            onHighlight={() => setActive(index)}
          >
            <SuggestionMenu.Lead>
              {option === null ? (
                <span className="size-4 rounded-xs ring-1 ring-line-strong ring-inset" />
              ) : (
                <CaptainAvatar captain={option} />
              )}
            </SuggestionMenu.Lead>
            <SuggestionMenu.Name>
              {option?.name ?? "No captain"}
            </SuggestionMenu.Name>
            {(option?.id ?? null) === chosen ? (
              <CheckIcon className="size-3.5 shrink-0 text-ink" />
            ) : null}
          </SuggestionMenu.Item>
        ))}
      </SuggestionMenu.List>
    </SuggestionMenu.Positioner>
  );
}
