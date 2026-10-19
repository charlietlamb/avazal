import type { ComposeDraftId } from "@avazal/schema/mail-ai";

type Overlay = "none" | "menu" | "help";

interface ComposeSession {
  readonly adopted: ComposeDraftId | null;
  readonly count: number;
}

export interface MailUiState {
  readonly compose: ComposeSession;
  readonly cursor: string | null;
  readonly listCollapsed: boolean;
  readonly overlay: Overlay;
}

export type MailUiAction =
  | { readonly type: "overlay"; readonly overlay: Overlay }
  | {
      readonly type: "toggleOverlay";
      readonly overlay: Exclude<Overlay, "none">;
    }
  | { readonly type: "toggleList" }
  | { readonly type: "cursor"; readonly id: string | null }
  | { readonly type: "composeStarted" }
  | { readonly type: "composeCreated"; readonly id: ComposeDraftId };

export const INITIAL_UI: MailUiState = {
  compose: { adopted: null, count: 0 },
  cursor: null,
  listCollapsed: false,
  overlay: "none",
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
    case "composeStarted":
      return {
        ...state,
        compose: { adopted: null, count: state.compose.count + 1 },
      };
    case "composeCreated":
      return { ...state, compose: { ...state.compose, adopted: action.id } };
    default:
      return { ...state, cursor: action.id };
  }
};
