import {
  type FormatCommand,
  formatShortcut,
} from "@/chat/composer/editor/editor-commands";

export interface ComposerKey {
  readonly altKey: boolean;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

export interface KeyContext {
  readonly attachable: boolean;
  readonly blank: boolean;
  readonly cancellable: boolean;
  readonly mac: boolean;
  readonly open: boolean;
  readonly suggesting: boolean;
  readonly withEditLast: boolean;
}

export type KeyIntent =
  | { readonly kind: "move"; readonly by: 1 | -1 }
  | { readonly kind: "choose" }
  | { readonly kind: "cancel" }
  | { readonly kind: "escape" }
  | { readonly kind: "format"; readonly command: FormatCommand }
  | { readonly kind: "upload" }
  | { readonly kind: "snippet" }
  | { readonly kind: "send" }
  | { readonly kind: "editLast" };

const SUGGESTION_KEYS: Readonly<Record<string, KeyIntent>> = {
  ArrowDown: { kind: "move", by: 1 },
  ArrowUp: { kind: "move", by: -1 },
  Enter: { kind: "choose" },
  Tab: { kind: "choose" },
};

const escapeIntent = (context: KeyContext): KeyIntent =>
  !context.open && context.cancellable
    ? { kind: "cancel" }
    : { kind: "escape" };

const modIntent = (
  event: ComposerKey,
  context: KeyContext
): KeyIntent | null => {
  const command = formatShortcut(event, context.mac);
  if (command !== null) {
    return { kind: "format", command };
  }
  if (event.code === "KeyU" && !event.shiftKey && context.attachable) {
    return { kind: "upload" };
  }
  if (event.key === "Enter" && event.shiftKey && context.attachable) {
    return { kind: "snippet" };
  }
  return event.key === "Enter" ? { kind: "send" } : null;
};

export const composerKey = (
  event: ComposerKey,
  context: KeyContext
): KeyIntent | null => {
  const suggestion = context.suggesting
    ? SUGGESTION_KEYS[event.key]
    : undefined;
  if (suggestion !== undefined) {
    return suggestion;
  }
  if (event.key === "Escape") {
    return escapeIntent(context);
  }
  if (context.mac ? event.metaKey : event.ctrlKey) {
    return modIntent(event, context);
  }
  if (event.key === "Enter" && !event.shiftKey) {
    return { kind: "send" };
  }
  return event.key === "ArrowUp" && context.blank && context.withEditLast
    ? { kind: "editLast" }
    : null;
};
