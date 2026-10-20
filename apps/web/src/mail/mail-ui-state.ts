import type { ComposeCreate, ComposeDraftId } from "@avazal/schema/mail-ai";
import {
  NO_SESSION,
  type OpenIntent,
  type ReadSession,
} from "@/mail/read-marker";

type Overlay = "none" | "menu" | "help";

interface ComposeSession {
  readonly adopted: ComposeDraftId | null;
  readonly count: number;
  readonly prefill: ComposeCreate | null;
}

export interface MailUiState {
  readonly compose: ComposeSession;
  readonly cursor: string | null;
  readonly listCollapsed: boolean;
  readonly overlay: Overlay;
  readonly reading: ReadSession;
}

export type MailUiAction =
  | { readonly type: "overlay"; readonly overlay: Overlay }
  | {
      readonly type: "toggleOverlay";
      readonly overlay: Exclude<Overlay, "none">;
    }
  | { readonly type: "toggleList" }
  | { readonly type: "cursor"; readonly id: string | null }
  | { readonly type: "composeStarted"; readonly prefill?: ComposeCreate }
  | { readonly type: "composeClosed" }
  | { readonly type: "composeCreated"; readonly id: ComposeDraftId }
  | {
      readonly type: "opening";
      readonly id: string | null;
      readonly intent: OpenIntent;
    }
  | { readonly type: "holdUnread"; readonly id: string };

export const INITIAL_UI: MailUiState = {
  compose: { adopted: null, count: 0, prefill: null },
  cursor: null,
  listCollapsed: false,
  overlay: "none",
  reading: NO_SESSION,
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
        compose: {
          adopted: null,
          count: state.compose.count + 1,
          prefill: action.prefill ?? null,
        },
      };
    case "composeClosed":
      return { ...state, compose: { ...state.compose, adopted: null } };
    case "composeCreated":
      return { ...state, compose: { ...state.compose, adopted: action.id } };
    case "opening":
      return {
        ...state,
        reading: { threadId: action.id, intent: action.intent, held: false },
      };
    case "holdUnread":
      return {
        ...state,
        reading: { threadId: action.id, intent: "skim", held: true },
      };
    default:
      return { ...state, cursor: action.id };
  }
};
