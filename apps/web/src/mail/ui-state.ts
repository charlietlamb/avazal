import type { ThreadId } from "@avazal/schema/mail";

type Overlay = "none" | "menu" | "help";

export interface MailUiState {
  readonly cursor: ThreadId | null;
  readonly expanded: ThreadId | null;
  readonly listCollapsed: boolean;
  readonly overlay: Overlay;
  readonly quoted: ThreadId | null;
}

export type MailUiAction =
  | { readonly type: "overlay"; readonly overlay: Overlay }
  | {
      readonly type: "toggleOverlay";
      readonly overlay: Exclude<Overlay, "none">;
    }
  | { readonly type: "toggleList" }
  | { readonly type: "expand"; readonly threadId: ThreadId }
  | { readonly type: "toggleQuoted"; readonly threadId: ThreadId }
  | { readonly type: "cursor"; readonly threadId: ThreadId | null };

export const INITIAL_UI: MailUiState = {
  cursor: null,
  expanded: null,
  listCollapsed: false,
  overlay: "none",
  quoted: null,
};

export const reduceUi = (
  state: MailUiState,
  action: MailUiAction
): MailUiState => {
  switch (action.type) {
    case "overlay":
      return { ...state, overlay: action.overlay };
    case "toggleOverlay":
      return {
        ...state,
        overlay: state.overlay === action.overlay ? "none" : action.overlay,
      };
    case "toggleList":
      return { ...state, listCollapsed: !state.listCollapsed };
    case "expand":
      return { ...state, expanded: action.threadId };
    case "toggleQuoted":
      return {
        ...state,
        quoted: state.quoted === action.threadId ? null : action.threadId,
      };
    default:
      return { ...state, cursor: action.threadId };
  }
};
