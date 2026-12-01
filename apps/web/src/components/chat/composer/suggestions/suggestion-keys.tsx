import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";

export function SuggestionKeys() {
  return (
    <SuggestionMenu.Footer>
      <SuggestionMenu.Key keys="↑↓">move</SuggestionMenu.Key>
      <SuggestionMenu.Key keys="↵">insert</SuggestionMenu.Key>
      <SuggestionMenu.Key keys="Esc">close</SuggestionMenu.Key>
    </SuggestionMenu.Footer>
  );
}
