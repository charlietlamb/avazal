import type { ComposeCreate, ComposeDraftId } from "@avazal/schema/mail-ai";
import {
  NO_SESSION,
  type OpenIntent,
  type ReadSession,
} from "@/mail/read-marker";

type Overlay =
  | "none"
  | "menu"
  | "help"
  | "move"
  | "tabs"
  | "account"
  | "accounts";

const MENU_OVERLAYS: ReadonlySet<Overlay> = new Set([
  "menu",
  "tabs",
  "account",
  "accounts",
]);

export const isMenuOverlay = (overlay: Overlay) => MENU_OVERLAYS.has(overlay);

interface ComposeSession {
  readonly adopted: ComposeDraftId | null;
  readonly count: number;
  readonly prefill: ComposeCreate | null;
}

interface DraftPresence {
  readonly emptyGaps: number;
  readonly focused: boolean;
}

export interface MailUiState {
  readonly compose: ComposeSession;
  readonly cursor: string | null;
  readonly draft: DraftPresence | null;
  readonly overlay: Overlay;
  readonly paneOpen: boolean;
  readonly reading: ReadSession;
  readonly scheduling: boolean;
}

export type MailUiAction =
  | { readonly type: "overlay"; readonly overlay: Overlay }
  | {
      readonly type: "toggleOverlay";
      readonly overlay: Exclude<Overlay, "none">;
    }
  | { readonly type: "togglePane" }
  | { readonly type: "cursor"; readonly id: string | null }
  | { readonly type: "composeStarted"; readonly prefill?: ComposeCreate }
  | { readonly type: "composeClosed" }
  | { readonly type: "composeCreated"; readonly id: ComposeDraftId }
  | {
      readonly type: "opening";
      readonly id: string | null;
      readonly intent: OpenIntent;
    }
  | { readonly type: "holdUnread"; readonly id: string }
  | { readonly type: "draft"; readonly draft: DraftPresence | null }
  | { readonly type: "scheduling"; readonly open: boolean };

export const INITIAL_UI: MailUiState = {
  compose: { adopted: null, count: 0, prefill: null },
  cursor: null,
  draft: null,
  paneOpen: false,
  overlay: "none",
  reading: NO_SESSION,
  scheduling: false,
};

const samePresence = (
  left: DraftPresence | null,
  right: DraftPresence | null
) =>
  left === right ||
  (left !== null &&
    right !== null &&
    left.focused === right.focused &&
    left.emptyGaps === right.emptyGaps);

export const reduceUi = (
  state: MailUiState,
  action: MailUiAction
): MailUiState => {
  switch (action.type) {
    case "draft":
      return samePresence(state.draft, action.draft)
        ? state
        : { ...state, draft: action.draft };
    case "scheduling":
      return state.scheduling === action.open
        ? state
        : { ...state, scheduling: action.open };
    case "overlay":
      return { ...state, overlay: action.overlay };
    case "toggleOverlay":
      return {
        ...state,
        overlay: state.overlay === action.overlay ? "none" : action.overlay,
      };
    case "togglePane":
      return { ...state, paneOpen: !state.paneOpen };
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
