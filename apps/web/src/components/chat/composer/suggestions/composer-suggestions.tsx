import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import {
  suggestionKey,
  type Trigger,
} from "@/chat/composer/mentions/autocomplete";
import { suggestionGroups } from "@/chat/composer/mentions/suggestion-groups";
import { triggerAnchor } from "@/chat/composer/mentions/trigger-anchor";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SuggestionRow } from "@/components/chat/composer/suggestions/suggestion-row";

export const SUGGESTIONS_ID = "composer-suggestions";

export const optionId = (index: number) => `${SUGGESTIONS_ID}-${index}`;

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
  return (
    <SuggestionMenu.Positioner
      anchor={() =>
        editor.current === null ? null : triggerAnchor(editor.current, range)
      }
      className={PANEL[trigger]}
    >
      {suggestions.length === 0 ? (
        <SuggestionMenu.Empty>
          {NOTHING[trigger]} “{query}”
        </SuggestionMenu.Empty>
      ) : (
        <SuggestionMenu.List
          aria-label={trigger === ":" ? "Emoji" : undefined}
          id={SUGGESTIONS_ID}
        >
          {suggestionGroups(suggestions).map((group, position) => (
            <Fragment key={group.kind}>
              {group.label === null || trigger === ":" ? (
                position > 0 && <SuggestionMenu.Separator />
              ) : (
                <SuggestionMenu.Label>{group.label}</SuggestionMenu.Label>
              )}
              {group.entries.map(({ index, suggestion }) => (
                <SuggestionMenu.Item
                  className={cn(
                    trigger === ":" &&
                      "rounded-none px-4 text-[15px] leading-[22.4px]"
                  )}
                  highlighted={index === highlighted}
                  id={optionId(index)}
                  key={suggestionKey(suggestion)}
                  onChoose={() => actions.choose(suggestion)}
                  onHighlight={() => actions.highlight(index)}
                >
                  <SuggestionRow query={query} suggestion={suggestion} />
                </SuggestionMenu.Item>
              ))}
            </Fragment>
          ))}
        </SuggestionMenu.List>
      )}
      {trigger !== ":" && (
        <SuggestionMenu.Footer>
          <SuggestionMenu.Key keys="↑↓">move</SuggestionMenu.Key>
          <SuggestionMenu.Key keys="↵">insert</SuggestionMenu.Key>
          <SuggestionMenu.Key keys="Esc">close</SuggestionMenu.Key>
        </SuggestionMenu.Footer>
      )}
    </SuggestionMenu.Positioner>
  );
}
