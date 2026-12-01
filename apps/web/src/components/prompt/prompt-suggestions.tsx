import { groupRuns } from "@/chat/composer/mentions/suggestion-groups";
import { triggerAnchor } from "@/chat/composer/mentions/trigger-anchor";
import { SuggestionKeys } from "@/components/chat/composer/suggestions/suggestion-keys";
import { SuggestionPanel } from "@/components/chat/composer/suggestions/suggestion-panel";
import { PromptSuggestionRow } from "@/components/prompt/prompt-suggestion-row";
import {
  promptGroupLabel,
  promptSuggestionKey,
} from "@/prompt/prompt-suggestions";
import type { PromptInputEngine } from "@/prompt/use-prompt-input";

export function PromptSuggestions({
  prompt,
}: {
  readonly prompt: PromptInputEngine;
}) {
  const { actions, meta, state } = prompt;
  const { autocomplete, suggestions } = state;
  if (
    autocomplete === null ||
    (suggestions.length === 0 && autocomplete.query === "")
  ) {
    return null;
  }
  const { highlighted, query, range } = autocomplete;
  const editor = meta.editor.ref;
  return (
    <SuggestionPanel
      anchor={() =>
        editor.current === null ? null : triggerAnchor(editor.current, range)
      }
      className="w-80"
      empty={`Nothing called “${query}”`}
      groups={groupRuns(suggestions, promptGroupLabel)}
      highlighted={highlighted}
      id={meta.listId}
      keyOf={promptSuggestionKey}
      onChoose={actions.choose}
      onHighlight={actions.highlight}
      row={(suggestion) => (
        <PromptSuggestionRow query={query} suggestion={suggestion} />
      )}
      side="bottom"
    >
      <SuggestionKeys />
    </SuggestionPanel>
  );
}
