import type { Conversation } from "@avazal/schema/chat";
import type { UploadedFile } from "@avazal/schema/chat-api";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { type KeyboardEvent, useReducer, useRef } from "react";
import type { ComposerSeed } from "@/chat/composer/chat-write";
import { composerKey, type KeyIntent } from "@/chat/composer/composer-keys";
import {
  type ComposerMode,
  canSend,
  composerReducer,
  initialComposer,
  uploadedFiles,
} from "@/chat/composer/composer-state";
import { useComposerEditor } from "@/chat/composer/use-composer-editor";
import {
  useComposerSuggestions,
  useTokenLabels,
} from "@/chat/composer/use-composer-suggestions";
import { useComposerUploads } from "@/chat/composer/use-composer-uploads";

interface ComposerSubmission {
  readonly alsoSend: boolean;
  readonly content: RichText;
  readonly files: readonly UploadedFile[];
}

export interface ComposerOptions {
  readonly conversation: Conversation;
  readonly initial?: RichText | null;
  readonly mode: ComposerMode;
  readonly onBlur?: () => void;
  readonly onCancel?: () => void;
  readonly onChange?: (content: RichText) => void;
  readonly onEditLast?: () => void;
  readonly onSubmit: (submission: ComposerSubmission) => void;
  readonly seed: ComposerSeed | null;
}

export function useComposer({
  conversation,
  initial = null,
  mode,
  onBlur,
  onCancel,
  onChange,
  onEditLast,
  onSubmit,
  seed,
}: ComposerOptions) {
  const [state, dispatch] = useReducer(composerReducer, null, () =>
    initialComposer(mode, seed?.state)
  );
  const mac = useMetaKeyLabel() === "⌘";
  const labels = useTokenLabels();
  const fileInput = useRef<HTMLInputElement>(null);
  const uploads = useComposerUploads(conversation.workspaceId, dispatch);
  const suggestions = useComposerSuggestions(state.autocomplete, conversation);
  const editor = useComposerEditor({
    autocomplete: state.autocomplete,
    autoFocus: seed?.state.focused ?? false,
    dispatch,
    initial: mode.kind === "edit" ? mode.initial : (seed?.content ?? initial),
    labels,
    onBlur,
    onChange,
    onFiles: uploads.attach,
  });

  const submit = () => {
    if (!canSend(state)) {
      return;
    }
    onSubmit({
      content: editor.read(),
      files: uploadedFiles(state),
      alsoSend: state.mode.kind === "thread" && state.mode.alsoSend,
    });
    if (state.mode.kind !== "edit") {
      editor.clear();
      dispatch({ type: "sent" });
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
        const choice = suggestions[state.autocomplete?.highlighted ?? 0];
        if (choice !== undefined) {
          editor.choose(choice);
        }
        return;
      }
      case "cancel":
        onCancel?.();
        return;
      case "escape":
        dispatch({ type: "escaped" });
        return;
      case "format":
        editor.format(intent.command);
        return;
      case "upload":
        fileInput.current?.click();
        return;
      case "snippet":
        dispatch({ type: "dialog", dialog: "snippet" });
        return;
      case "send":
        submit();
        return;
      default:
        onEditLast?.();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    const intent = composerKey(event, {
      blank: state.empty && state.attachments.length === 0,
      cancellable: onCancel !== undefined,
      editing: state.mode.kind === "edit",
      mac,
      open:
        state.autocomplete !== null ||
        state.menu !== "none" ||
        state.formatting,
      suggesting: state.autocomplete !== null && suggestions.length > 0,
      withEditLast: onEditLast !== undefined,
    });
    if (intent !== null) {
      event.preventDefault();
      run(intent);
    }
  };

  return {
    state,
    dispatch,
    editor,
    fileInput,
    suggestions,
    uploads,
    submit,
    onKeyDown,
    ready: canSend(state),
  };
}

export type Composer = ReturnType<typeof useComposer>;
