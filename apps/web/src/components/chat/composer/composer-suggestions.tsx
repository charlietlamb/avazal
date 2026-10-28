import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu";
import { Fragment } from "react";
import { suggestionKey, type Trigger } from "@/chat/composer/autocomplete";
import { suggestionGroups } from "@/chat/composer/suggestion-groups";
import { useComposer } from "@/components/chat/composer/composer-context";
import { SuggestionRow } from "@/components/chat/composer/suggestions/suggestion-row";

export const SUGGESTIONS_ID = "composer-suggestions";

export const optionId = (index: number) => `${SUGGESTIONS_ID}-${index}`;

const WIDTH: Readonly<Record<Trigger, string>> = {
  "@": "w-95",
  "#": "w-70",
  ":": "w-70",
};

const NOTHING: Readonly<Record<Trigger, string>> = {
  "@": "Nobody or nothing called",
  "#": "No channel called",
  ":": "No emoji called",
};

export function ComposerSuggestions() {
  const { actions, meta, state } = useComposer();
  const { autocomplete, suggestions } = state;
  if (
    autocomplete === null ||
    (suggestions.length === 0 && autocomplete.query === "")
  ) {
    return null;
  }
  const { highlighted, query, trigger } = autocomplete;
  return (
    <SuggestionMenu.Positioner
      anchor={meta.editor.ref}
      className={WIDTH[trigger]}
    >
      {suggestions.length === 0 ? (
        <SuggestionMenu.Empty>
          {NOTHING[trigger]} “{query}”
        </SuggestionMenu.Empty>
      ) : (
        <SuggestionMenu.List id={SUGGESTIONS_ID}>
          {suggestionGroups(suggestions).map((group, position) => (
            <Fragment key={group.kind}>
              {group.label === null ? (
                position > 0 && <SuggestionMenu.Separator />
              ) : (
                <SuggestionMenu.Label>{group.label}</SuggestionMenu.Label>
              )}
              {group.entries.map(({ index, suggestion }) => (
                <SuggestionMenu.Item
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
      <SuggestionMenu.Footer>
        <SuggestionMenu.Key keys="↑↓">move</SuggestionMenu.Key>
        <SuggestionMenu.Key keys="↵">insert</SuggestionMenu.Key>
        <SuggestionMenu.Key keys="Esc">close</SuggestionMenu.Key>
      </SuggestionMenu.Footer>
    </SuggestionMenu.Positioner>
  );
}
