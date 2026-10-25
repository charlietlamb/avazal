import type { UploadedFile } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { Trigger } from "@/chat/composer/autocomplete";

export interface TextRange {
  readonly end: number;
  readonly node: Text;
  readonly start: number;
}

export interface Autocomplete {
  readonly highlighted: number;
  readonly query: string;
  readonly range: TextRange;
  readonly trigger: Trigger;
}

type ComposerMenu = "none" | "plus" | "schedule" | "language";
type ComposerDialog = "none" | "snippet" | "time";

export type UploadState =
  | { readonly _tag: "Uploading"; readonly progress: number }
  | { readonly _tag: "Uploaded"; readonly file: UploadedFile }
  | { readonly _tag: "Failed"; readonly reason: string };

export interface ComposerAttachment {
  readonly file: Blob;
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly state: UploadState;
}

export type ComposerMode =
  | { readonly kind: "new" }
  | {
      readonly kind: "thread";
      readonly alsoSend: boolean;
      readonly rootId: ExternalId;
    }
  | {
      readonly kind: "edit";
      readonly initial: RichText;
      readonly messageId: ExternalId;
    };

export interface ComposerState {
  readonly attachments: readonly ComposerAttachment[];
  readonly autocomplete: Autocomplete | null;
  readonly dialog: ComposerDialog;
  readonly empty: boolean;
  readonly focused: boolean;
  readonly formatting: boolean;
  readonly menu: ComposerMenu;
  readonly mode: ComposerMode;
}

export type ComposerAction =
  | { readonly type: "focused"; readonly focused: boolean }
  | { readonly type: "formattingToggled" }
  | { readonly type: "menu"; readonly menu: ComposerMenu }
  | { readonly type: "dialog"; readonly dialog: ComposerDialog }
  | {
      readonly type: "autocomplete";
      readonly match: Omit<Autocomplete, "highlighted"> | null;
    }
  | {
      readonly type: "highlightMoved";
      readonly by: number;
      readonly count: number;
    }
  | { readonly type: "highlighted"; readonly index: number }
  | {
      readonly type: "attached";
      readonly attachments: readonly ComposerAttachment[];
    }
  | {
      readonly type: "upload";
      readonly id: string;
      readonly upload: UploadState;
    }
  | { readonly type: "detached"; readonly id: string }
  | { readonly type: "edited"; readonly empty: boolean }
  | { readonly type: "alsoSendToggled" }
  | { readonly type: "escaped" }
  | { readonly type: "sent" };

export const initialComposer = (
  mode: ComposerMode,
  seed: Partial<Omit<ComposerState, "mode">> = {}
): ComposerState => ({
  attachments: [],
  autocomplete: null,
  dialog: "none",
  empty: mode.kind !== "edit",
  focused: false,
  formatting: false,
  menu: "none",
  ...seed,
  mode,
});

const withUpload = (
  state: ComposerState,
  id: string,
  upload: UploadState
): ComposerState => ({
  ...state,
  attachments: state.attachments.map((attachment) =>
    attachment.id === id ? { ...attachment, state: upload } : attachment
  ),
});

const wrap = (index: number, count: number) =>
  count === 0 ? 0 : ((index % count) + count) % count;

const sameMatch = (
  current: Autocomplete | null,
  next: Omit<Autocomplete, "highlighted">
) => current?.trigger === next.trigger && current.query === next.query;

const escaped = (state: ComposerState): ComposerState => {
  if (state.autocomplete !== null) {
    return { ...state, autocomplete: null };
  }
  if (state.menu !== "none") {
    return { ...state, menu: "none" };
  }
  return state.formatting ? { ...state, formatting: false } : state;
};

const withMatch = (
  state: ComposerState,
  match: Omit<Autocomplete, "highlighted"> | null
): ComposerState => {
  if (match === null) {
    return state.autocomplete === null
      ? state
      : { ...state, autocomplete: null };
  }
  return {
    ...state,
    menu: "none",
    autocomplete: {
      ...match,
      highlighted: sameMatch(state.autocomplete, match)
        ? (state.autocomplete?.highlighted ?? 0)
        : 0,
    },
  };
};

const withHighlight = (
  state: ComposerState,
  next: (current: number) => number
): ComposerState =>
  state.autocomplete === null
    ? state
    : {
        ...state,
        autocomplete: {
          ...state.autocomplete,
          highlighted: next(state.autocomplete.highlighted),
        },
      };

export const composerReducer = (
  state: ComposerState,
  action: ComposerAction
): ComposerState => {
  switch (action.type) {
    case "focused":
      return {
        ...state,
        focused: action.focused,
        autocomplete: action.focused ? state.autocomplete : null,
      };
    case "formattingToggled":
      return { ...state, formatting: !state.formatting };
    case "menu":
      return { ...state, menu: action.menu, autocomplete: null };
    case "dialog":
      return { ...state, dialog: action.dialog, menu: "none" };
    case "autocomplete":
      return withMatch(state, action.match);
    case "highlightMoved":
      return withHighlight(state, (current) =>
        wrap(current + action.by, action.count)
      );
    case "highlighted":
      return withHighlight(state, () => action.index);
    case "attached":
      return {
        ...state,
        attachments: [...state.attachments, ...action.attachments],
        menu: "none",
      };
    case "upload":
      return withUpload(state, action.id, action.upload);
    case "detached":
      return {
        ...state,
        attachments: state.attachments.filter(
          (attachment) => attachment.id !== action.id
        ),
      };
    case "edited":
      return state.empty === action.empty
        ? state
        : { ...state, empty: action.empty };
    case "alsoSendToggled":
      return state.mode.kind === "thread"
        ? { ...state, mode: { ...state.mode, alsoSend: !state.mode.alsoSend } }
        : state;
    case "escaped":
      return escaped(state);
    default:
      return {
        ...initialComposer(
          state.mode.kind === "thread"
            ? { ...state.mode, alsoSend: false }
            : state.mode
        ),
        focused: state.focused,
        formatting: state.formatting,
      };
  }
};

export const uploadedFiles = (state: ComposerState): readonly UploadedFile[] =>
  state.attachments.flatMap((attachment) =>
    attachment.state._tag === "Uploaded" ? [attachment.state.file] : []
  );

export const canSend = (state: ComposerState) =>
  state.attachments.every(
    (attachment) => attachment.state._tag === "Uploaded"
  ) &&
  (!state.empty || state.attachments.length > 0);
