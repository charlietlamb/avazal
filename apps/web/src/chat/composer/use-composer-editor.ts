import { EMPTY_RICH_TEXT, type RichText } from "@avazal/schema/chat-rich-text";
import {
  type ClipboardEvent,
  type Dispatch,
  type FormEvent,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import {
  findTrigger,
  type Suggestion,
  suggestionToken,
  type Trigger,
} from "@/chat/composer/autocomplete";
import type {
  Autocomplete,
  ComposerAction,
} from "@/chat/composer/composer-state";
import {
  relabelTokens,
  TOKEN_ATTRIBUTE,
  type TokenLabels,
  tokenElement,
} from "@/chat/composer/composer-tokens";
import {
  convertLine,
  type FormatCommand,
  insertLink,
  insertPlainText,
  runFormat,
} from "@/chat/composer/editor-commands";
import {
  applyInlineShortcut,
  applyLinkShortcut,
  type Caret,
  caretIn,
  enclosing,
  formatsAt,
  insertToken,
  NO_FORMATS,
  removeLeading,
  startsLine,
  textBefore,
} from "@/chat/composer/editor-dom";
import { linkUrl, markdownLink, typedLink } from "@/chat/composer/links";
import { readRichText } from "@/chat/composer/rich-text-read";
import { writeRichText } from "@/chat/composer/rich-text-write";
import { blockShortcut, inlineShortcut } from "@/chat/composer/shortcuts";

const INLINE_MARKERS = new Set(["*", "_", "~", "`"]);
const PLAIN_TAGS = ["A", "CODE", "PRE"];
const BLOCK_KEYS = new Set([" ", "`"]);
const ANY_EMOJI_QUERY = 0;
const EMOJI_TONE = /^(.*)::skin-tone-([2-6])$/;

const isEmpty = (root: HTMLElement) => readRichText(root).blocks.length === 0;

const detect = (
  root: HTMLElement,
  current: Autocomplete | null,
  dispatch: Dispatch<ComposerAction>
) => {
  const caret = caretIn(root, root.ownerDocument.getSelection());
  const match =
    caret === null
      ? null
      : findTrigger(
          textBefore(caret),
          current?.trigger === ":" ? ANY_EMOJI_QUERY : undefined
        );
  dispatch({
    type: "autocomplete",
    match:
      caret === null || match === null
        ? null
        : {
            trigger: match.trigger,
            query: match.query,
            range: { node: caret.node, start: match.start, end: caret.offset },
          },
  });
};

const deepestLast = (node: Node): Node =>
  node.lastChild === null ? node : deepestLast(node.lastChild);

const placeCaretAtEnd = (root: HTMLElement) => {
  const selection = root.ownerDocument.getSelection();
  const range = root.ownerDocument.createRange();
  const last = deepestLast(root);
  const chip = last.parentElement?.closest(`[${TOKEN_ATTRIBUTE}]`);
  if (chip) {
    range.setStartAfter(chip);
  } else if (last.nodeType === Node.TEXT_NODE) {
    range.setStart(last, last.textContent?.length ?? 0);
  } else {
    range.selectNodeContents(last);
    range.collapse(false);
  }
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const linkShortcut = (root: HTMLElement, caret: Caret, data: string) => {
  if (enclosing(root, caret.node, PLAIN_TAGS) !== null) {
    return null;
  }
  if (data === " ") {
    return typedLink(textBefore(caret));
  }
  return data === ")" ? markdownLink(textBefore(caret)) : null;
};

const applyShortcuts = (root: HTMLElement, data: string) => {
  const selection = root.ownerDocument.getSelection();
  const caret = caretIn(root, selection);
  if (caret === null || selection === null) {
    return;
  }
  const block =
    BLOCK_KEYS.has(data) && startsLine(root, caret.node)
      ? blockShortcut(textBefore(caret))
      : null;
  if (block !== null) {
    removeLeading(caret.node, block.prefix);
    selection.collapse(caret.node, 0);
    convertLine(root, block.kind);
    return;
  }
  const link = linkShortcut(root, caret, data);
  if (link !== null) {
    applyLinkShortcut(selection, caret, link);
    return;
  }
  const inline = INLINE_MARKERS.has(data)
    ? inlineShortcut(textBefore(caret))
    : null;
  if (inline !== null) {
    applyInlineShortcut(selection, caret, inline);
  }
};

export interface EditorOptions {
  readonly autocomplete: Autocomplete | null;
  readonly autoFocus: boolean;
  readonly dispatch: Dispatch<ComposerAction>;
  readonly initial: RichText | null;
  readonly labels: TokenLabels;
  readonly labelsVersion: string;
  readonly onBlur?: () => void;
  readonly onChange?: (content: RichText) => void;
  readonly onFiles: (files: readonly File[]) => void;
}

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
      root.replaceChildren(writeRichText(document, initial, labels));
      dispatch({ type: "edited", empty: isEmpty(root) });
    }
    if (autoFocus) {
      root.focus();
      placeCaretAtEnd(root);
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

  const linkRange = useRef<Range | null>(null);

  const withRoot = (run: (root: HTMLDivElement) => void) => {
    const root = ref.current;
    if (root !== null) {
      run(root);
    }
  };

  return {
    ref,
    read: () =>
      ref.current === null ? { blocks: [] } : readRichText(ref.current),
    clear: () =>
      withRoot((root) => {
        root.replaceChildren();
        onChange?.(EMPTY_RICH_TEXT);
      }),
    load: (content: RichText, focus = true) =>
      withRoot((root) => {
        root.replaceChildren(writeRichText(document, content, labels));
        if (focus) {
          root.focus();
          placeCaretAtEnd(root);
        }
        changed(root);
      }),
    focus: () => withRoot((root) => root.focus()),
    choose: (suggestion: Suggestion) =>
      withRoot((root) => {
        const selection = document.getSelection();
        if (latest.current === null || selection === null) {
          return;
        }
        const token = suggestionToken(suggestion);
        insertToken(selection, latest.current.range, token, {
          ...labels,
          member: (memberId) =>
            suggestion.kind === "member" &&
            suggestion.member.externalId === memberId
              ? suggestion.member.name
              : labels.member(memberId),
          group: (groupId) =>
            suggestion.kind === "group" &&
            suggestion.group.externalId === groupId
              ? suggestion.group.handle
              : labels.group(groupId),
        });
        dispatch({ type: "autocomplete", match: null });
        changed(root);
      }),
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
        const toned = EMOJI_TONE.exec(name);
        const token = tokenElement(
          document,
          {
            _tag: "Emoji",
            name: toned?.[1] ?? name,
            ...(toned ? { skinTone: Number(toned[2]) } : {}),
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
        if (
          native instanceof InputEvent &&
          native.inputType === "insertText" &&
          native.data !== null
        ) {
          applyShortcuts(event.currentTarget, native.data);
        }
        changed(event.currentTarget);
      },
      onPaste: (event: ClipboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        const files = [...event.clipboardData.files];
        if (files.length > 0) {
          onFiles(files);
          return;
        }
        const text = event.clipboardData.getData("text/plain");
        const url = linkUrl(text);
        const selection = document.getSelection();
        if (url === null) {
          insertPlainText(document, text);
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
