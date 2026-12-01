import {
  type ComposerKey,
  composerKey,
  type KeyContext,
  type KeyIntent,
} from "@/chat/composer/editor/composer-keys";

export interface PromptKey extends ComposerKey {
  readonly isComposing: boolean;
}

export type PromptKeyContext = Pick<
  KeyContext,
  "blank" | "mac" | "open" | "suggesting"
>;

const PLAIN: Omit<KeyContext, keyof PromptKeyContext> = {
  agent: "off",
  attachable: false,
  cancellable: false,
  codeEnd: false,
  codeStart: false,
  inCode: false,
  inList: false,
  itemStart: false,
  withEditLast: false,
};

const PROMPT_INTENTS: ReadonlySet<KeyIntent["kind"]> = new Set([
  "move",
  "choose",
  "escape",
  "send",
  "newline",
]);

export const promptKey = (
  event: PromptKey,
  context: PromptKeyContext
): KeyIntent | null => {
  if (event.isComposing) {
    return null;
  }
  const intent = composerKey(event, { ...PLAIN, ...context });
  return intent !== null && PROMPT_INTENTS.has(intent.kind) ? intent : null;
};
