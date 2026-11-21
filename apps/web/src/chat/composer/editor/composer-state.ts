import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import {
  type AttachmentPreview,
  NO_PREVIEW,
} from "@/chat/composer/attachments/attachment-preview";
import type { Trigger } from "@/chat/composer/mentions/autocomplete";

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

export type ComposerMenu = "none" | "plus" | "schedule";
export type ComposerDialog = "none" | "snippet" | "link";

export type UploadState =
  | { readonly _tag: "Uploading"; readonly progress: number }
  | { readonly _tag: "Uploaded"; readonly file: UploadedFile }
  | { readonly _tag: "Failed"; readonly reason: string };

export interface ComposerAttachment {
  readonly id: string;
  readonly mimeType: string;
  readonly name: string;
  readonly preview: AttachmentPreview;
  readonly size: number;
  readonly source: Blob | null;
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
    }
  | { readonly kind: "note" };

export interface ComposerState {
  readonly autocomplete: Autocomplete | null;
  readonly dialog: ComposerDialog;
  readonly empty: boolean;
  readonly focused: boolean;
  readonly menu: ComposerMenu;
  readonly mode: ComposerMode;
}

export type ComposerAction =
  | { readonly type: "focused"; readonly focused: boolean }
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
  | { readonly type: "edited"; readonly empty: boolean }
  | { readonly type: "alsoSendToggled" }
  | { readonly type: "escaped" }
  | { readonly type: "sent" };

export const initialComposer = (
  mode: ComposerMode,
  seed: Partial<Omit<ComposerState, "mode">> = {}
): ComposerState => ({
  autocomplete: null,
  dialog: "none",
  empty: mode.kind !== "edit",
  focused: false,
  menu: "none",
  ...seed,
  mode,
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
  return state.menu === "none" ? state : { ...state, menu: "none" };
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
      };
  }
};

type Attachments = readonly ComposerAttachment[];

export const withUpload = (
  attachments: Attachments,
  id: string,
  upload: UploadState
): Attachments =>
  attachments.map((attachment) =>
    attachment.id === id ? { ...attachment, state: upload } : attachment
  );

export const withPreview = (
  attachments: Attachments,
  id: string,
  preview: AttachmentPreview
): Attachments =>
  attachments.map((attachment) =>
    attachment.id === id ? { ...attachment, preview } : attachment
  );

export const uploadedAttachment = (file: UploadedFile): ComposerAttachment => ({
  id: file.fileId,
  mimeType: file.mimeType,
  name: file.name,
  preview: NO_PREVIEW,
  size: file.size,
  source: null,
  state: { _tag: "Uploaded", file },
});

export const uploadedFiles = (
  attachments: Attachments
): readonly UploadedFile[] =>
  attachments.flatMap((attachment) =>
    attachment.state._tag === "Uploaded" ? [attachment.state.file] : []
  );

export const canSend = (state: ComposerState, attachments: Attachments) =>
  attachments.every((attachment) => attachment.state._tag === "Uploaded") &&
  (!state.empty || attachments.length > 0 || state.mode.kind === "note");

const countOf = (attachments: Attachments, tag: UploadState["_tag"]) =>
  attachments.filter((attachment) => attachment.state._tag === tag).length;

export const uploadsInFlight = (attachments: Attachments) =>
  countOf(attachments, "Uploading");

export const uploadsFailed = (attachments: Attachments) =>
  countOf(attachments, "Failed");
