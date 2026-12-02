import type { Conversation } from "@avazal/schema/chat/chat";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { enterLatest } from "@avazal/ui/lib/notifications/panel-toasts";
import {
  type KeyboardEvent,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type AttachmentStore,
  attachmentStore,
} from "@/chat/composer/attachments/attachment-store";
import { useComposerUploads } from "@/chat/composer/attachments/use-composer-uploads";
import type { ComposerContextValue } from "@/chat/composer/editor/composer-engine-types";
import {
  type AgentIntent,
  type AgentKeys,
  composerKey,
  type KeyIntent,
} from "@/chat/composer/editor/composer-keys";
import {
  type ComposerMode,
  canSend,
  composerReducer,
  initialComposer,
  uploadedFiles,
  uploadsFailed,
  uploadsInFlight,
} from "@/chat/composer/editor/composer-state";
import {
  enclosing,
  endsElement,
  startsElement,
} from "@/chat/composer/editor/editor-dom";
import { useComposerEditor } from "@/chat/composer/editor/use-composer-editor";
import {
  lapsedMention,
  type Suggestion,
} from "@/chat/composer/mentions/autocomplete";
import {
  pasteMentionsFor,
  useComposerSuggestions,
  useMentionDirectory,
  useTokenLabels,
} from "@/chat/composer/mentions/use-composer-suggestions";
import { useRecordMention } from "@/chat/composer/mentions/use-mention-signals";
import { writeRichText } from "@/chat/composer/rich-text/rich-text-write";
import type { ComposerSeed } from "@/chat/composer/sending/chat-write";

const CODE_BLOCK_TAG = new Set(["PRE"]);
const LIST_ITEM_TAG = new Set(["LI"]);

const KEEPS_CONTENT: Readonly<Record<ComposerMode["kind"], boolean>> = {
  new: false,
  thread: false,
  edit: true,
  note: true,
};

type SubmitOutcome = "sent" | "held";

export interface ComposerSubmission {
  readonly alsoSend: boolean;
  readonly content: RichText;
  readonly files: readonly UploadedFile[];
}

export interface AgentBinding {
  readonly keys: AgentKeys;
  readonly run: (intent: AgentIntent) => void;
}

export interface ComposerEngineOptions {
  readonly agent?: AgentBinding;
  readonly attach: boolean;
  readonly attachments?: AttachmentStore;
  readonly autoFocus?: boolean;
  readonly conversation: Conversation;
  readonly initial?: RichText | null;
  readonly label: string;
  readonly mode: ComposerMode;
  readonly onBlur?: () => void;
  readonly onCancel?: () => void;
  readonly onChange?: (content: RichText) => void;
  readonly onEditLast?: () => void;
  readonly onFiles?: (files: readonly File[]) => void;
  readonly onSubmit: (submission: ComposerSubmission) => SubmitOutcome;
  readonly placeholder: string;
  readonly seed: ComposerSeed | null;
}

export interface ComposerEngine extends ComposerContextValue {
  readonly files: () => readonly UploadedFile[];
  readonly focus: () => void;
  readonly read: () => RichText;
  readonly reset: () => void;
  readonly restore: (content: RichText) => void;
}

export function useComposerEngine({
  agent,
  attach,
  attachments: shared,
  autoFocus = false,
  conversation,
  initial = null,
  label,
  mode,
  onBlur,
  onCancel,
  onChange,
  onEditLast,
  onFiles,
  onSubmit,
  placeholder,
  seed,
}: ComposerEngineOptions): ComposerEngine {
  const { attachments: seeded, ...seedState } = seed?.state ?? {};
  const [state, dispatch] = useReducer(composerReducer, null, () =>
    initialComposer(mode, seedState)
  );
  const [local] = useState(() => attachmentStore(seeded));
  const store = shared ?? local;
  const attachments = useSyncExternalStore(
    store.subscribe,
    store.get,
    store.get
  );
  const mac = useMetaKeyLabel() === "⌘";
  const directory = useMentionDirectory(conversation);
  const { labels, version } = useTokenLabels(directory.people);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploads = useComposerUploads(conversation.workspaceId, store);
  const suggestions = useComposerSuggestions(
    state.autocomplete,
    conversation,
    mode.kind === "thread" ? mode.rootId : null,
    directory
  );
  const recordMention = useRecordMention(conversation);
  const autocomplete = lapsedMention(state.autocomplete, suggestions.length)
    ? null
    : state.autocomplete;
  const attachFiles = (files: readonly File[]) => {
    (onFiles ?? uploads.attach)(files);
    if (files.length > 0 && state.menu !== "none") {
      dispatch({ type: "menu", menu: "none" });
    }
  };

  const start =
    mode.kind === "edit" ? mode.initial : (seed?.content ?? initial);
  const editor = useComposerEditor({
    autocomplete: state.autocomplete,
    autoFocus: autoFocus || (seed?.state.focused ?? false),
    dispatch,
    initial:
      start === null ? null : () => writeRichText(document, start, labels),
    labels,
    labelsVersion: version,
    onBlur,
    onChange,
    onFiles: attachFiles,
    pasteMentions: pasteMentionsFor(conversation, directory),
  });
  const ready = canSend(state, attachments);
  const blank = state.empty && attachments.length === 0;

  const choose = (suggestion: Suggestion) => {
    editor.choose(suggestion);
    recordMention(suggestion);
  };

  const reset = () => {
    editor.clear();
    uploads.clear();
    dispatch({ type: "sent" });
  };

  const submit = () => {
    if (!ready) {
      if (blank) {
        enterLatest();
      }
      return;
    }
    const outcome = onSubmit({
      content: editor.read(),
      files: uploadedFiles(attachments),
      alsoSend: state.mode.kind === "thread" && state.mode.alsoSend,
    });
    if (outcome === "sent" && !KEEPS_CONTENT[state.mode.kind]) {
      reset();
    }
  };

  const browse = () => fileInput.current?.click();

  const [linkText, setLinkText] = useState("");

  const beginLink = () => {
    const text = editor.beginLink();
    if (text !== null) {
      setLinkText(text);
      dispatch({ type: "dialog", dialog: "link" });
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
          choose(choice);
        }
        return;
      }
      case "cancel":
        onCancel?.();
        return;
      case "escape":
        if (state.autocomplete === null && state.menu === "none") {
          editor.blur();
        } else {
          dispatch({ type: "escaped" });
        }
        return;
      case "format":
        if (intent.command === "link") {
          beginLink();
        } else {
          editor.format(intent.command);
        }
        return;
      case "upload":
        browse();
        return;
      case "snippet":
        dispatch({ type: "dialog", dialog: "snippet" });
        return;
      case "send":
        submit();
        return;
      case "newline":
        editor.newline();
        return;
      case "exitCode":
        editor.exitCode();
        return;
      case "editLast":
        onEditLast?.();
        return;
      default:
        agent?.run(intent);
    }
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    const root = event.currentTarget;
    const selection = root.ownerDocument.getSelection();
    const anchor = selection?.anchorNode ?? null;
    const item = enclosing(root, anchor, LIST_ITEM_TAG);
    const code = enclosing(root, anchor, CODE_BLOCK_TAG);
    const intent = composerKey(event, {
      agent: agent?.keys ?? "off",
      blank,
      cancellable: onCancel !== undefined,
      attachable: attach,
      codeEnd:
        code !== null && selection !== null && endsElement(root, selection),
      codeStart:
        code !== null && selection !== null && startsElement(code, selection),
      inCode: code !== null,
      mac,
      inList: item !== null,
      itemStart:
        item !== null && selection !== null && startsElement(item, selection),
      open: autocomplete !== null || state.menu !== "none",
      suggesting: autocomplete !== null && suggestions.length > 0,
      withEditLast: onEditLast !== undefined,
    });
    if (intent !== null) {
      event.preventDefault();
      run(intent);
    }
  };

  return {
    state: {
      alsoSend: state.mode.kind === "thread" && state.mode.alsoSend,
      attachments,
      autocomplete,
      dialog: state.dialog,
      empty: state.empty,
      failed: uploadsFailed(attachments),
      focused: state.focused,
      linkText,
      menu: state.menu,
      ready,
      suggestions,
      waiting: uploadsInFlight(attachments),
    },
    actions: {
      addLink: (text, url) => {
        editor.addLink(text, url);
        dispatch({ type: "dialog", dialog: "none" });
      },
      attach: attachFiles,
      browse,
      cancel: () => onCancel?.(),
      choose,
      focus: editor.focus,
      highlight: (index) => dispatch({ type: "highlighted", index }),
      insertEmoji: editor.insertEmoji,
      insertTrigger: editor.insertTrigger,
      keyDown,
      load: (content) => editor.load(content),
      openDialog: (dialog) => dispatch({ type: "dialog", dialog }),
      openMenu: (menu) => dispatch({ type: "menu", menu }),
      removeAttachment: uploads.remove,
      retryAttachment: uploads.retry,
      submit,
      toggleAlsoSend: () => dispatch({ type: "alsoSendToggled" }),
    },
    meta: {
      capabilities: { attach },
      conversation,
      editor: { ref: editor.ref, ...editor.handlers },
      fileInput,
      label,
      placeholder,
    },
    files: () => uploadedFiles(attachments),
    focus: editor.focus,
    read: editor.read,
    reset,
    restore: (content) => editor.load(content, false),
  };
}
