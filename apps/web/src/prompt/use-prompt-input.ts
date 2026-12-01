import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import {
  type KeyboardEvent,
  type MouseEvent,
  useId,
  useReducer,
  useState,
} from "react";
import type { KeyIntent } from "@/chat/composer/editor/composer-keys";
import {
  composerReducer,
  initialComposer,
} from "@/chat/composer/editor/composer-state";
import type { TokenLabels } from "@/chat/composer/editor/composer-tokens";
import { useComposerEditor } from "@/chat/composer/editor/use-composer-editor";
import { lapsedMention } from "@/chat/composer/mentions/autocomplete";
import {
  EMPTY_PROMPT,
  type PromptValue,
  readPrompt,
  refElement,
  retime,
  timeTokenOf,
  wrapTimes,
  writePrompt,
} from "@/prompt/prompt-dom";
import { promptKey } from "@/prompt/prompt-keys";
import {
  PROMPT_TRIGGERS,
  type PromptSources,
  type PromptSuggestion,
  promptSuggestions,
  suggestionRef,
} from "@/prompt/prompt-suggestions";

export interface PromptInputOptions {
  readonly autoFocus?: boolean;
  readonly initial?: PromptValue;
  readonly label: string;
  readonly onChange?: (value: PromptValue) => void;
  readonly onSubmit?: (value: PromptValue) => void;
  readonly placeholder: string;
  readonly sources: PromptSources;
}

const NOTE = { kind: "note" } as const;

const NO_LABELS: TokenLabels = {
  channel: () => "channel",
  emoji: (name) => ({ text: `:${name}:`, url: null }),
  group: () => "group",
  member: () => "someone",
  mine: () => false,
};

export function usePromptInput({
  autoFocus = false,
  initial,
  label,
  onChange,
  onSubmit,
  placeholder,
  sources,
}: PromptInputOptions) {
  const [state, dispatch] = useReducer(composerReducer, NOTE, initialComposer);
  const [value, setValue] = useState(initial ?? EMPTY_PROMPT);
  const [time, setTime] = useState<Element | null>(null);
  const listId = useId();
  const mac = useMetaKeyLabel() === "⌘";
  const matched =
    state.autocomplete !== null &&
    PROMPT_TRIGGERS.has(state.autocomplete.trigger)
      ? state.autocomplete
      : null;
  const suggestions =
    matched === null
      ? []
      : promptSuggestions(sources, matched.trigger, matched.query);
  const autocomplete = lapsedMention(matched, suggestions.length)
    ? null
    : matched;
  const read = () =>
    editor.ref.current === null ? EMPTY_PROMPT : readPrompt(editor.ref.current);
  const sync = () => {
    if (editor.ref.current !== null) {
      wrapTimes(editor.ref.current);
    }
    const next = read();
    setValue(next);
    onChange?.(next);
  };
  const editor = useComposerEditor({
    autocomplete: state.autocomplete,
    autoFocus,
    dispatch,
    initial:
      initial === undefined ? null : () => writePrompt(document, initial),
    labels: NO_LABELS,
    labelsVersion: "",
    onChange: sync,
    plain: true,
  });

  const choose = (suggestion: PromptSuggestion) =>
    editor.chooseToken(refElement(document, suggestionRef(suggestion)));

  const submit = () => {
    const current = read();
    if (current.text !== "") {
      onSubmit?.(current);
    }
  };

  const run = (intent: KeyIntent) => {
    switch (intent.kind) {
      case "move":
        dispatch({
          type: "highlightMoved",
          by: intent.by,
          count: suggestions.length,
        });
        return;
      case "choose": {
        const choice = suggestions[autocomplete?.highlighted ?? 0];
        if (choice !== undefined) {
          choose(choice);
        }
        return;
      }
      case "escape":
        if (autocomplete === null) {
          editor.blur();
        } else {
          dispatch({ type: "escaped" });
        }
        return;
      case "send":
        submit();
        return;
      case "newline":
        editor.newline();
        return;
      default:
        return;
    }
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const intent = promptKey(
      {
        altKey: event.altKey,
        code: event.code,
        ctrlKey: event.ctrlKey,
        isComposing: event.nativeEvent.isComposing,
        key: event.key,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      },
      {
        blank: value.text === "",
        mac,
        open: autocomplete !== null,
        suggesting: autocomplete !== null && suggestions.length > 0,
      }
    );
    if (intent !== null) {
      event.preventDefault();
      run(intent);
    }
  };

  return {
    state: { autocomplete, suggestions, time, value },
    actions: {
      closeTime: () => setTime(null),
      openTime: (event: MouseEvent<HTMLDivElement>) => {
        const token = timeTokenOf(event.target);
        if (token !== null) {
          setTime(token);
        }
      },
      retime: (phrase: string) => {
        if (time !== null) {
          retime(time, phrase);
          sync();
        }
      },
      choose,
      clear: () => {
        editor.clear();
        dispatch({ type: "sent" });
      },
      focus: editor.focus,
      highlight: (index: number) => dispatch({ type: "highlighted", index }),
      keyDown,
      load: (next: PromptValue) => {
        editor.replace(writePrompt(document, next));
        sync();
      },
      reference: editor.insertTrigger,
      submit,
    },
    meta: {
      editor: { ref: editor.ref, ...editor.handlers },
      label,
      listId,
      placeholder,
    },
  };
}

export type PromptInputEngine = ReturnType<typeof usePromptInput>;
