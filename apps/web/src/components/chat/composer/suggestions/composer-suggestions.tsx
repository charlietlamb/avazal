import { cn } from "@avazal/ui/lib/utils";
import {
  suggestionKey,
  type Trigger,
} from "@/chat/composer/mentions/autocomplete";
import { suggestionGroups } from "@/chat/composer/mentions/suggestion-groups";
import { triggerAnchor } from "@/chat/composer/mentions/trigger-anchor";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SuggestionKeys } from "@/components/chat/composer/suggestions/suggestion-keys";
import {
  optionIdIn,
  SuggestionPanel,
} from "@/components/chat/composer/suggestions/suggestion-panel";
import { SuggestionRow } from "@/components/chat/composer/suggestions/suggestion-row";

export const SUGGESTIONS_ID = "composer-suggestions";

export const optionId = (index: number) => optionIdIn(SUGGESTIONS_ID, index);

const PANEL: Readonly<Record<Trigger, string>> = {
  "@": "w-95",
  "#": "w-70",
  ":": "w-105 max-h-[min(220px,var(--available-height))] rounded-sm px-0 py-2",
  "/": "w-105",
};

const NOTHING: Readonly<Record<Trigger, string>> = {
  "@": "Nobody or nothing called",
  "#": "No channel called",
  ":": "No emoji called",
  "/": "No command called",
};

export function ComposerSuggestions() {
  const { actions, meta, state } = useComposer();
  const { autocomplete, suggestions } = state;
  if (
    autocomplete === null ||
    (suggestions.length === 0 &&
      (autocomplete.query === "" || autocomplete.trigger === "/"))
  ) {
    return null;
  }
  const { highlighted, query, range, trigger } = autocomplete;
  const editor = meta.editor.ref;
  const emoji = trigger === ":";
  const groups = suggestionGroups(suggestions);
  return (
    <SuggestionPanel
      anchor={() =>
        editor.current === null ? null : triggerAnchor(editor.current, range)
      }
      className={PANEL[trigger]}
      empty={`${NOTHING[trigger]} “${query}”`}
      groups={
        emoji ? groups.map((group) => ({ ...group, label: null })) : groups
      }
      highlighted={highlighted}
      id={SUGGESTIONS_ID}
      itemClassName={cn(
        emoji && "rounded-none px-4 text-[15px] leading-[22.4px]"
      )}
      keyOf={suggestionKey}
      label={emoji ? "Emoji" : undefined}
      onChoose={actions.choose}
      onHighlight={actions.highlight}
      row={(suggestion) => (
        <SuggestionRow query={query} suggestion={suggestion} />
      )}
    >
      {emoji ? null : <SuggestionKeys />}
    </SuggestionPanel>
  );
}
