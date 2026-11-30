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

export type AgentKeys = "off" | "message" | "agent" | "picking" | "targets";

export interface KeyContext {
  readonly agent: AgentKeys;
  readonly attachable: boolean;
  readonly blank: boolean;
  readonly cancellable: boolean;
  readonly codeEnd: boolean;
  readonly codeStart: boolean;
  readonly inCode: boolean;
  readonly inList: boolean;
  readonly itemStart: boolean;
  readonly mac: boolean;
  readonly open: boolean;
  readonly suggesting: boolean;
  readonly withEditLast: boolean;
}

export type AgentIntent =
  | { readonly kind: "mode" }
  | { readonly kind: "agent"; readonly by: 1 | -1 }
  | { readonly kind: "targets"; readonly open: boolean }
  | { readonly kind: "pick" };

export type KeyIntent =
  | AgentIntent
  | { readonly kind: "move"; readonly by: 1 | -1 }
  | { readonly kind: "choose" }
  | { readonly kind: "cancel" }
  | { readonly kind: "escape" }
  | { readonly kind: "format"; readonly command: FormatCommand }
  | { readonly kind: "upload" }
  | { readonly kind: "snippet" }
  | { readonly kind: "send" }
  | { readonly kind: "newline" }
  | { readonly kind: "exitCode" }
  | { readonly kind: "editLast" };

const SUGGESTION_KEYS: Readonly<Record<string, KeyIntent>> = {
  ArrowDown: { kind: "move", by: 1 },
  ArrowUp: { kind: "move", by: -1 },
  Enter: { kind: "choose" },
  Tab: { kind: "choose" },
};

const PICKING_KEYS: Readonly<Record<string, KeyIntent>> = {
  ArrowDown: { kind: "agent", by: 1 },
  ArrowUp: { kind: "agent", by: -1 },
  ArrowRight: { kind: "targets", open: true },
  ArrowLeft: { kind: "targets", open: false },
  Enter: { kind: "pick" },
  Escape: { kind: "pick" },
};

const isPicking = (context: KeyContext) =>
  context.agent === "picking" || context.agent === "targets";

const inAgentMode = (context: KeyContext) =>
  context.agent === "agent" || isPicking(context);

const tabIntent = (
  event: ComposerKey,
  context: KeyContext
): KeyIntent | null => {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return null;
  }
  if (
    context.inList &&
    (context.agent === "off" || context.agent === "message")
  ) {
    return { kind: "format", command: event.shiftKey ? "outdent" : "indent" };
  }
  if (event.shiftKey) {
    return inAgentMode(context) ? { kind: "agent", by: 1 } : null;
  }
  return context.agent === "off" ? null : { kind: "mode" };
};

const escapeIntent = (context: KeyContext): KeyIntent => {
  if (context.open) {
    return { kind: "escape" };
  }
  if (context.agent === "agent") {
    return { kind: "mode" };
  }
  return context.cancellable ? { kind: "cancel" } : { kind: "escape" };
};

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

const overlayIntent = (event: ComposerKey, context: KeyContext) => {
  if (isPicking(context)) {
    return PICKING_KEYS[event.key];
  }
  return context.suggesting ? SUGGESTION_KEYS[event.key] : undefined;
};

const EXIT_CODE_KEYS = new Set(["ArrowDown", "ArrowRight"]);

const plain = (event: ComposerKey) =>
  !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);

const enterIntent = (event: ComposerKey, context: KeyContext): KeyIntent => {
  const send = context.inCode ? event.shiftKey : !event.shiftKey;
  return send ? { kind: "send" } : { kind: "newline" };
};

const backspaceIntent = (context: KeyContext): KeyIntent | null => {
  if (context.itemStart) {
    return { kind: "format", command: "outdent" };
  }
  return context.codeStart ? { kind: "format", command: "codeBlock" } : null;
};

export const composerKey = (
  event: ComposerKey,
  context: KeyContext
): KeyIntent | null => {
  const overlay = overlayIntent(event, context);
  if (overlay !== undefined) {
    return overlay;
  }
  if (event.key === "Tab") {
    return tabIntent(event, context);
  }
  if (event.key === "Escape") {
    return escapeIntent(context);
  }
  if (context.mac ? event.metaKey : event.ctrlKey) {
    return modIntent(event, context);
  }
  if (event.key === "Enter") {
    return enterIntent(event, context);
  }
  if (event.key === "Backspace" && !event.shiftKey) {
    return backspaceIntent(context);
  }
  if (EXIT_CODE_KEYS.has(event.key) && context.codeEnd && plain(event)) {
    return { kind: "exitCode" };
  }
  return event.key === "ArrowUp" && context.blank && context.withEditLast
    ? { kind: "editLast" }
    : null;
};
