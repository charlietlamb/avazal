import {
  isPaneSummary,
  type PaneSummary,
} from "@avazal/schema/refs/object-summary";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import {
  type ComponentProps,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  findTrigger,
  type TriggerMatch,
} from "@/chat/composer/mentions/autocomplete";
import { ObjectSuggestion } from "@/components/chat/composer/suggestions/object-suggestion";
import { objectKind } from "@/objects/object-kinds";
import { useObjectSearch } from "@/search/use-object-search";

const PICKER_LIMIT = 8;

type Anchor = ComponentProps<typeof SuggestionMenu.Positioner>["anchor"];

export interface PickedObject {
  readonly label: string;
  readonly match: TriggerMatch;
  readonly summary: PaneSummary;
}

export const caretText = (textarea: HTMLTextAreaElement) =>
  textarea.value.slice(0, textarea.selectionStart);

export const plainObjectText = ({ label, summary }: PickedObject) =>
  `${label} <${summary.url}>`;

export function useObjectPicker({
  container,
  onPick,
}: {
  readonly container: () => Element | null;
  readonly onPick: (picked: PickedObject) => void;
}) {
  const [match, setMatch] = useState<TriggerMatch | null>(null);
  const [highlighted, setHighlighted] = useState(0);
  const items = useObjectSearch(
    match?.query ?? null,
    PICKER_LIMIT,
    match !== null
  ).filter(isPaneSummary);

  const track = useCallback((textBeforeCaret: string | null) => {
    const next = textBeforeCaret === null ? null : findTrigger(textBeforeCaret);
    setMatch(next?.trigger === "@" ? next : null);
    setHighlighted(0);
  }, []);

  useEffect(() => {
    if (match === null) {
      return;
    }
    const closeOutside = (event: FocusEvent) => {
      if (!container()?.contains(event.target as Node)) {
        setMatch(null);
      }
    };
    document.addEventListener("focusin", closeOutside);
    return () => document.removeEventListener("focusin", closeOutside);
  }, [container, match]);

  const choose = (summary: PaneSummary) => {
    if (match !== null) {
      onPick({ label: objectKind(summary).label(summary), match, summary });
    }
    setMatch(null);
  };

  const onKeyDown = (event: KeyboardEvent | globalThis.KeyboardEvent) => {
    if (match === null || items.length === 0) {
      return false;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined) {
      setHighlighted(
        (current) => (current + step + items.length) % items.length
      );
    } else if (event.key === "Enter" || event.key === "Tab") {
      const summary = items[highlighted];
      if (summary !== undefined) {
        choose(summary);
      }
    } else if (event.key === "Escape") {
      setMatch(null);
    } else {
      return false;
    }
    event.preventDefault();
    return true;
  };

  const menu = (anchor: Anchor) =>
    match === null || items.length === 0 ? null : (
      <SuggestionMenu.Positioner anchor={anchor} className="w-95">
        <SuggestionMenu.Label>Email, events and files</SuggestionMenu.Label>
        <SuggestionMenu.List>
          {items.map((summary, index) => (
            <SuggestionMenu.Item
              highlighted={index === highlighted}
              key={summary.id}
              onChoose={() => choose(summary)}
              onHighlight={() => setHighlighted(index)}
            >
              <ObjectSuggestion
                query={match.query}
                suggestion={{ kind: "object", summary }}
              />
            </SuggestionMenu.Item>
          ))}
        </SuggestionMenu.List>
        <SuggestionMenu.Footer>
          <SuggestionMenu.Key keys="↑↓">move</SuggestionMenu.Key>
          <SuggestionMenu.Key keys="↵">insert</SuggestionMenu.Key>
          <SuggestionMenu.Key keys="Esc">close</SuggestionMenu.Key>
        </SuggestionMenu.Footer>
      </SuggestionMenu.Positioner>
    );

  return { menu, onKeyDown, track };
}
