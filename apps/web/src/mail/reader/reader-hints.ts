import type { Tab } from "@avazal/schema/mail/ai";
import type { ShortcutId } from "@/keyboard/shortcuts";
import type { CommandId } from "@/mail/commands/keymap";
import type { DraftState } from "@/mail/drafts/draft-view";

export interface FooterHint {
  readonly command: CommandId | null;
  readonly label: string;
  readonly shortcuts: readonly ShortcutId[];
}

export interface FooterHints {
  readonly end: readonly FooterHint[];
  readonly start: readonly FooterHint[];
}

export type ReaderMode =
  | {
      readonly kind: "thread";
      readonly composing: boolean;
      readonly draft: DraftState;
      readonly followUp: boolean;
      readonly inDrafts: boolean;
      readonly tab: Tab;
    }
  | { readonly kind: "loading"; readonly tab: Tab }
  | { readonly kind: "error" }
  | { readonly kind: "scheduled" }
  | { readonly kind: "compose" };

const hint = (command: CommandId, label: string): FooterHint => ({
  command,
  label,
  shortcuts: [command],
});

const DONE = hint("thread.done", "Done");
const REPLY = hint("draft.focus", "Reply");
const FORWARD = hint("thread.forward", "Forward");
const SEND = hint("draft.send", "Send");
const SCHEDULE = hint("draft.schedule", "Schedule");
const DISCARD = hint("draft.discard", "Discard");
const FILL_GAP = hint("draft.nextGap", "Fill gap");
const STEP: FooterHint = {
  command: null,
  label: "Previous / next",
  shortcuts: ["thread.prev", "thread.next"],
};
const BACK = hint("thread.close", "Back");
const CLOSE = hint("compose.close", "Close");
const LEAVE = hint("draft.leave", "Close");

const browsing = (start: readonly FooterHint[]): FooterHints => ({
  start,
  end: [STEP, BACK],
});

const noDraft = (tab: Tab) => {
  if (tab === "updates" || tab === "other") {
    return [DONE, FORWARD];
  }
  return [DONE, REPLY];
};

const threadHints = (
  mode: Extract<ReaderMode, { kind: "thread" }>
): FooterHints => {
  if (mode.composing) {
    return {
      start: mode.draft === "gaps" ? [FILL_GAP] : [SEND],
      end: [LEAVE],
    };
  }
  if (mode.draft === "none") {
    return browsing(mode.followUp ? [DONE, REPLY] : noDraft(mode.tab));
  }
  const last = mode.inDrafts ? DISCARD : DONE;
  return browsing(
    mode.draft === "gaps" ? [FILL_GAP, last] : [SEND, SCHEDULE, last]
  );
};

export const footerHints = (mode: ReaderMode): FooterHints => {
  switch (mode.kind) {
    case "compose":
      return { start: [SEND], end: [CLOSE] };
    case "scheduled":
      return {
        start: [
          hint("scheduled.sendNow", "Send now"),
          hint("scheduled.reschedule", "Reschedule"),
          hint("scheduled.cancel", "Cancel send"),
        ],
        end: [STEP, hint("scheduled.close", "Back")],
      };
    case "error":
      return browsing([DONE]);
    case "loading":
      return browsing(noDraft(mode.tab));
    default:
      return threadHints(mode);
  }
};
