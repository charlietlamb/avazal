type Overlay = "none" | "menu" | "help";

export interface MailUiState {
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
  | { readonly type: "cursor"; readonly id: string | null };

export const INITIAL_UI: MailUiState = {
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
    default:
      return { ...state, cursor: action.id };
  }
};
