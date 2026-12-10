import {
  EMPTY_RICH_TEXT,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import {
  type ClipboardEvent,
  type Dispatch,
  type FormEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  Autocomplete,
  ComposerAction,
  TextRange,
} from "@/chat/composer/editor/composer-state";
import {
  relabelTokens,
  type TokenLabels,
  tokenElement,
} from "@/chat/composer/editor/composer-tokens";
import { bulkDeleter } from "@/chat/composer/editor/editor-bulk-delete";
import {
  applyShortcuts,
  detect,
  isEmpty,
  placeCaretAtEnd,
} from "@/chat/composer/editor/editor-caret";
import {
  exitCodeBlock,
  type FormatCommand,
  insertCodeText,
  insertElement,
  insertFragment,
  insertLink,
  insertNewline,
  insertPlainText,
  runFormat,
} from "@/chat/composer/editor/editor-commands";
import {
  caretIn,
  formatsAt,
  insertText,
  insertToken,
  NO_FORMATS,
  textBefore,
} from "@/chat/composer/editor/editor-dom";
import {
  quotePaste,
  quotePasteCaret,
} from "@/chat/composer/editor/editor-quote-paste";
import {
  type Suggestion,
  suggestionToken,
  type Trigger,
} from "@/chat/composer/mentions/autocomplete";
import {
  markupMentions,
  type PastePiece,
} from "@/chat/composer/mentions/paste-mentions";
import { hasFormatting, parseMarkup } from "@/chat/composer/rich-text/markup";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";
import { writeRichText } from "@/chat/composer/rich-text/rich-text-write";
import { splitSkinTone } from "@/chat/emoji/emoji";
import { linkUrl } from "@/lib/links/linkify";

export interface EditorOptions {
  readonly autocomplete: Autocomplete | null;
  readonly autoFocus: boolean;
  readonly dispatch: Dispatch<ComposerAction>;
  readonly initial: (() => Node) | null;
  readonly labels: TokenLabels;
  readonly labelsVersion: string;
  readonly onBlur?: () => void;
  readonly onChange?: (content: RichText) => void;
  readonly onFiles?: (files: readonly File[]) => void;
  readonly pasteMentions?: (text: string) => readonly PastePiece[];
  readonly plain?: boolean;
}

const asText = (text: string): readonly PastePiece[] => [
  { _tag: "Text", text },
];

export function useComposerEditor({
  autocomplete,
  autoFocus,
  dispatch,
  initial,
  labels,
  labelsVersion,
  onBlur,
  onChange,
  onFiles,
  pasteMentions = asText,
  plain = false,
}: EditorOptions) {
  const ref = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);
  const savedSelection = useRef<Range | null>(null);
  const latest = useRef(autocomplete);
  const latestLabels = useRef(labels);

  useLayoutEffect(() => {
    latest.current = autocomplete;
    latestLabels.current = labels;
    const root = ref.current;
    if (seeded.current || root === null) {
      return;
    }
    seeded.current = true;
    if (initial !== null) {
      root.replaceChildren(initial());
      dispatch({ type: "edited", empty: isEmpty(root) });
    }
    if (autoFocus) {
      root.focus();
      placeCaretAtEnd(root);
      root.scrollTop = root.scrollHeight;
      detect(root, null, dispatch);
    }
  });

  useEffect(() => {
    if (ref.current !== null && labelsVersion !== "") {
      relabelTokens(ref.current, latestLabels.current);
    }
  }, [labelsVersion]);

  useEffect(() => {
    const onSelection = () => {
      const root = ref.current;
      const selection = document.getSelection();
      if (
        root === null ||
        !root.contains(document.activeElement) ||
        !root.contains(selection?.anchorNode ?? null)
      ) {
        return;
      }
      if (selection && selection.rangeCount > 0) {
        savedSelection.current = selection.getRangeAt(0).cloneRange();
      }
      detect(root, latest.current, dispatch);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [dispatch]);

  const changed = (root: HTMLElement) => {
    const content = readRichText(root);
    dispatch({ type: "edited", empty: content.blocks.length === 0 });
    onChange?.(content);
    detect(root, latest.current, dispatch);
  };

  const [bulkDelete] = useState(bulkDeleter);
  const [quoteCaret] = useState(quotePasteCaret);
  const changedByInput = useEffectEvent(changed);

  useEffect(() => {
    const root = ref.current;
    if (root === null) {
      return;
    }
    const onBeforeInput = (event: InputEvent) => {
      if (!plain && event.inputType === "historyUndo") {
        quoteCaret.beforeUndo(root);
      }
      if (bulkDelete(root, event)) {
        changedByInput(root);
      }
    };
    root.addEventListener("beforeinput", onBeforeInput);
    return () => root.removeEventListener("beforeinput", onBeforeInput);
  }, [bulkDelete, plain, quoteCaret]);

  const linkRange = useRef<Range | null>(null);

  const pastePieces = (pieces: readonly PastePiece[]) => {
    for (const piece of pieces) {
      if (piece._tag === "Text") {
        insertPlainText(document, piece.text);
      } else {
        insertElement(document, tokenElement(document, piece.token, labels));
      }
    }
  };

  const pasteText = (root: HTMLElement, text: string) => {
    const selection = document.getSelection();
    const { active } = formatsAt(root, selection?.anchorNode ?? null);
    if (active.has("codeBlock")) {
      insertCodeText(document, text);
      return;
    }
    const rich = !(plain || active.has("code"));
    const quoted =
      rich && selection !== null ? quotePaste(root, selection, text) : null;
    const markup = rich ? (quoted?.markup ?? parseMarkup(text)) : null;
    if (markup === null || !(text.includes("\n") || hasFormatting(markup))) {
      pastePieces(pasteMentions(text));
      return;
    }
    const fragment = writeRichText(
      document,
      markupMentions(markup, pasteMentions),
      labels
    );
    if (quoted !== null && selection !== null) {
      quoteCaret.insert(root, selection, quoted.marker, fragment);
    } else {
      insertFragment(document, fragment);
    }
  };

  const withRoot = (run: (root: HTMLDivElement) => void) => {
    const root = ref.current;
    if (root !== null) {
      run(root);
    }
  };

  const replace = (content: Node, focus = true) =>
    withRoot((root) => {
      root.replaceChildren(content);
      if (focus) {
        root.focus();
        placeCaretAtEnd(root);
      }
      changed(root);
    });

  const atTrigger = (
    insert: (selection: Selection, range: TextRange) => void
  ) =>
    withRoot((root) => {
      const selection = document.getSelection();
      if (latest.current === null || selection === null) {
        return;
      }
      insert(selection, latest.current.range);
      dispatch({ type: "autocomplete", match: null });
      changed(root);
    });

  return {
    ref,
    read: () =>
      ref.current === null ? { blocks: [] } : readRichText(ref.current),
    clear: () =>
      withRoot((root) => {
        root.replaceChildren();
        onChange?.(EMPTY_RICH_TEXT);
      }),
    replace,
    load: (content: RichText, focus = true) =>
      replace(writeRichText(document, content, labels), focus),
    blur: () => withRoot((root) => root.blur()),
    focus: () =>
      withRoot((root) => {
        root.focus();
        placeCaretAtEnd(root);
      }),
    choose: (suggestion: Suggestion) =>
      atTrigger((selection, range) =>
        suggestion.kind === "command"
          ? insertText(selection, range, `${suggestion.command.name} `)
          : insertToken(
              selection,
              range,
              tokenElement(document, suggestionToken(suggestion), labels)
            )
      ),
    chooseToken: (token: Element) =>
      atTrigger((selection, range) => insertToken(selection, range, token)),
    insertEmoji: (name: string) =>
      withRoot((root) => {
        root.focus();
        const selection = document.getSelection();
        if (selection === null) {
          return;
        }
        const saved = savedSelection.current;
        if (saved !== null && root.contains(saved.commonAncestorContainer)) {
          selection.removeAllRanges();
          selection.addRange(saved);
        } else {
          placeCaretAtEnd(root);
        }
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const { base, tone } = splitSkinTone(name);
        const token = tokenElement(
          document,
          {
            _tag: "Emoji",
            name: base,
            ...(tone === undefined ? {} : { skinTone: tone }),
          },
          labels
        );
        range.insertNode(token);
        range.setStartAfter(token);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        savedSelection.current = range.cloneRange();
        changed(root);
      }),
    insertTrigger: (trigger: Trigger) =>
      withRoot((root) => {
        root.focus();
        if (caretIn(root, document.getSelection()) === null) {
          placeCaretAtEnd(root);
        }
        const before = caretIn(root, document.getSelection());
        const previous =
          before === null ? undefined : textBefore(before).at(-1);
        const spaced = previous !== undefined && previous.trim() !== "";
        insertPlainText(document, spaced ? ` ${trigger}` : trigger);
        changed(root);
        const caret = caretIn(root, document.getSelection());
        if (caret !== null) {
          dispatch({
            type: "autocomplete",
            match: {
              trigger,
              query: "",
              range: {
                node: caret.node,
                start: caret.offset - 1,
                end: caret.offset,
              },
            },
          });
        }
      }),
    insertText: (text: string) =>
      withRoot((root) => {
        root.focus();
        if (caretIn(root, document.getSelection()) === null) {
          placeCaretAtEnd(root);
        }
        insertPlainText(document, text);
        changed(root);
      }),
    beginLink: () => {
      const root = ref.current;
      const selection = document.getSelection();
      if (root === null || selection === null) {
        return null;
      }
      if (selection.rangeCount === 0 || !root.contains(selection.anchorNode)) {
        root.focus();
        placeCaretAtEnd(root);
      }
      const formats = formatsAt(root, selection.anchorNode);
      if (formats.active.has("link")) {
        runFormat(root, "link", formats);
        changed(root);
        return null;
      }
      linkRange.current = selection.getRangeAt(0).cloneRange();
      return selection.toString();
    },
    addLink: (text: string, url: string) =>
      withRoot((root) => {
        root.focus();
        const selection = document.getSelection();
        const range = linkRange.current;
        linkRange.current = null;
        if (selection !== null && range !== null) {
          selection.removeAllRanges();
          selection.addRange(range);
        } else {
          placeCaretAtEnd(root);
        }
        insertLink(document, url, text);
        changed(root);
      }),
    newline: () =>
      withRoot((root) => {
        insertNewline(root);
        changed(root);
      }),
    exitCode: () =>
      withRoot((root) => {
        const selection = document.getSelection();
        if (selection !== null) {
          exitCodeBlock(root, selection);
          changed(root);
        }
      }),
    format: (command: FormatCommand) =>
      withRoot((root) => {
        root.focus();
        runFormat(
          root,
          command,
          formatsAt(root, document.getSelection()?.anchorNode ?? null)
        );
        changed(root);
      }),
    handlers: {
      onInput: (event: FormEvent<HTMLDivElement>) => {
        const native = event.nativeEvent;
        if (!plain && native instanceof InputEvent) {
          if (native.inputType === "historyUndo") {
            quoteCaret.restore(event.currentTarget);
          } else if (
            native.inputType === "insertText" &&
            native.data !== null
          ) {
            applyShortcuts(event.currentTarget, native.data);
          }
        }
        changed(event.currentTarget);
      },
      onPaste: (event: ClipboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        const files = [...event.clipboardData.files];
        if (files.length > 0) {
          onFiles?.(files);
          return;
        }
        const text = event.clipboardData.getData("text/plain");
        const url = plain ? null : linkUrl(text);
        const selection = document.getSelection();
        if (url === null) {
          pasteText(event.currentTarget, text);
        } else if (selection !== null && !selection.isCollapsed) {
          runFormat(event.currentTarget, "link", NO_FORMATS, url);
        } else {
          insertLink(document, url, text.trim());
        }
        changed(event.currentTarget);
      },
      onFocus: () => dispatch({ type: "focused", focused: true }),
      onBlur: () => {
        dispatch({ type: "focused", focused: false });
        onBlur?.();
      },
    },
  };
}
