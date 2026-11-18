import type {
  Captain,
  CaptainStatus,
} from "@avazal/schema/agents/runs/harness";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { MENU_FIELD } from "@avazal/ui/lib/popup";
import { type ComponentProps, type KeyboardEvent, useState } from "react";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";
import { CheckIcon, SearchIcon } from "@/components/chat/chat-icons";

const STATUS: Readonly<Record<CaptainStatus, string>> = {
  working: "Working",
  waiting: "Waiting",
  idle: "Idle",
  failed: "Failed",
};

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const detailOf = (captain: Captain) =>
  captain.crew > 0 ? `${captain.crew} in crew` : STATUS[captain.status];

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
  const [query, setQuery] = useState("");
  const options = matching(captains, query);
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      options.findIndex((option) => (option?.id ?? null) === chosen)
    )
  );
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
    const step = STEPS[event.key];
    const option = options[active];
    if (step !== undefined) {
      setActive((active + step + options.length) % options.length);
    } else if (event.key === "Enter" && option !== undefined) {
      choose(option);
    } else if (event.key === "Escape") {
      leave(onClose);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <SuggestionMenu.Positioner anchor={anchor} className="w-60">
      <label className={MENU_FIELD}>
        <SearchIcon />
        <input
          aria-controls="captain-options"
          aria-expanded
          aria-label="Find a captain"
          autoFocus
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
          onBlur={onClose}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Find a captain"
          role="combobox"
          value={query}
        />
      </label>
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
            <SuggestionMenu.Detail>
              {option === null ? "Runs alone" : detailOf(option)}
            </SuggestionMenu.Detail>
            {(option?.id ?? null) === chosen ? (
              <CheckIcon className="size-3.5 shrink-0 text-ink" />
            ) : null}
          </SuggestionMenu.Item>
        ))}
      </SuggestionMenu.List>
    </SuggestionMenu.Positioner>
  );
}
