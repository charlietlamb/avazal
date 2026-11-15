import type { MenuCommand } from "@avazal/schema/desktop/desktop";
import {
  type FocusTarget,
  type KeyInput,
  keyToken,
} from "@avazal/ui/lib/keyboard/key-chord";
import { matchKeys, reachesWhileTyping } from "@/keyboard/keybindings";
import { keysOf, onDesktop } from "@/keyboard/keyboard-store";
import {
  appMenuCommands,
  menuCommand,
  menuCommandOf,
} from "@/keyboard/menu-commands";
import type { ShortcutId } from "@/keyboard/shortcuts";

export interface KeyContext {
  readonly composing: boolean;
  readonly draftOpen: boolean;
  readonly gapPending: boolean;
  readonly helpOpen: boolean;
  readonly menuOpen: boolean;
  readonly onControl: boolean;
  readonly scheduledOpen: boolean;
  readonly sendable: boolean;
  readonly threadOpen: boolean;
  readonly typing: boolean;
  readonly undoable: boolean;
}

type KeyGroup = "Navigate" | "Thread" | "Compose" | "App";

interface Binding {
  readonly group: KeyGroup;
  readonly when: (context: KeyContext) => boolean;
}

const overlaid = (context: KeyContext) => context.menuOpen || context.helpOpen;

const idle = (context: KeyContext) => !(overlaid(context) || context.composing);

const reading = (context: KeyContext) => idle(context) && context.threadOpen;

const reviewingDraft = (context: KeyContext) =>
  reading(context) && context.draftOpen && !context.typing;

const reviewingScheduled = (context: KeyContext) =>
  idle(context) && context.scheduledOpen && !context.typing;

const KEYMAP = {
  "menu.close": { group: "App", when: (context) => context.menuOpen },
  "help.close": {
    group: "App",
    when: (context) => context.helpOpen && !context.menuOpen,
  },
  "compose.close": {
    group: "Compose",
    when: (context) => context.composing && !overlaid(context),
  },
  "thread.close": {
    group: "Navigate",
    when: (context) => reading(context) && !context.typing,
  },
  "scheduled.close": { group: "Navigate", when: reviewingScheduled },
  "thread.next": { group: "Navigate", when: idle },
  "thread.prev": { group: "Navigate", when: idle },
  "tab.next": { group: "Navigate", when: idle },
  "tab.prev": { group: "Navigate", when: idle },
  "thread.open": {
    group: "Navigate",
    when: (context) => idle(context) && !context.threadOpen,
  },
  "go.inbox": { group: "Navigate", when: idle },
  "go.waiting": { group: "Navigate", when: idle },
  "go.updates": { group: "Navigate", when: idle },
  "go.other": { group: "Navigate", when: idle },
  "go.drafts": { group: "Navigate", when: idle },
  "go.scheduled": { group: "Navigate", when: idle },
  "thread.done": { group: "Thread", when: idle },
  "thread.read": { group: "Thread", when: idle },
  "thread.unread": { group: "Thread", when: idle },
  "draft.focus": { group: "Thread", when: reading },
  "draft.leave": {
    group: "Thread",
    when: (context) => reading(context) && context.typing,
  },
  "thread.forward": { group: "Thread", when: reading },
  "compose.open": { group: "Compose", when: (context) => !overlaid(context) },
  "draft.send": {
    group: "Compose",
    when: (context) => !overlaid(context) && context.sendable,
  },
  "draft.schedule": { group: "Compose", when: reviewingDraft },
  "draft.discard": { group: "Compose", when: reviewingDraft },
  "draft.nextGap": {
    group: "Compose",
    when: (context) =>
      !overlaid(context) && context.typing && context.gapPending,
  },
  "scheduled.sendNow": {
    group: "Compose",
    when: (context) =>
      !overlaid(context) && context.scheduledOpen && !context.sendable,
  },
  "scheduled.reschedule": { group: "Compose", when: reviewingScheduled },
  "scheduled.cancel": { group: "Compose", when: reviewingScheduled },
  "send.undo": {
    group: "Compose",
    when: (context) => !overlaid(context) && context.undoable,
  },
  "pane.toggle": {
    group: "App",
    when: (context) => !context.menuOpen,
  },
} as const satisfies Partial<Record<ShortcutId, Binding>>;

export type CommandId = keyof typeof KEYMAP;

const BINDINGS: Readonly<Record<CommandId, Binding>> = KEYMAP;

const IDS = Object.keys(KEYMAP) as CommandId[];

const mailKeysOf = (id: CommandId, desktopKeys = onDesktop) =>
  id === "thread.close" && desktopKeys
    ? [...keysOf(id, true), ...keysOf("tabs.close", true)]
    : keysOf(id, desktopKeys);

const CONTROL =
  'a[href], button, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"], [role="checkbox"], [role="switch"], [role="radio"]';

export const isOnControl = (target: FocusTarget | null) =>
  target !== null &&
  target.closest(CONTROL) !== null &&
  target.closest("[data-row-link]") === null;

const ACTIVATION_KEYS = new Set(["enter", "space"]);

export type Resolution =
  | { readonly kind: "command"; readonly id: CommandId }
  | { readonly kind: "pending"; readonly prefix: string }
  | { readonly kind: "none" };

const NONE: Resolution = { kind: "none" };

export const resolveKey = (
  input: KeyInput,
  context: KeyContext,
  pending?: string,
  desktopKeys = false
): Resolution => {
  const token = keyToken(input);
  if (context.typing && !reachesWhileTyping(token)) {
    return NONE;
  }
  if (context.onControl && ACTIVATION_KEYS.has(token)) {
    return NONE;
  }
  const active = IDS.filter((id) => BINDINGS[id].when(context));
  return matchKeys(pending ? `${pending} ${token}` : token, active, (id) =>
    mailKeysOf(id, desktopKeys)
  );
};

export const isCommandId = (id: string): id is CommandId => id in KEYMAP;

export const runsIn = (id: CommandId, context: KeyContext) =>
  BINDINGS[id].when(context);

const MENU_HIDDEN = new Set<CommandId>([
  "menu.close",
  "help.close",
  "compose.close",
  "draft.leave",
  "scheduled.close",
  "draft.nextGap",
  "scheduled.sendNow",
  "scheduled.reschedule",
  "scheduled.cancel",
]);

export const menuCommands = (): readonly MenuCommand[] => [
  ...IDS.filter((id) => !MENU_HIDDEN.has(id)).map((id) =>
    id === "thread.close"
      ? menuCommand(
          id,
          "Close tab",
          BINDINGS[id].group,
          keysOf("tabs.close", true)
        )
      : menuCommandOf(id, BINDINGS[id].group)
  ),
  ...appMenuCommands(),
];
