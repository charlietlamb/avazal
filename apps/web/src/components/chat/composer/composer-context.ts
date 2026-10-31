import type { Conversation } from "@avazal/schema/chat";
import type { RichText } from "@avazal/schema/chat-rich-text";
import {
  type ClipboardEvent,
  createContext,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  use,
} from "react";
import type { Suggestion, Trigger } from "@/chat/composer/autocomplete";
import type {
  Autocomplete,
  ComposerAttachment,
  ComposerDialog,
  ComposerMenu,
} from "@/chat/composer/composer-state";

interface ComposerState {
  readonly alsoSend: boolean;
  readonly attachments: readonly ComposerAttachment[];
  readonly autocomplete: Autocomplete | null;
  readonly dialog: ComposerDialog;
  readonly empty: boolean;
  readonly focused: boolean;
  readonly linkText: string;
  readonly menu: ComposerMenu;
  readonly ready: boolean;
  readonly saving: boolean;
  readonly suggestions: readonly Suggestion[];
  readonly waiting: number;
}

interface ComposerActions {
  readonly addLink: (text: string, url: string) => void;
  readonly attach: (files: readonly File[]) => void;
  readonly browse: () => void;
  readonly cancel: () => void;
  readonly choose: (suggestion: Suggestion) => void;
  readonly highlight: (index: number) => void;
  readonly insertEmoji: (name: string) => void;
  readonly insertTrigger: (trigger: Trigger) => void;
  readonly keyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly load: (content: RichText) => void;
  readonly openDialog: (dialog: ComposerDialog) => void;
  readonly openMenu: (menu: ComposerMenu) => void;
  readonly removeAttachment: (id: string) => void;
  readonly retryAttachment: (attachment: ComposerAttachment) => void;
  readonly submit: () => void;
  readonly toggleAlsoSend: () => void;
}

interface ComposerEditorBinding {
  readonly onBlur: () => void;
  readonly onFocus: () => void;
  readonly onInput: (event: FormEvent<HTMLDivElement>) => void;
  readonly onPaste: (event: ClipboardEvent<HTMLDivElement>) => void;
  readonly ref: RefObject<HTMLDivElement | null>;
}

interface ComposerCapabilities {
  readonly attach: boolean;
}

interface ComposerMeta {
  readonly capabilities: ComposerCapabilities;
  readonly conversation: Conversation;
  readonly editor: ComposerEditorBinding;
  readonly fileInput: RefObject<HTMLInputElement | null>;
  readonly label: string;
  readonly placeholder: string;
}

export interface ComposerContextValue {
  readonly actions: ComposerActions;
  readonly meta: ComposerMeta;
  readonly state: ComposerState;
}

export const ComposerContext = createContext<ComposerContextValue | null>(null);

export const useComposer = (): ComposerContextValue => {
  const value = use(ComposerContext);
  if (value === null) {
    throw new Error("Composer parts need a composer provider");
  }
  return value;
};
